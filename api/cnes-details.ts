import { cachedQuery } from "./_lib/resilience.js";

const CNES_ORIGIN = "https://estabelecimentos.saude.gov.br";
const CNES_REFERER = `${CNES_ORIGIN}/pages/estabelecimentos/consulta.jsp`;

const modules: Record<string, (id: string) => string> = {
  identificacao: (id) => `estabelecimentos/${id}`,
  horariosFuncionamento: (id) => `estabelecimentos/atendimento/${id}`,
  caracterizacao: (id) => `estabelecimentos-caracterizacao/${id}`,
  atividades: (id) => `estabelecimentos-atividade/${id}`,
  atendimentosPrestados: (id) => `estabelecimentos-atendimento/${id}`,
  fluxoClientela: (id) => `estabelecimentos-clientela/${id}`,
  infraestrutura: (id) => `estabelecimentos-infra/${id}`,
  mantenedora: (id) => `estabelecimentos-mantenedora/${id}`,
  habilitacoes: (id) => `estabelecimentos-habilitacoes/${id}`,
  historicoHabilitacoes: (id) => `estabelecimentos-habilitacoes/historico/${id}`,
  homologacoes: (id) => `estabelecimentos-homologacoes/${id}`,
  historicoHomologacoes: (id) => `estabelecimentos-homologacoes/historico/${id}`,
  regrasContratuais: (id) => `estabelecimentos-regras-contratuais/${id}`,
  historicoRegrasContratuais: (id) => `estabelecimentos-regras-contratuais/historico/${id}`,
  contratosGestao: (id) => `estabelecimentos-contrato-gestao/${id}`,
  historicoContratosGestao: (id) => `estabelecimentos-contrato-gestao/historico/${id}`,
  incentivos: (id) => `estabelecimentos-incentivo/${id}`,
  historicoIncentivos: (id) => `estabelecimentos-incentivo/historico/${id}`,
  equipes: (id) => `estabelecimentos-equipes/${id}`,
  telessaude: (id) => `estabelecimentos-telessaude/${id}`,
  organizacoesParceiras: (id) => `estabelecimentos-org-parceria/${id}`,
  administracaoTerceiros: (id) => `estabelecimentos-adm-terceiro/${id}`,
  profissionaisAtivos: (id) => `estabelecimentos-profissionais/${id}`,
  profissionaisDesligados: (id) => `estabelecimentos-profissionais/desligados/${id}`,
  informacoesGerais: (id) => `estabelecimentos/informacoesGerais/${id}`,
  instalacoesFisicas: (id) => `estabelecimentos/instalacoes/${id}`,
  servicosApoio: (id) => `estabelecimentos/servicos-apoio/${id}`,
  servicosEspecializados: (id) => `estabelecimentos/servicos-especializados/${id}`,
  classificacoesServicos: (id) => `estabelecimentos/servicos-classificacao/${id}`,
  comissoes: (id) => `estabelecimentos/comissoes/${id}`,
  equipamentos: (id) => `estabelecimentos-equipamento/${id}`,
  rejeitos: (id) => `estabelecimentos-rejeito/${id}`,
  cooperativas: (id) => `estabelecimentos-cooperativas/${id}`,
  dialise: (id) => `estabelecimentos-dialise/${id}`,
  quimioterapiaRadioterapia: (id) => `estabelecimentos-quimio/${id}`,
  hemoterapia: (id) => `estabelecimentos-hemoterapia/${id}`,
  hospitalar: (id) => `estabelecimentos-hospitalar/${id}`,
  enderecoComplementar: (id) => `estabelecimentos-endereco-complementar/${id}`,
  mapeamentoEndereco: (id) => `estabelecimentos-mapeamento/${id}`,
  classificacaoPrincipal: (id) => `estabelecimentos-classificacao/${id}`,
  classificacoesSecundarias: (id) => `estabelecimentos-classificacao/secundarias/${id}`,
  residenciaTerapeutica: (id) => `estabelecimentos-residencia-terapeutica/${id}`,
  baseDescentralizada: (id) => `estabelecimentos-base-descentralizada/${id}`,
  samu192: (id) => `estabelecimentos-samu/${id}`,
};

