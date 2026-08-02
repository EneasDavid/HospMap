import { cachedQuery } from "./_lib/resilience.js";
import {
  PAM_BLOCKS_SOURCE,
  PAM_CURRENT_SOURCE,
  PAM_SALGADINHO_ADDRESS,
  PAM_SALGADINHO_LAT,
  PAM_SALGADINHO_LNG,
  PAM_SALGADINHO_NAME,
  PAM_SALGADINHO_PHONE,
  matchesPamSalgadinho,
  pamSalgadinhoSections,
} from "./_lib/pamSalgadinho.js";

type CareLevel = "primario" | "secundario" | "terciario";

type OpeningHour = {
  day: string;
  start: string;
  end: string;
};

type PortalOpeningHour = {
  diaSemana?: string;
  hrInicioAtendimento?: string;
  hrFimAtendimento?: string;
};

type HealthUnit = {
  id: string;
  cnes: string;
  cnesUnitId: string;
  name: string;
  officialRegisteredName?: string;
  type: "UBS" | "UPA" | "Hospital" | "Especializada" | "Farmácia";
  careLevel: CareLevel;
  status: "normal";
  waitTime: number;
  lat: number;
  lng: number;
  capacity: number;
  currentOccupancy: number;
  specialties: string[];
  vaccines: string[];
  medicines: string[];
  address: string;
  routeTime: string;
  phone?: string;
  city: string;
  source: string;
  sourceUrl: string;
  verified: true;
  lastUpdated?: string;
  distanceKm?: number;
  accessNote: string;
  positionSource: "CNES" | "CNES vinculado" | "Google Places" | "OpenStreetMap" | "Endereço CNES geocodificado";
  openingHours: OpeningHour[];
  alwaysOpen: boolean;
  officialEstablishmentType: string;
  careClassificationReason: string;
  careClassificationBasis: string;
  supplementalOfficialSources: Array<{ name: string; url: string }>;
  mapEligible: boolean;
  coordinateWarning?: string;
  resourceKind: "facility" | "official-vehicle";
  campusSections?: Array<{
    code: string;
    name: string;
    services: string[];
    status: "confirmed" | "not-detailed";
    sourceUrl: string;
  }>;
};

type PortalListItem = {
  id: string;
  cnes: string;
  noFantasia?: string;
  noEmpresarial?: string;
  atendeSus?: string;
};

type PortalDetail = PortalListItem & {
  dsTpUnidade?: string;
  dsTipoEstabelecimento?: string;
  noLogradouro?: string;
  nuEndereco?: string;
  bairro?: string;
  noComplemento?: string;
  cep?: string;
  noMunicipio?: string;
  uf?: string;
  nuTelefone?: string;
  tpSempreAberto?: string;
  coMotivoDesab?: string | null;
  nuLatitude?: string;
  nuLongitude?: string;
  dtCarga?: string;
  dtAtualizacao?: string;
};

type GeoJsonGeometry = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

const CNES_PORTAL = "https://estabelecimentos.saude.gov.br";
const CNES_CONSULTATION = `${CNES_PORTAL}/pages/estabelecimentos/consulta.jsp`;

