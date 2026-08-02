import { cachedQuery } from "./_lib/resilience.js";

type AlertSource = "e-SUS Sinan" | "SISS-Geo" | "e-SUS VS / Notifica" | "Ministério da Saúde / PNI";

type PublicAlert = {
  id: string;
  source: AlertSource;
  sourceRecordId: string;
  title: string;
  summary: string;
  severity: "informativo" | "atencao" | "alto";
  municipalityCode: string;
  municipality: string;
  publishedAt: string;
  updatedAt: string;
  sourceUrl: string;
  recommendedCareLevel: "primario" | "secundario" | "terciario";
};

const sourceConfigs: Array<{
  source: AlertSource;
  env: string;
  officialUrl: string;
}> = [
  {
    source: "e-SUS Sinan",
    env: "ESUS_SINAN_PUBLIC_ALERTS_URL",
    officialUrl: "https://plataforma.saude.gov.br/esussinan/",
  },
  {
    source: "SISS-Geo",
    env: "SISSGEO_PUBLIC_ALERTS_URL",
    officialUrl: "https://sissgeo.fiocruz.br/",
  },
  {
    source: "e-SUS VS / Notifica",
    env: "ESUS_NOTIFICA_PUBLIC_ALERTS_URL",
    officialUrl: "https://datasus.saude.gov.br/notifica/",
  },
];

const clean = (value: unknown, max = 500) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const normalizeSeverity = (value: unknown): PublicAlert["severity"] => {
  const text = clean(value).toLowerCase();
  if (["alto", "high", "grave", "emergencia", "emergência"].includes(text)) return "alto";
  if (["atencao", "atenção", "medium", "moderado"].includes(text)) return "atencao";
  return "informativo";
};

const normalizeAlert = (
  item: Record<string, unknown>,
  source: AlertSource,
  officialUrl: string,
  municipalityCode: string,
  municipality: string,
): PublicAlert | null => {
  const recordId = clean(item.id || item.codigo || item.recordId || item.numero, 120);
  const title = clean(item.title || item.titulo || item.agravo || item.evento, 180);
  const summary = clean(item.summary || item.resumo || item.descricao || item.description, 800);
  const publishedAt = clean(item.publishedAt || item.dataPublicacao || item.data || item.createdAt, 40);
  if (!recordId || !title || !summary || !publishedAt) return null;

  const severity = normalizeSeverity(item.severity || item.gravidade || item.nivel);
  return {
    id: `${source.toLowerCase().replace(/\W+/g, "-")}:${recordId}:${municipalityCode}`,
    source,
    sourceRecordId: recordId,
    title,
    summary,
    severity,
    municipalityCode,
    municipality,
    publishedAt: new Date(publishedAt).toISOString(),
    updatedAt: new Date(clean(item.updatedAt || item.dataAtualizacao || publishedAt, 40)).toISOString(),
    sourceUrl: clean(item.sourceUrl || item.url, 500) || officialUrl,
    recommendedCareLevel: severity === "alto" ? "terciario" : severity === "atencao" ? "secundario" : "primario",
  };
};

const decodeHtml = (value: string) =>
  value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const parseBrazilianDate = (value: string) => {
  const match = value.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (!match) return null;
  return new Date(
    Date.UTC(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
      Number(match[4] || 12),
      Number(match[5] || 0),
      Number(match[6] || 0),
    ),
  ).toISOString();
};

const fetchPublicSissGeo = async (municipalityCode: string, municipality: string) => {
  return cachedQuery(`query:siss-geo:${municipalityCode}`, async () => {
  try {
    const result = await fetch("https://sissgeo.fiocruz.br/mapaRegistrosInicial.xhtml", {
      headers: { Accept: "text/html", "User-Agent": "HospMap/2.0 (public-health-alerts)" },
      signal: AbortSignal.timeout(25_000),
    });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    const html = await result.text();
    const table = html.match(/<tbody id="accordion:tabelaRegistro_data"[^>]*>([\s\S]*?)<\/tbody>/)?.[1] || "";
    const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)];
    const alerts = rows
      .map((row) => {
        const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => decodeHtml(cell[1]));
        const [recordId, rawDate, commonName, scientificName, validation, , recordMunicipality] = cells;
        const publishedAt = parseBrazilianDate(rawDate || "");
        if (!recordId || !publishedAt || !recordMunicipality) return null;
        if (recordMunicipality.localeCompare(municipality, "pt-BR", { sensitivity: "base" }) !== 0) return null;
        const animal = commonName || scientificName || "animal silvestre";
        return {
          id: `siss-geo:${recordId}:${municipalityCode}`,
          source: "SISS-Geo" as const,
          sourceRecordId: recordId,
          title: `Registro público de fauna: ${animal}`,
          summary: `O SISS-Geo publicou uma observação de ${animal} em ${recordMunicipality}. Situação de validação taxonômica: ${validation || "não informada"}. Este registro não significa, por si só, surto ou doença confirmada.`,
          severity: "informativo" as const,
          municipalityCode,
          municipality: recordMunicipality,
          publishedAt,
          updatedAt: publishedAt,
          sourceUrl: "https://sissgeo.fiocruz.br/mapaRegistrosInicial.xhtml",
          recommendedCareLevel: "primario" as const,
        };
      })
      .filter(Boolean);
    return { status: "connected", alerts: alerts as PublicAlert[] };
  } catch {
    return { status: "unavailable", alerts: [] as PublicAlert[] };
  }
  }, { freshMs: 5 * 60_000, staleMs: 30 * 60_000 });
};