const getSessionCookie = async () => {
  const response = await fetch(CNES_REFERER, {
    headers: { "User-Agent": "Mozilla/5.0 HospMap/2.0", Accept: "text/html" },
    signal: AbortSignal.timeout(10_000),
  });
  return response.headers.get("set-cookie")?.split(";")[0] || "";
};

const fetchCnesJson = async (path: string, cookie: string) => {
  try {
    const response = await fetch(`${CNES_ORIGIN}/services/${path}`, {
      headers: {
        Accept: "application/json, text/plain, */*",
        Referer: CNES_REFERER,
        "User-Agent": "Mozilla/5.0 HospMap/2.0",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return { available: false, status: response.status, data: null };
    return { available: true, status: response.status, data: await response.json() };
  } catch {
    return { available: false, status: 0, data: null };
  }
};

const runBatches = async <T, R>(items: T[], size: number, task: (item: T) => Promise<R>) => {
  const output: R[] = [];
  for (let index = 0; index < items.length; index += size) {
    output.push(...(await Promise.all(items.slice(index, index + size).map(task))));
  }
  return output;
};

const xmlEscape = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const xmlName = (value: string) => {
  const safe = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^A-Za-z0-9_.-]/g, "_");
  return /^[A-Za-z_]/.test(safe) ? safe : `campo_${safe}`;
};

const toXml = (name: string, value: any): string => {
  const tag = xmlName(name);
  if (value === null || value === undefined) return `<${tag}/>`;
  if (Array.isArray(value)) return `<${tag}>${value.map((item) => toXml("item", item)).join("")}</${tag}>`;
  if (typeof value === "object") {
    return `<${tag}>${Object.entries(value).map(([key, item]) => toXml(key, item)).join("")}</${tag}>`;
  }
  return `<${tag}>${xmlEscape(value)}</${tag}>`;
};

export const fetchCnesPayload = async (cnes: string) => cachedQuery(`query:cnes-details:${cnes}`, async () => {
  const cookie = await getSessionCookie();
  const search = await fetchCnesJson(`estabelecimentos?cnes=${cnes}`, cookie);
  const match = Array.isArray(search.data) ? search.data.find((item: any) => String(item.cnes) === cnes) : null;
  if (!match?.id) return null;

  const entries = Object.entries(modules);
  const results = await runBatches(entries, 7, async ([name, buildPath]) => {
    const result = await fetchCnesJson(buildPath(String(match.id)), cookie);
    return [name, result] as const;
  });
  return {
    metadata: {
      cnes,
      codigoUnidade: String(match.id),
      fonte: CNES_REFERER,
      consultadoEm: new Date().toISOString(),
      observacao: "Campos vazios indicam que o módulo não possui informação pública ou estava indisponível.",
    },
    resumoConsulta: match,
    modulos: Object.fromEntries(results),
  };
}, { freshMs: 60 * 60_000, staleMs: 24 * 60 * 60_000 });

export default async function handler(request: any, response: any) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido" });
  }

  const cnes = String(request.query?.cnes || "").replace(/\D/g, "");
  if (cnes.length !== 7) return response.status(400).json({ error: "Informe um CNES válido com sete dígitos" });

  try {
    const payload = await fetchCnesPayload(cnes);
    if (!payload) return response.status(404).json({ error: "Estabelecimento não localizado no portal CNES" });

    response.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    if (String(request.query?.format || "").toLowerCase() === "json") return response.status(200).json(payload);
    response.setHeader("Content-Type", "application/xml; charset=utf-8");
    response.setHeader("Content-Disposition", `inline; filename="cnes-${cnes}.xml"`);
    return response.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>${toXml("estabelecimentoCNES", payload)}`);
  } catch (error) {
    console.error("cnes-details-error", error);
    return response.status(502).json({ error: "O portal CNES não respondeu à consulta detalhada" });
  }
}