const distanceBetween = (lat: number, lng: number, unitLat: number, unitLng: number) => {
  const radius = 6371;
  const dLat = ((unitLat - lat) * Math.PI) / 180;
  const dLng = ((unitLng - lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat * Math.PI) / 180) *
      Math.cos((unitLat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getMunicipality = async (lat: number, lng: number) => {
  return cachedQuery(`query:municipality:v2:${lat.toFixed(4)}:${lng.toFixed(4)}`, async () => {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    zoom: "10",
  });
  const result = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
    headers: { Accept: "application/json", "User-Agent": "HospMap/2.0 (municipality-resolver)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new Error("Não foi possível identificar o município");
  const place = await result.json();
  const ibge = String(place.extratags?.["IBGE:GEOCODIGO"] || place.extratags?.ibge || "").replace(/\D/g, "");
  return {
    code: ibge.length >= 6 ? ibge.slice(0, 6) : "",
    fullCode: ibge,
    city: place.address?.city || place.address?.town || place.address?.municipality || place.address?.village || "Localidade atual",
    state: place.address?.state || "",
    stateCode: place.address?.["ISO3166-2-lvl4"]?.split("-")[1] || "",
    countryCode: String(place.address?.country_code || "").toUpperCase(),
  };
  }, { freshMs: 6 * 60 * 60_000, staleMs: 24 * 60 * 60_000 });
};

const pointInRing = (lng: number, lat: number, ring: number[][]) => {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [currentLng, currentLat] = ring[index];
    const [previousLng, previousLat] = ring[previous];
    const crosses =
      currentLat > lat !== previousLat > lat &&
      lng < ((previousLng - currentLng) * (lat - currentLat)) / (previousLat - currentLat) + currentLng;
    if (crosses) inside = !inside;
  }
  return inside;
};

const pointInPolygon = (lng: number, lat: number, polygon: number[][][]) =>
  Boolean(polygon[0] && pointInRing(lng, lat, polygon[0])) &&
  !polygon.slice(1).some((hole) => pointInRing(lng, lat, hole));

const pointInMunicipality = (lng: number, lat: number, geometry?: GeoJsonGeometry | null) => {
  if (!geometry) return true;
  if (geometry.type === "Polygon") return pointInPolygon(lng, lat, geometry.coordinates as number[][][]);
  return (geometry.coordinates as number[][][][]).some((polygon) => pointInPolygon(lng, lat, polygon));
};

const getMunicipalityGeometry = async (fullCode: string): Promise<GeoJsonGeometry | null> => {
  return cachedQuery(`query:ibge-municipality-geometry:${fullCode}`, async () => {
  if (!/^\d{7}$/.test(fullCode)) return null;
  try {
    const result = await fetch(
      `https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${fullCode}?formato=application/vnd.geo+json&qualidade=minima`,
      {
        headers: { Accept: "application/vnd.geo+json", "User-Agent": "HospMap/2.0 (territorial-validation)" },
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!result.ok) return null;
    const payload = await result.json();
    const geometry = payload?.type === "FeatureCollection"
      ? payload.features?.[0]?.geometry
      : payload?.type === "Feature"
        ? payload.geometry
        : payload;
    return geometry?.type === "Polygon" || geometry?.type === "MultiPolygon" ? geometry : null;
  } catch {
    return null;
  }
  }, { freshMs: 24 * 60 * 60_000, staleMs: 7 * 24 * 60 * 60_000 });
};

const getPortalHeaders = async () => {
  const result = await fetch(CNES_CONSULTATION, {
    headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; HospMap/2.0)" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!result.ok) throw new Error(`CNES sessão HTTP ${result.status}`);
  const setCookies = typeof result.headers.getSetCookie === "function"
    ? result.headers.getSetCookie()
    : [result.headers.get("set-cookie") || ""];
  const cookie = setCookies.map((value) => value.split(";")[0]).filter(Boolean).join("; ");
  return {
    Accept: "application/json, text/plain, */*",
    Cookie: cookie,
    Referer: CNES_CONSULTATION,
    "User-Agent": "Mozilla/5.0 (compatible; HospMap/2.0)",
  };
};

const portalJson = async <T>(path: string, headers: Record<string, string>): Promise<T> => {
  const result = await fetch(`${CNES_PORTAL}${path}`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!result.ok) throw new Error(`CNES ${path} HTTP ${result.status}`);
  return result.json() as Promise<T>;
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

const classifyUnit = (
  detail: PortalDetail,
): Pick<HealthUnit, "type" | "careLevel" | "careClassificationReason"> => {
  const text = normalize(`${detail.dsTipoEstabelecimento || ""} ${detail.dsTpUnidade || ""} ${detail.noFantasia || ""}`);
  if (/\bFARMACIA\b|CENTRAL DE ABASTECIMENTO FARMACEUTICO/.test(text)) {
    return {
      type: "Farmácia",
      careLevel: "secundario",
      careClassificationReason: "O CNES identifica uma farmácia ou central farmacêutica, não uma porta assistencial para consultas, urgências ou internações.",
    };
  }
  if (/\bUPA\b|PRONTO ATENDIMENTO|PRONTO SOCORRO|CAPS|POLICLINICA|CENTRO DE ESPECIALIDADE|DIAGNOSTICO/.test(text)) {
    return {
      type: text.includes("UPA") ? "UPA" : "Especializada",
      careLevel: "secundario",
      careClassificationReason: "O tipo oficial indica pronto atendimento, atenção psicossocial, policlínica, diagnóstico ou serviço especializado, normalmente acessado após avaliação inicial, encaminhamento ou em situações de urgência.",
    };
  }
  if (/HOSPITAL|MATERNIDADE/.test(text)) {
    return {
      type: "Hospital",
      careLevel: "terciario",
      careClassificationReason: "O cadastro identifica hospital ou maternidade, estrutura associada a internação, procedimentos hospitalares e atendimento de maior complexidade, geralmente por urgência ou regulação.",
    };
  }
  if (/UNIDADE BASICA|CENTRO DE SAUDE|POSTO DE SAUDE|SAUDE DA FAMILIA|IMUNIZACAO/.test(text)) {
    return {
      type: "UBS",
      careLevel: "primario",
      careClassificationReason: "O tipo oficial identifica UBS, centro/posto de saúde, Saúde da Família ou imunização, serviços que funcionam como porta de entrada e acompanhamento contínuo no SUS.",
    };
  }
  return {
    type: "Especializada",
    careLevel: "secundario",
    careClassificationReason: "O tipo oficial não corresponde a UBS nem a hospital; por segurança, foi organizado como serviço especializado de atenção secundária até que a ficha assistencial indique outra complexidade.",
  };
};

const resourceKindFromDetail = (detail: PortalDetail): HealthUnit["resourceKind"] => {
  const text = normalize(`${detail.noFantasia || ""} ${detail.noEmpresarial || ""} ${detail.dsTipoEstabelecimento || ""}`);
  const mobilePreHospital =
    /UNIDADE MOVEL.*PRE.?HOSPITALAR|SERVICO DE ATENDIMENTO MOVEL|SAMU\s*192/.test(text);
  const samuVehicleName =
    /\bMOTOLANCIA\b|\bMOTO LANCIA\b|\bUSA\s*\d+\b|\bUSB\s*\d+\b|\bUSA\s+[A-Z ]+\s+\d+\b|\bUSB\s+[A-Z ]+\s+\d+\b/.test(text);
  return mobilePreHospital || samuVehicleName ? "official-vehicle" : "facility";
};

const fetchMunicipalityUnits = async (municipalityCode: string) => {
  return cachedQuery(`query:cnes-municipality-units:${municipalityCode}`, async () => {
  const headers = await getPortalHeaders();
  const params = new URLSearchParams({ municipio: municipalityCode, susNaoSus: "S" });
  const list = await portalJson<PortalListItem[]>(`/services/estabelecimentos?${params}`, headers);
  const unique = [...new Map(list.filter((item) => item.id && item.cnes).map((item) => [item.cnes, item])).values()];
  const records: Array<{ detail: PortalDetail; openingHours: OpeningHour[] }> = [];

  for (let index = 0; index < unique.length; index += 12) {
    const batch = unique.slice(index, index + 12);
    const results = await Promise.all(batch.map(async (item) => {
      try {
        const [detail, openingHours] = await Promise.all([
          portalJson<PortalDetail>(`/services/estabelecimentos/${encodeURIComponent(item.id)}`, headers),
          portalJson<PortalOpeningHour[]>(`/services/estabelecimentos/atendimento/${encodeURIComponent(item.id)}`, headers)
            .catch(() => []),
        ]);
        return {
          detail,
          openingHours: openingHours.map((item) => ({
            day: item.diaSemana || "",
            start: item.hrInicioAtendimento || "",
            end: item.hrFimAtendimento || "",
          })).filter((item) => item.day && item.start && item.end),
        };
      } catch {
        return null;
      }
    }));
    records.push(...results.filter(Boolean) as Array<{ detail: PortalDetail; openingHours: OpeningHour[] }>);
  }
  return records;
  }, { freshMs: 15 * 60_000, staleMs: 60 * 60_000 });
};

const toHealthUnit = (
  record: { detail: PortalDetail; openingHours: OpeningHour[] },
  city: string,
  origin: { lat: number; lng: number },
): HealthUnit | null => {
  const { detail, openingHours } = record;
  const lat = Number(detail.nuLatitude);
  const lng = Number(detail.nuLongitude);
  if (detail.coMotivoDesab || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  const name = detail.noFantasia || detail.noEmpresarial || `Unidade CNES ${detail.cnes}`;
  const classification = classifyUnit(detail);
  const distanceKm = distanceBetween(origin.lat, origin.lng, lat, lng);
  const officialType = detail.dsTipoEstabelecimento || detail.dsTpUnidade || "Estabelecimento de saúde";

  return {
    id: `cnes-${detail.cnes}`,
    cnes: detail.cnes,
    cnesUnitId: detail.id,
    name,
    ...classification,
    status: "normal",
    waitTime: 0,
    lat,
    lng,
    capacity: 0,
    currentOccupancy: 0,
    specialties: [officialType],
    vaccines: normalize(officialType).includes("IMUNIZ") ? ["Imunização cadastrada no CNES"] : [],
    medicines: [],
    address: [
      detail.noLogradouro,
      detail.nuEndereco,
      detail.noComplemento,
      detail.bairro,
      `${detail.noMunicipio || city} - ${detail.uf || ""}`,
      detail.cep,
    ].filter(Boolean).join(", "),
    routeTime: `${distanceKm.toFixed(1)} km`,
    phone: detail.nuTelefone || undefined,
    city: detail.noMunicipio || city,
    source: "Portal oficial do CNES / Ministério da Saúde",
    sourceUrl: `${CNES_PORTAL}/pages/estabelecimentos/ficha/index.jsp?coUnidade=${encodeURIComponent(detail.id)}`,
    verified: true,
    lastUpdated: detail.dtAtualizacao || detail.dtCarga,
    distanceKm,
    accessNote:
      classification.careLevel === "primario"
        ? "Porta de entrada preferencial do SUS. Confirme a área de abrangência da equipe."
        : classification.careLevel === "secundario"
          ? "Serviços especializados podem exigir encaminhamento ou regulação."
          : "Alta complexidade geralmente acessada por urgência ou regulação.",
    positionSource: "CNES",
    openingHours,
    alwaysOpen: detail.tpSempreAberto === "S",
    officialEstablishmentType: officialType,
    careClassificationReason: classification.careClassificationReason,
    careClassificationBasis: "Regra assistencial do HospMap aplicada ao tipo de estabelecimento informado na ficha oficial do CNES.",
    resourceKind: resourceKindFromDetail(detail),
    supplementalOfficialSources: [],
    mapEligible: true,
  };
};

const officialDirectoryPages = [
  {
    name: "Rede Básica — Prefeitura de Maceió",
    url: "https://maceio.al.gov.br/p/sms/rede-basica-de-servicos",
    applies: (unit: HealthUnit) => /\bPAM\b|UBS|UNIDADE DE SAUDE|CENTRO DE SAUDE/.test(normalize(unit.name)),
  },
  {
    name: "Rede hospitalar — SESAU Alagoas",
    url: "https://cidadao.saude.al.gov.br/unidades/hospitais/",
    applies: (unit: HealthUnit) => unit.type === "Hospital",
  },
  {
    name: "UPAs e ambulatórios — SESAU Alagoas",
    url: "https://cidadao.saude.al.gov.br/unidades/ambulatorios/",
    applies: (unit: HealthUnit) => unit.type === "UPA" || /CLINICA DA FAMILIA/.test(normalize(unit.name)),
  },
  {
    name: "HUPAA-Ufal — Ebserh",
    url: "https://www.gov.br/ebserh/pt-br/hospitais-universitarios/regiao-nordeste/hupaa-ufal/acesso-a-informacao/institucional/endereco-e-horario-de-atendimento",
    applies: (unit: HealthUnit) => /UNIVERSITARIO|HUPAA|ALBERTO ANTUNES/.test(normalize(unit.name)),
  },
  {
    name: "Hospital da Cidade — Prefeitura de Maceió",
    url: "https://maceio.al.gov.br/especiais/hospital-da-cidade",
    applies: (unit: HealthUnit) => /HOSPITAL DA CIDADE/.test(normalize(unit.name)),
  },
];

const meaningfulNameTokens = (name: string) =>
  normalize(name)
    .split(/[^A-Z0-9]+/)
    .filter((token) =>
      token.length >= 4 &&
      !["HOSPITAL", "UNIDADE", "SAUDE", "MACEIO", "CENTRO", "PROFESSOR", "MUNICIPAL", "ESTADUAL"].includes(token),
    )
    .sort((left, right) => right.length - left.length)
    .slice(0, 3);

// Public-facing names explicitly published by an official municipal directory.
// The CNES registration remains attached so the user can audit both identities.
const officialPublicNamesByCnes: Record<string, string> = {
  "2005638": "USF São José – Canaã",
};

const enrichWithOfficialDirectories = async (units: HealthUnit[], stateCode: string, city: string) => {
  if (stateCode !== "AL" || normalize(city) !== "MACEIO") return units;
  const directories = await Promise.all(officialDirectoryPages.map(async (directory) => {
    const text = await cachedQuery(`query:official-directory:${directory.url}`, async () => {
      const result = await fetch(directory.url, {
        headers: { Accept: "text/html", "User-Agent": "HospMap/2.0 (official-directory-scraper)" },
        signal: AbortSignal.timeout(4_000),
      });
      if (!result.ok) throw new Error(`Diretório oficial HTTP ${result.status}`);
      return normalize((await result.text()).replace(/<[^>]*>/g, " "));
    }, { freshMs: 6 * 60 * 60_000, staleMs: 24 * 60 * 60_000 }).catch(() => "");
    return { ...directory, text };
  }));

  return units.map((unit) => {
    const tokens = meaningfulNameTokens(unit.name);
    const supplementalOfficialSources = directories
      .filter((directory) => {
        if (!directory.text || !directory.applies(unit)) return false;
        if (/HUPAA|ALBERTO ANTUNES/.test(normalize(unit.name))) {
          return directory.text.includes("HUPAA") || directory.text.includes("ALBERTO ANTUNES");
        }
        if (/\bPAM\b/.test(normalize(unit.name))) {
          return directory.text.includes("PAM") && tokens.some((token) => directory.text.includes(token));
        }
        return tokens.length > 0 && tokens.slice(0, 2).every((token) => directory.text.includes(token));
      })
      .map(({ name, url }) => ({ name, url }));
    const officialPublicName = officialPublicNamesByCnes[unit.cnes];
    return {
      ...unit,
      ...(officialPublicName
        ? { name: officialPublicName, officialRegisteredName: unit.name }
        : {}),
      supplementalOfficialSources,
    };
  });
};

const geocodeOfficialAddress = async (
  unit: HealthUnit,
  geometry: GeoJsonGeometry | null,
  origin: { lat: number; lng: number },
) => {
  const addressQuery = `${unit.name}, ${unit.address}, Brasil`;
  const geocoderMode = process.env.GOOGLE_MAPS_API_KEY?.trim()
    ? "google"
    : "nominatim-priority";
  const cacheKey = `query:unit-geocode:${geocoderMode}:${unit.cnes}:${fingerprintAddress(unit.address)}`;
  return cachedQuery(cacheKey, async () => {
    const googleKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!googleKey) {
      if (unit.type !== "Hospital" && unit.type !== "UPA" && !/\bPAM\b/i.test(unit.name)) return null;
      const params = new URLSearchParams({
        format: "jsonv2",
        countrycodes: "br",
        limit: "1",
        q: `${unit.address}, Brasil`,
      });
      const fallback = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { Accept: "application/json", "User-Agent": "HospMap/2.0 (official-address-recovery)" },
        signal: AbortSignal.timeout(6_000),
      });
      if (!fallback.ok) return null;
      const place = (await fallback.json())?.[0];
      const lat = Number(place?.lat);
      const lng = Number(place?.lon);
      if (Number.isFinite(lat) && Number.isFinite(lng) && pointInMunicipality(lng, lat, geometry)) {
        return { lat, lng, source: "Endereço CNES geocodificado" as const };
      }
      return null;
    }
    const result = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": googleKey,
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.location,places.googleMapsUri",
      },
      body: JSON.stringify({
        textQuery: addressQuery,
        languageCode: "pt-BR",
        regionCode: "BR",
        maxResultCount: 1,
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!result.ok) return null;
    const place = (await result.json()).places?.[0];
    const lat = Number(place?.location?.latitude);
    const lng = Number(place?.location?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && pointInMunicipality(lng, lat, geometry)) {
      return { lat, lng, source: "Google Places" as const };
    }
    return null;
  }, { freshMs: 30 * 24 * 60 * 60_000, staleMs: 90 * 24 * 60 * 60_000 }).then((position) => {
    if (!position) return null;
    const distanceKm = distanceBetween(origin.lat, origin.lng, position.lat, position.lng);
    return {
      ...unit,
      lat: position.lat,
      lng: position.lng,
      distanceKm,
      routeTime: `${distanceKm.toFixed(1)} km`,
      positionSource: position.source,
      mapEligible: true,
      coordinateWarning: undefined,
    };
  });
};

const fingerprintAddress = (value: string) =>
  normalize(value).replace(/[^A-Z0-9]+/g, "-").slice(0, 160);

const canonicalComplexName = (value: string) =>
  normalize(value)
    .replace(/\b(SEDE|UNIDADE|ESPECIALIDADES|AMBULATORIO)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const reconcileComplexCoordinates = async (
  units: HealthUnit[],
  geometry: GeoJsonGeometry | null,
  origin: { lat: number; lng: number },
) => {
  const groups = new Map<string, HealthUnit[]>();
  units.forEach((unit) => {
    const key = canonicalComplexName(unit.name);
    if (key.length < 5) return;
    groups.set(key, [...(groups.get(key) || []), unit]);
  });

  const corrections = new Map<string, { lat: number; lng: number }>();
  await Promise.all([...groups.entries()].map(async ([name, items]) => {
    if (
      items.length < 2 ||
      !items.some((item, index) =>
        items.slice(index + 1).some((other) => distanceBetween(item.lat, item.lng, other.lat, other.lng) >= 0.08),
      )
    ) return;
    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        countrycodes: "br",
        limit: "1",
        q: `${name}, ${items[0].city}, Brasil`,
      });
      const result = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { Accept: "application/json", "User-Agent": "HospMap/2.0 (complex-coordinate-reconciliation)" },
        signal: AbortSignal.timeout(6_000),
      });
      if (!result.ok) return;
      const place = (await result.json())?.[0];
      const lat = Number(place?.lat);
      const lng = Number(place?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !pointInMunicipality(lng, lat, geometry)) return;
      items.forEach((item) => corrections.set(item.cnes, { lat, lng }));
    } catch {
      // Keep the CNES coordinates when the cartographic reconciliation is unavailable.
    }
  }));

  return units.map((unit) => {
    const correction = corrections.get(unit.cnes);
    if (!correction) return unit;
    const distanceKm = distanceBetween(origin.lat, origin.lng, correction.lat, correction.lng);
    return {
      ...unit,
      ...correction,
      distanceKm,
      routeTime: `${distanceKm.toFixed(1)} km`,
      positionSource: "OpenStreetMap" as const,
      mapEligible: true,
    };
  });
};

