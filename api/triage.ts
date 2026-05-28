/// <reference types="node" />
import process from "process";
import { Buffer } from "buffer";
import OpenAI, { toFile } from "openai";

type Attachment = {
  kind: "image" | "audio";
  name: string;
  mimeType: string;
  dataUrl: string;
};

type HealthUnitInput = {
  id: string;
  name: string;
  type: string;
  status: string;
  waitTime: number;
  capacity: number;
  currentOccupancy: number;
  specialties: string[];
  vaccines: string[];
  medicines: string[];
  address: string;
  routeTime: string;
  phone?: string;
};

const triageModel = process.env.OPENAI_TRIAGE_MODEL || "gpt-4o-mini";
const transcriptionModel = process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe";

const buildLocalFallback = (units: HealthUnitInput[] = [], text = "", attachments: Attachment[] = []) => {
  const normalized = text.toLowerCase();
  const hasImage = attachments.some((item) => item.kind === "image");
  const hasAudio = attachments.some((item) => item.kind === "audio");
  const emergencyWords = ["falta de ar", "desmaio", "convuls", "sangramento", "dor no peito", "acidente", "queimadura", "avc", "infarto"];
  const primaryWords = ["vacina", "receita", "consulta", "pressao", "diabetes", "curativo", "exame"];
  const isEmergency = emergencyWords.some((word) => normalized.includes(word));
  const wantsPrimary = primaryWords.some((word) => normalized.includes(word));

  const rankedUnits = [...units].sort((a, b) => {
    const score = (unit: HealthUnitInput) => {
      let value = unit.waitTime + (unit.currentOccupancy / Math.max(unit.capacity, 1)) * 60;
      const type = unit.type.toLowerCase();
      const services = `${unit.specialties.join(" ")} ${unit.medicines.join(" ")} ${unit.vaccines.join(" ")}`.toLowerCase();
      if (isEmergency && (type.includes("hospital") || type.includes("upa") || services.includes("urg"))) value -= 90;
      if (hasImage && (type.includes("hospital") || type.includes("upa") || services.includes("derm") || services.includes("urg"))) value -= 24;
      if (hasAudio && (type.includes("hospital") || type.includes("upa"))) value -= 12;
      if (wantsPrimary && (type.includes("ubs") || services.includes("vacin"))) value -= 70;
      return value;
    };
    return score(a) - score(b);
  });

  const unit = rankedUnits[0];
  return {
    summary: `Com base no ${hasImage ? "texto/imagem" : hasAudio ? "texto/audio" : "texto"} enviado, ha uma queixa que precisa de avaliacao presencial.`,
    possibleProblem: isEmergency
      ? "O quadro pode envolver sinais de urgencia, como falta de ar, dor no peito, desmaio ou sangramento."
      : "O quadro informado nao permite diagnostico definitivo, mas sugere necessidade de avaliacao clinica.",
    riskLevel: isEmergency ? "alto" : "moderado",
    redFlags: isEmergency ? ["Falta de ar", "Dor no peito", "Desmaio", "Sangramento intenso"] : ["Piora rapida", "Dor intensa", "Febre persistente"],
    recommendedAction: isEmergency
      ? "Procure urgencia imediatamente. Se houver risco imediato, acione o SAMU 192."
      : unit
        ? `E recomendado ir para ${unit.name}, pois ela atende ${unit.specialties.join(", ") || unit.type}. Se houver piora rapida ou sintomas graves, acione o SAMU 192.`
        : "Procure a unidade indicada para avaliacao. Se houver piora rapida ou sintomas graves, acione o SAMU 192.",
    recommendedUnitId: unit?.id || "",
    shouldCallSamu: isEmergency,
    ambulancePhone: "192",
    unitPhone: unit?.phone,
    routeInstruction: unit ? `Compare a rota ate ${unit.name} e outras unidades proximas no painel de rotas.` : "Libere sua localizacao para comparar rotas das unidades proximas.",
    confidence: 0.58,
  };
};

const parseDataUrl = (dataUrl: string) => {
  const [meta, base64] = dataUrl.split(",");
  const mimeType = meta?.match(/data:(.*?);base64/)?.[1] || "application/octet-stream";
  return {
    mimeType,
    buffer: Buffer.from(base64 || "", "base64"),
  };
};

const safeJson = (value: string) => {
  const cleaned = value.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  return JSON.parse(cleaned);
};

