/// <reference types="node" />
import process from "process";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { fetchCnesPayload } from "./cnes-details.js";
import { cachedQuery } from "./_lib/resilience.js";
import { groqModel, groqTextModel } from "./_lib/models.js";

const cleanEnv = (value?: string) => value?.trim().replace(/^["']|["']$/g, "");
const baseUrl = cleanEnv(process.env.OPENAI_BASE_URL);
const isGroq = baseUrl?.includes("api.groq.com");
const provider = (cleanEnv(process.env.AI_PROVIDER) || (process.env.GEMINI_API_KEY ? "gemini" : "openai")).toLowerCase();
const apiKey = isGroq
  ? cleanEnv(process.env.GROQ_API_KEY) || cleanEnv(process.env.OPENAI_API_KEY)
  : cleanEnv(process.env.OPENAI_API_KEY) || cleanEnv(process.env.GROQ_API_KEY);
const requestedModel = cleanEnv(process.env.CNES_ANALYSIS_MODEL) || cleanEnv(process.env.OPENAI_TRIAGE_MODEL);
const modelName = isGroq ? groqModel(requestedModel, groqTextModel) : requestedModel || "gpt-4o-mini";
const geminiModel = cleanEnv(process.env.GEMINI_TRIAGE_MODEL) || "gemini-1.5-flash";

const compactLargeArrays = (value: any, key = ""): any => {
  if (Array.isArray(value)) {
    const limit = /profissionais/i.test(key) ? 40 : 150;
    return value.length > limit
      ? { totalRegistros: value.length, amostraRepresentativa: value.slice(0, limit).map((item) => compactLargeArrays(item, key)) }
      : value.map((item) => compactLargeArrays(item, key));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== null && item !== undefined && item !== "")
        .map(([childKey, item]) => [childKey, compactLargeArrays(item, childKey)]),
    );
  }
  return value;
};

const systemPrompt = `Você é um analista de dados do Cadastro Nacional de Estabelecimentos de Saúde (CNES).
Transforme dados oficiais brutos em um payload informativo, factual e útil para cidadãos e sistemas de saúde.
Regras obrigatórias:
- Use somente fatos presentes nos dados fornecidos.
- Nunca invente horário, especialidade, equipamento, medicamento, capacidade, disponibilidade, urgência ou forma de acesso.
- Diferencie "cadastrado" de "disponível agora".
- Se um módulo estiver vazio ou indisponível, registre a limitação.
- Não exponha CPF, CNS, nome completo ou outro identificador pessoal de profissionais.
- Resolva siglas quando o próprio dado permitir; caso contrário, preserve a sigla.
- Destaque contradições entre módulos sem escolher arbitrariamente um lado.
- Toda conclusão relevante deve apontar o módulo e os campos de evidência.
- Responda somente com JSON válido em português do Brasil.`;

const outputShape = {
  identificacao: {
    cnes: "string",
    nomeFantasia: "string|null",
    razaoSocial: "string|null",
    tipoEstabelecimento: "string|null",
    subtipo: "string|null",
    gestao: "string|null",
    esferaAdministrativa: "string|null",
    naturezaJuridica: "string|null",
    situacaoCadastral: "string|null",
    ultimaAtualizacao: "string|null",
  },
  localizacaoContato: {
    enderecoCompleto: "string|null",
    municipio: "string|null",
    uf: "string|null",
    cep: "string|null",
    telefone: "string|null",
  },
  acesso: {
    atendeSUS: "boolean|null",
    sempreAberto: "boolean|null",
    horarios: "array",
    fluxoClientela: "array",
    exigeEncaminhamentoOuRegulacao: "boolean|null",
    justificativaAcesso: "string|null",
  },
  perfilAssistencial: {
    niveisAtencao: "array",
    tiposAtendimento: "array",
    publicoAtendido: "array",
    servicosEspecializados: "array",
    servicosApoio: "array",
    habilitacoes: "array",
    capacidadesClinicasConfirmadas: "array",
  },
  estrutura: {
    instalacoes: "array",
    equipamentos: "array",
    leitosOuEstruturaHospitalar: "array",
    recursosSamu: "array",
  },
  equipesEProfissionais: {
    quantidadeProfissionaisAtivos: "number|null",
    categoriasProfissionais: "array",
    quantidadeEquipes: "number|null",
    tiposEquipe: "array",
  },
  resumoCidadao: "string",
  orientacoesAntesDeIr: "array",
  limitacoesDosDados: "array",
  inconsistenciasEncontradas: "array",
  evidencias: [{ conclusao: "string", modulo: "string", campos: ["string"] }],
  qualidade: {
    modulosConsultados: "number",
    modulosDisponiveis: "number",
    modulosIndisponiveis: "array",
    confianca: "number 0..1",
  },
};

const analyze = async (payload: any) => {
  const input = JSON.stringify(compactLargeArrays(payload));
  const userPrompt = `Produza o payload no formato lógico abaixo. Use null ou [] quando não houver evidência.
FORMATO:
${JSON.stringify(outputShape)}

DADOS OFICIAIS CNES:
${input}`;

  if (provider === "gemini") {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY ausente");
    const gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = gemini.getGenerativeModel({
      model: geminiModel,
      generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
      systemInstruction: systemPrompt,
    });
    const result = await model.generateContent(userPrompt);
    return { data: JSON.parse(result.response.text()), model: geminiModel, provider: "gemini" };
  }

  if (!apiKey) throw new Error("Chave de IA ausente");
  const client = new OpenAI({ apiKey, baseURL: baseUrl || undefined });
  const result = await client.chat.completions.create({
    model: modelName,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  const text = result.choices[0]?.message?.content;
  if (!text) throw new Error("Resposta vazia da IA");
  return { data: JSON.parse(text), model: modelName, provider: isGroq ? "groq" : "openai-compatible" };
};

export default async function handler(request: any, response: any) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido" });
  }
  const cnes = String(request.query?.cnes || "").replace(/\D/g, "");
  if (cnes.length !== 7) return response.status(400).json({ error: "Informe um CNES válido com sete dígitos" });

  try {
    const officialPayload = await fetchCnesPayload(cnes);
    if (!officialPayload) return response.status(404).json({ error: "Unidade não localizada no CNES" });
    const officialVersion = officialPayload.modulos.identificacao?.data?.dtAtualizacaoNacional || "sem-versao";
    const insight = await cachedQuery(
      `query:cnes-insights:${cnes}:${officialVersion}:${provider}:${modelName}`,
      () => analyze(officialPayload),
      { freshMs: 6 * 60 * 60_000, staleMs: 24 * 60 * 60_000 },
    );
    response.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=86400");
    return response.status(200).json({
      cnes,
      generatedAt: new Date().toISOString(),
      source: officialPayload.metadata.fonte,
      officialDataUpdatedAt: officialPayload.modulos.identificacao?.data?.dtAtualizacaoNacional || null,
      analysis: insight.data,
      provenance: {
        provider: insight.provider,
        model: insight.model,
        rule: "Conclusões geradas exclusivamente a partir dos módulos públicos consultados no CNES.",
      },
    });
  } catch (error: any) {
    console.error("cnes-insights-error", error);
    const missingKey = /chave|api_key/i.test(String(error?.message || ""));
    return response.status(missingKey ? 503 : 502).json({
      error: missingKey ? "Provedor de IA não configurado" : "Não foi possível analisar a ficha completa do CNES",
    });
  }
}