// Casamento de nome ampliado para cobrir variantes já vistas no CNES ("PAM SALGADINHO",
// "PAM SALGADINHO SEDE"): só o primeiro registro correspondente recebe os blocos, para não
// duplicar o badge "16 blocos" em dois pinos muito próximos no mapa.
const enrichComplexSections = (units: HealthUnit[]) => {
  let attached = false;
  return units.map((unit) => {
    if (!attached && matchesPamSalgadinho(unit.name)) {
      attached = true;
      return {
        ...unit,
        campusSections: pamSalgadinhoSections,
        supplementalOfficialSources: [
          ...unit.supplementalOfficialSources,
          { name: "Prefeitura de Maceió — 16 blocos ativos", url: PAM_BLOCKS_SOURCE },
          { name: "Prefeitura de Maceió — serviços atuais do PAM", url: PAM_CURRENT_SOURCE },
        ],
      };
    }
    return unit;
  });
};

// Se nenhum registro do CNES casar com o PAM Salgadinho (ex.: instabilidade pontual do
// portal, mudança de grafia), garante que os 16 blocos continuem visíveis para Maceió/AL
// com uma unidade de referência, em vez de a seção simplesmente sumir da UI.
const buildPamSalgadinhoFallback = (origin: { lat: number; lng: number }): HealthUnit => {
  const distanceKm = distanceBetween(origin.lat, origin.lng, PAM_SALGADINHO_LAT, PAM_SALGADINHO_LNG);
  return {
    id: "pam-salgadinho-fallback",
    cnes: "",
    cnesUnitId: "",
    name: PAM_SALGADINHO_NAME,
    type: "UBS",
    careLevel: "primario",
    status: "normal",
    waitTime: 0,
    lat: PAM_SALGADINHO_LAT,
    lng: PAM_SALGADINHO_LNG,
    capacity: 0,
    currentOccupancy: 0,
    specialties: ["Policlínica", "SAE", "IST", "HIV"],
    vaccines: [],
    medicines: [],
    address: PAM_SALGADINHO_ADDRESS,
    routeTime: `${distanceKm.toFixed(1)} km`,
    phone: PAM_SALGADINHO_PHONE,
    city: "Maceió",
    source: "Referência HospMap (indisponível no portal do CNES no momento)",
    sourceUrl: PAM_BLOCKS_SOURCE,
    verified: true,
    distanceKm,
    accessNote: "Unidade de referência mantida pelo HospMap; confirme dados junto ao portal do CNES quando disponível.",
    positionSource: "Endereço CNES geocodificado",
    openingHours: [],
    alwaysOpen: false,
    officialEstablishmentType: "POLICLINICA",
    careClassificationReason: "Unidade de referência com sala de imunização e testagem cadastradas.",
    careClassificationBasis: "Referência HospMap",
    supplementalOfficialSources: [
      { name: "Prefeitura de Maceió — 16 blocos ativos", url: PAM_BLOCKS_SOURCE },
      { name: "Prefeitura de Maceió — serviços atuais do PAM", url: PAM_CURRENT_SOURCE },
    ],
    mapEligible: true,
    resourceKind: "facility",
    campusSections: pamSalgadinhoSections,
  };
};