const PNI_URL = "https://www.gov.br/saude/pt-br/vacinacao/vacinacao/";

const fetchPublicPni = async (municipalityCode: string, municipality: string) => {
  return cachedQuery(`query:pni-calendar:${municipalityCode}`, async () => {
  try {
    const result = await fetch(PNI_URL, {
      headers: { Accept: "text/html", "User-Agent": "HospMap/2.0 (official-vaccination-scraper)" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    const html = decodeHtml(await result.text());
    const isCurrent =
      html.includes("Calendário Nacional de Vacinação") &&
      html.includes("Calendário Nacional de Vacinação - 2026") &&
      html.includes("disponível durante todo o ano");
    if (!isCurrent) return { status: "unavailable", alerts: [] as PublicAlert[] };

    const alert: PublicAlert = {
      id: `ministerio-da-saude-pni:calendario-nacional-2026:${municipalityCode}`,
      source: "Ministério da Saúde / PNI",
      sourceRecordId: "calendario-nacional-2026",
      title: "Calendário Nacional de Vacinação 2026 vigente",
      summary: `O Ministério da Saúde informa que a vacinação de rotina fica disponível durante todo o ano. Em ${municipality}, procure uma unidade de atenção primária e leve o Cartão de Vacinas; a ausência do cartão não impede a aplicação das doses indicadas.`,
      severity: "informativo",
      municipalityCode,
      municipality,
      publishedAt: "2026-03-02T12:00:00.000Z",
      updatedAt: "2026-03-02T12:00:00.000Z",
      sourceUrl: PNI_URL,
      recommendedCareLevel: "primario",
    };
    return { status: "connected", alerts: [alert] };
  } catch {
    return { status: "unavailable", alerts: [] as PublicAlert[] };
  }
  }, { freshMs: 60 * 60_000, staleMs: 24 * 60 * 60_000 });
};

const fetchSource = async (
  config: (typeof sourceConfigs)[number],
  location: { municipalityCode: string; municipality: string; lat: number; lng: number },
) => {
  const endpoint = process.env[config.env];
  if (!endpoint) {
    if (config.source === "SISS-Geo") {
      const publicResult = await fetchPublicSissGeo(location.municipalityCode, location.municipality);
      return {
        source: config.source,
        status: publicResult.status,
        officialUrl: config.officialUrl,
        alerts: publicResult.alerts,
      };
    }
    return { source: config.source, status: "not-configured", officialUrl: config.officialUrl, alerts: [] as PublicAlert[] };
  }

  try {
    const url = new URL(endpoint);
    url.searchParams.set("codigo_municipio", location.municipalityCode);
    url.searchParams.set("municipio", location.municipality);
    url.searchParams.set("lat", String(location.lat));
    url.searchParams.set("lng", String(location.lng));
    const result = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...(process.env.HEALTH_ALERTS_API_TOKEN
          ? { Authorization: `Bearer ${process.env.HEALTH_ALERTS_API_TOKEN}` }
          : {}),
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    const payload = await result.json();
    const records = Array.isArray(payload) ? payload : payload.alerts || payload.items || payload.registros || [];
    const alerts = records
      .map((item: Record<string, unknown>) =>
        normalizeAlert(item, config.source, config.officialUrl, location.municipalityCode, location.municipality),
      )
      .filter(Boolean);
    return { source: config.source, status: "connected", officialUrl: config.officialUrl, alerts };
  } catch {
    return { source: config.source, status: "unavailable", officialUrl: config.officialUrl, alerts: [] as PublicAlert[] };
  }
};

export default async function handler(request: any, response: any) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido" });
  }

  const lat = Number(request.query?.lat);
  const lng = Number(request.query?.lng);
  const municipalityCode = clean(request.query?.municipalityCode, 12).replace(/\D/g, "");
  const municipality = clean(request.query?.municipality, 120);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !municipalityCode || !municipality) {
    return response.status(400).json({ error: "Localidade completa é obrigatória", alerts: [] });
  }

  const sources = await Promise.all(
    [
      ...sourceConfigs.map((config) => fetchSource(config, { municipalityCode, municipality, lat, lng })),
      fetchPublicPni(municipalityCode, municipality).then((result) => ({
        source: "Ministério da Saúde / PNI" as const,
        status: result.status,
        officialUrl: PNI_URL,
        alerts: result.alerts,
      })),
    ],
  );
  const alerts = sources
    .flatMap((source) => source.alerts)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  response.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  return response.status(200).json({
    alerts,
    sources: sources.map(({ alerts: sourceAlerts, ...source }) => ({ ...source, count: sourceAlerts.length })),
    privacy: "Somente dados públicos ou agregados; nenhum registro pessoal é armazenado.",
    checkedAt: new Date().toISOString(),
  });
}