export default async function handler(request: any, response: any) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.OPENAI_API_KEY) {
    return response.status(200).json({
      ...buildLocalFallback(request.body?.units, request.body?.text, request.body?.attachments),
      summary: "OPENAI_API_KEY nÃ£o configurada. Resultado local de seguranÃ§a retornado.",
    });
  }

  try {
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const {
      text,
      mode,
      attachments = [],
      location,
      units = [],
    }: {
      text?: string;
      mode?: string;
      attachments?: Attachment[];
      location?: { lat: number; lng: number; accuracy?: number } | null;
      units?: HealthUnitInput[];
    } = request.body || {};

    const images = attachments.filter((item) => item.kind === "image").slice(0, 2);
    const audios = attachments.filter((item) => item.kind === "audio").slice(0, 1);
    const audioTranscripts: string[] = [];

    for (const audio of audios) {
      const parsed = parseDataUrl(audio.dataUrl);
      const file = await toFile(parsed.buffer, audio.name || "audio.webm", {
        type: audio.mimeType || parsed.mimeType,
      });
      const transcription = await client.audio.transcriptions.create({
        model: transcriptionModel,
        file,
      });
      audioTranscripts.push(transcription.text || "");
    }

    const content: any[] = [
      {
        type: "input_text",
        text: [
          `Mensagem do paciente: ${text || "Sem texto informado."}`,
          `Modo escolhido: ${mode || "texto"}.`,
          `TranscriÃ§Ã£o de Ã¡udio: ${audioTranscripts.join("\n") || "Nenhum Ã¡udio anexado."}`,
          `Anexos recebidos: ${images.length} imagem(ns) e ${audios.length} audio(s). Considere obrigatoriamente todos os anexos enviados.`,
          `LocalizaÃ§Ã£o aproximada: ${location ? `${location.lat}, ${location.lng}, precisÃ£o ${location.accuracy || "desconhecida"}m` : "nÃ£o informada"}.`,
          `Unidades disponÃ­veis: ${JSON.stringify(units)}`,
        ].join("\n\n"),
      },
    ];

    for (const image of images) {
      content.push({
        type: "input_image",
        image_url: image.dataUrl,
        detail: "high",
      });
    }

    const aiResponse = await client.responses.create({
      model: triageModel,
      instructions:
        "VocÃª Ã© um assistente de triagem em saÃºde pÃºblica no Brasil, integrado ao HospMap. NÃ£o faÃ§a diagnÃ³stico definitivo. Analise obrigatoriamente todo o texto, a transcriÃ§Ã£o de Ã¡udio e cada imagem anexada para estimar risco, sinais de alerta e unidade de atendimento mais adequada entre as unidades fornecidas. NÃ£o presuma uma doenÃ§a fixa: decida pelo conteÃºdo recebido e pelos serviÃ§os/capacidade das unidades. Escreva o summary em linguagem direta, comeÃ§ando com 'Com base no texto/audio/imagem enviado...' quando houver anexos. Escreva possibleProblem como 'voce pode estar com...' ou 'o quadro sugere...', sempre deixando claro que e uma hipotese de triagem, nao diagnostico. Escreva recommendedAction como 'e recomendado que va para [nome da unidade] para tratar/avaliar', justificando pelo servico da unidade. Em sinais graves, recomende SAMU 192. Inclua tambÃ©m telefone para ambulÃ¢ncia, telefone da unidade quando existir e orientaÃ§Ã£o de rota caso a pessoa vÃ¡ por conta prÃ³pria. Responda somente JSON vÃ¡lido com os campos: summary, possibleProblem, riskLevel (baixo|moderado|alto|emergencia), redFlags array, recommendedAction, recommendedUnitId, shouldCallSamu boolean, ambulancePhone, unitPhone, routeInstruction, confidence number entre 0 e 1.",
      input: [
        {
          role: "user",
          content,
        },
      ],
    });

    const parsed = safeJson(aiResponse.output_text || "{}");
    return response.status(200).json({
      ...buildLocalFallback(units, text, attachments),
      ...parsed,
      recommendedUnitId: units.some((unit) => unit.id === parsed.recommendedUnitId)
        ? parsed.recommendedUnitId
        : buildLocalFallback(units, text, attachments).recommendedUnitId,
    });
  } catch (error) {
    console.error("triage-api-error", error);
    return response.status(200).json({
      ...buildLocalFallback(request.body?.units, request.body?.text, request.body?.attachments),
      summary: "NÃ£o foi possÃ­vel concluir a anÃ¡lise externa. Resultado local de seguranÃ§a retornado.",
    });
  }
}