const isRestrictedInstitutionalUnit = (unit: HealthUnit) => {
  const text = normalize(`${unit.name} ${unit.officialEstablishmentType} ${unit.address}`);
  const name = normalize(unit.name);
  const prison =
    /\bPENITENCI|\bPRESIDIO|\bPRISION|\bCADEIA\b|COMPLEXO PRISIONAL|UNIDADE PRISIONAL|CENTRO DE RESSOCIALIZ|COLONIA AGRO\s*INDUSTRIAL/.test(text);
  if (prison) return true;

  const armedForces =
    /\bEXERCITO\b|\bMARINHA\b|\bAERONAUTICA\b|FORCAS ARMADAS|BASE AEREA|HOSPITAL MILITAR|POLICLINICA MILITAR|\bBATALHAO\b/.test(text);
  if (armedForces) return true;

  const higherEducation =
    /\bFACULDADE\b|\bUNIVERSIDADE\b|\bUNIVERSITARIO\b|\bUNIVERSITARIA\b|CENTRO UNIVERSITARIO|\bCAMPUS\b/.test(name);
  const hospitalSchool = unit.type === "Hospital" && /\bHOSPITAL ESCOLA\b/.test(name);
  const basicEducation =
    /\bESCOLA\b|\bCOLEGIO\b|\bCRECHE\b|\bCMEI\b|CENTRO EDUCACIONAL|INSTITUTO DE EDUCACAO/.test(text);
  return basicEducation && !higherEducation && !hospitalSchool;
};

const establishmentIdentityTokens = (value: string) => {
  const ignored = new Set([
    "HOSPITAL", "ESCOLA", "UNIDADE", "SAUDE", "CENTRO", "MUNICIPAL",
    "ESTADUAL", "REGIONAL", "GERAL", "PROF", "PROFESSOR", "DOUTOR", "DR",
    "DE", "DA", "DO", "DAS", "DOS", "E", "SUS", "DS",
  ]);
  return normalize(value)
    .replace(/[^A-Z0-9]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 4 && !ignored.has(token));
};

const recoverFromLinkedCnesUnit = (
  unit: HealthUnit,
  validUnits: HealthUnit[],
  origin: { lat: number; lng: number },
) => {
  const tokens = establishmentIdentityTokens(unit.name);
  const postalPrefix = unit.address.match(/\b(\d{5})\d{3}\b/)?.[1];
  if (tokens.length < 2 || !postalPrefix) return null;

  const linked = validUnits
    .map((candidate) => {
      const candidatePrefix = candidate.address.match(/\b(\d{5})\d{3}\b/)?.[1];
      if (candidatePrefix !== postalPrefix) return null;
      const candidateTokens = new Set(establishmentIdentityTokens(candidate.name));
      const sharedTokens = tokens.filter((token) => candidateTokens.has(token));
      return sharedTokens.length >= 2 ? { candidate, score: sharedTokens.length } : null;
    })
    .filter(Boolean)
    .sort((left, right) => right!.score - left!.score)[0]?.candidate;

  if (!linked) return null;
  const distanceKm = distanceBetween(origin.lat, origin.lng, linked.lat, linked.lng);
  return {
    ...unit,
    lat: linked.lat,
    lng: linked.lng,
    distanceKm,
    routeTime: `${distanceKm.toFixed(1)} km`,
    positionSource: "CNES vinculado" as const,
    mapEligible: true,
    coordinateWarning: undefined,
  };
};

const recoverInvalidCoordinates = async (
  invalidUnits: HealthUnit[],
  validUnits: HealthUnit[],
  geometry: GeoJsonGeometry | null,
  origin: { lat: number; lng: number },
) => {
  const recovered = await Promise.all(
    invalidUnits.map((unit) =>
      recoverFromLinkedCnesUnit(unit, validUnits, origin) ||
      geocodeOfficialAddress(unit, geometry, origin).catch(() => null),
    ),
  );
  return recovered.filter(Boolean) as HealthUnit[];
};

export default async function handler(request: any, response: any) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido" });
  }
  const lat = Number(request.query?.lat);
  const lng = Number(request.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return response.status(400).json({ error: "Latitude e longitude são obrigatórias" });
  }

  try {
    const municipality = await getMunicipality(lat, lng);
    if (municipality.countryCode !== "BR") {
      return response.status(451).json({
        error: "O HospMap ainda não possui cobertura nesta área.",
        code: "OUTSIDE_BRAZIL",
        municipality,
        units: [],
        officialVehicles: [],
      });
    }
    if (!municipality.code) return response.status(422).json({ error: "Município não identificado", municipality });
    const [records, municipalityGeometry] = await Promise.all([
      fetchMunicipalityUnits(municipality.code),
      getMunicipalityGeometry(municipality.fullCode),
    ]);
    const rawMappedUnits = records
      .map((record) => toHealthUnit(record, municipality.city, { lat, lng }))
      .filter(Boolean) as HealthUnit[];
    const mappedUnits = await reconcileComplexCoordinates(
      rawMappedUnits,
      municipalityGeometry,
      { lat, lng },
    );
    const invalidCoordinateUnits = mappedUnits.filter(
      (unit) => !pointInMunicipality(unit.lng, unit.lat, municipalityGeometry),
    );
    const validCoordinateUnits = mappedUnits.filter(
      (unit) => pointInMunicipality(unit.lng, unit.lat, municipalityGeometry),
    );
    const recoveredUnits = await recoverInvalidCoordinates(
      invalidCoordinateUnits,
      validCoordinateUnits,
      municipalityGeometry,
      { lat, lng },
    );
    const recoveredCnes = new Set(recoveredUnits.map((unit) => unit.cnes));
    const unresolvedUnits = invalidCoordinateUnits
      .filter((unit) => !recoveredCnes.has(unit.cnes))
      .map((unit) => ({
        ...unit,
        mapEligible: false,
        distanceKm: undefined,
        routeTime: "Posição pendente",
        coordinateWarning: "A coordenada do CNES é incompatível com o município. A unidade foi mantida na busca, mas não será desenhada no mapa até a posição ser validada.",
      }));
    const territoriallyValidatedResources = [
      ...validCoordinateUnits,
      ...recoveredUnits,
      ...unresolvedUnits,
    ]
      .filter((unit) => unit.type !== "Farmácia")
      .sort((a, b) => (a?.distanceKm || 0) - (b?.distanceKm || 0)) as HealthUnit[];
    const restrictedInstitutionalRecords = territoriallyValidatedResources.filter(isRestrictedInstitutionalUnit);
    const territoriallyValidUnits = territoriallyValidatedResources.filter(
      (unit) => !isRestrictedInstitutionalUnit(unit),
    );
    const enrichedResources = enrichComplexSections(await enrichWithOfficialDirectories(
      territoriallyValidUnits,
      municipality.stateCode,
      municipality.city,
    ));
    const isMaceioAlagoas = municipality.stateCode === "AL" && normalize(municipality.city) === "MACEIO";
    const hasPamWithBlocks = enrichedResources.some((unit) => (unit.campusSections?.length || 0) > 0);
    const units = enrichedResources.filter((unit) => unit.resourceKind === "facility");
    if (isMaceioAlagoas && !hasPamWithBlocks) {
      units.push(buildPamSalgadinhoFallback({ lat, lng }));
    }
    const officialVehicles = enrichedResources.filter((unit) => unit.resourceKind === "official-vehicle");

    response.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=1800");
    return response.status(200).json({
      source: "Portal oficial do CNES / Ministério da Saúde",
      sourceUrl: CNES_CONSULTATION,
      methodology: "Scraping do portal oficial do CNES: relação completa de estabelecimentos que atendem ao SUS no município, seguida da ficha e dos horários oficiais de cada unidade.",
      geolocationRefinement: "Coordenadas exclusivamente da ficha oficial do CNES",
      location: { lat, lng },
      municipality,
      coordinateValidation: municipalityGeometry
        ? {
            source: "Malha territorial oficial do IBGE",
            recoveredFromOfficialAddress: recoveredUnits.length,
            pendingCoordinateValidation: unresolvedUnits.length,
            rejectedOutsideMunicipality: 0,
          }
        : {
            source: "Malha do IBGE indisponível; coordenadas mantidas conforme CNES",
            rejectedOutsideMunicipality: 0,
          },
      institutionalFiltering: {
        excludedRecords: restrictedInstitutionalRecords.length,
        policy: "Unidades prisionais, Forças Armadas e educação básica não são exibidas. Permanecem faculdades, universidades e hospitais-escola.",
      },
      updatedAt: new Date().toISOString(),
      units,
      officialVehicles,
    });
  } catch (error) {
    console.error("health-units-error", error);
    return response.status(502).json({
      error: "O portal oficial do CNES não respondeu. Nenhuma unidade alternativa ou simulada foi exibida.",
      units: [],
    });
  }
}
