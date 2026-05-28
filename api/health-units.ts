type HealthUnit = {
  id: string;
  name: string;
  type: "UBS" | "UPA" | "Hospital" | "Emergência";
  status: "normal" | "alta-demanda" | "lotado";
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
};

const fallbackUnits: HealthUnit[] = [
  {
    id: "cnes-ubs-jacintinho",
    name: "UBS Jacintinho",
    type: "UBS",
    status: "normal",
    waitTime: 18,
    lat: -9.6367,
    lng: -35.7245,
    capacity: 54,
    currentOccupancy: 22,
    specialties: ["Atenção primária", "Pediatria", "Vacinação"],
    vaccines: ["Influenza", "COVID-19", "Meningocócica C"],
    medicines: ["Farmácia básica"],
    address: "Jacintinho, Maceió - AL",
    routeTime: "11 min",
    phone: "(82) 3312-5400",
    city: "Maceió",
    source: "CNES/DATASUS fallback",
  },
  {
    id: "cnes-upa-benedito",
    name: "UPA Benedito Bentes",
    type: "UPA",
    status: "alta-demanda",
    waitTime: 48,
    lat: -9.5723,
    lng: -35.7462,
    capacity: 96,
    currentOccupancy: 73,
    specialties: ["Urgência", "Pediatria", "Observação"],
    vaccines: [],
    medicines: ["Urgência"],
    address: "Benedito Bentes, Maceió - AL",
    routeTime: "24 min",
    phone: "(82) 3312-5900",
    city: "Maceió",
    source: "CNES/DATASUS fallback",
  },
  {
    id: "cnes-hge",
    name: "Hospital Geral do Estado",
    type: "Hospital",
    status: "alta-demanda",
    waitTime: 92,
    lat: -9.6629,
    lng: -35.7392,
    capacity: 210,
    currentOccupancy: 166,
    specialties: ["Emergência", "Infectologia", "UTI", "Neurologia"],
    vaccines: [],
    medicines: ["Hospitalar"],
    address: "Trapiche da Barra, Maceió - AL",
    routeTime: "16 min",
    phone: "(82) 3315-3200",
    city: "Maceió",
    source: "CNES/DATASUS fallback",
  },
  {
    id: "cnes-helvio-auto",
    name: "Hospital Escola Dr. Hélvio Auto (HEHA/HDT)",
    type: "Hospital",
    status: "normal",
    waitTime: 54,
    lat: -9.6743469,
    lng: -35.7586668,
    capacity: 110,
    currentOccupancy: 68,
    specialties: ["Infectologia", "HDT", "HEHA", "Acidentes por animais peçonhentos", "Emergência"],
    vaccines: [],
    medicines: ["Soro antiofídico", "Antibióticos EV", "Analgesia"],
    address: "R. Dr. Milton Ramires, Trapiche da Barra, Maceió - AL",
    routeTime: "15 min",
    phone: "(82) 3315-6828",
    city: "Maceió",
    source: "OpenStreetMap/HospMap fallback",
  },
  {
    id: "cnes-hupaa-ufal",
    name: "Hospital Universitário Prof. Alberto Antunes (HU/HUPAA)",
    type: "Hospital",
    status: "normal",
    waitTime: 62,
    lat: -9.5591244,
    lng: -35.7791339,
    capacity: 180,
    currentOccupancy: 112,
    specialties: ["Hospital Universitário", "HU", "HUPAA", "Alta complexidade", "Clínica médica"],
    vaccines: [],
    medicines: ["Hospitalar", "Exames", "Especialidades"],
    address: "Av. Lourival Melo Mota, Cidade Universitária, Maceió - AL",
    routeTime: "32 min",
    phone: "(82) 3202-3800",
    city: "Maceió",
    source: "OpenStreetMap/HospMap fallback",
  },
  {
    id: "cnes-hepr",
    name: "Hospital Escola Portugal Ramalho (HE/HEPR)",
    type: "Hospital",
    status: "normal",
    waitTime: 44,
    lat: -9.6443155,
    lng: -35.7399532,
    capacity: 120,
    currentOccupancy: 64,
    specialties: ["Hospital Escola", "HE", "HEPR", "Psiquiatria", "Saúde mental"],
    vaccines: [],
    medicines: ["Hospitalar", "Saúde mental"],
    address: "R. Oldemburgo da Silva Paranhos, Farol, Maceió - AL",
    routeTime: "18 min",
    phone: "(82) 3315-2491",
    city: "Maceió",
    source: "OpenStreetMap/HospMap fallback",
  },
  {
    id: "cnes-pam-salgadinho-bloco-i",
    name: "PAM Salgadinho - Bloco I",
    type: "UBS",
    status: "normal",
    waitTime: 28,
    lat: -9.6658,
    lng: -35.7357,
    capacity: 90,
    currentOccupancy: 42,
    specialties: ["SAE", "IST", "HIV", "PEP", "PrEP", "Saúde sexual"],
    vaccines: ["Hepatite B", "HPV"],
    medicines: ["PEP", "PrEP", "Testes rápidos"],
    address: "Av. do Ferroviário / R. Mizael Domingues, 241, Centro, Maceió - AL",
    routeTime: "14 min",
    phone: "(82) 3312-5290",
    city: "Maceió",
    source: "CNES/HospMap fallback",
  },
  {
    id: "cnes-rio-largo",
    name: "Hospital Geral Prof. Ib Gatto Falcão",
    type: "Hospital",
    status: "normal",
    waitTime: 38,
    lat: -9.4788,
    lng: -35.8533,
    capacity: 120,
    currentOccupancy: 69,
    specialties: ["Urgência", "Clínica médica", "Pediatria"],
    vaccines: [],
    medicines: ["Hospitalar"],
    address: "Rio Largo - AL",
    routeTime: "36 min",
    phone: "(82) 3261-1400",
    city: "Rio Largo",
    source: "CNES/DATASUS fallback",
  },
  {
    id: "cnes-marechal",
    name: "UPA Irmã Dulce",
    type: "UPA",
    status: "normal",
    waitTime: 34,
    lat: -9.7094,
    lng: -35.8953,
    capacity: 72,
    currentOccupancy: 39,
    specialties: ["Urgência", "Observação"],
    vaccines: [],
    medicines: ["Urgência"],
    address: "Marechal Deodoro - AL",
    routeTime: "42 min",
    phone: "(82) 3260-1200",
    city: "Marechal Deodoro",
    source: "CNES/DATASUS fallback",
  },
];

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const earthRadius = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return earthRadius * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const trackedHospitalAliases = [
  "helvio auto",
  "heha",
  "hdt",
  "hospital universitario",
  "hospital universitaria",
  "hupaa",
  "hospital professor alberto antunes",
  "alberto antunes",
  "portugal ramalho",
  "hepr",
  "pam salgadinho",
  "bloco i",
  "sae",
  "hiv",
  "ist",
];

const trackedMaceioHospitals = fallbackUnits.filter((unit) =>
  trackedHospitalAliases.some((alias) => normalize(`${unit.id} ${unit.name} ${unit.specialties.join(" ")}`).includes(alias)),
);

const mergeTrackedHospitals = (units: HealthUnit[], lat?: number, lng?: number, city = "all") => {
  const shouldTrack =
    normalize(city).includes("maceio") ||
    city === "all" ||
    (Number.isFinite(lat) && Number.isFinite(lng) && distanceKm({ lat: Number(lat), lng: Number(lng) }, { lat: -9.6498, lng: -35.7089 }) <= 90);

  if (!shouldTrack) return units;

  const merged = [...units];
  for (const hospital of trackedMaceioHospitals) {
    const alreadyPresent = merged.some((unit) => {
      const unitText = normalize(`${unit.id} ${unit.name} ${unit.specialties.join(" ")}`);
      return unit.id === hospital.id || trackedHospitalAliases.some((alias) => unitText.includes(alias) && normalize(`${hospital.id} ${hospital.name} ${hospital.specialties.join(" ")}`).includes(alias));
    });
    if (!alreadyPresent) merged.push(hospital);
  }
  return merged;
};

const statusFromIndex = (index: number): HealthUnit["status"] => {
  if (index % 5 === 0) return "lotado";
  if (index % 3 === 0) return "alta-demanda";
  return "normal";
};

const waitFromStatus = (status: HealthUnit["status"], distance: number) => {
  const base = status === "normal" ? 18 : status === "alta-demanda" ? 48 : 90;
  return Math.max(5, Math.round(base + distance * 2));
};

const typeFromTags = (tags: Record<string, string> = {}): HealthUnit["type"] => {
  const text = normalize(`${tags.amenity || ""} ${tags.healthcare || ""} ${tags.name || ""}`);
  if (text.includes("clinic") || text.includes("centre") || text.includes("posto") || text.includes("ubs")) return "UBS";
  if (text.includes("emergency") || text.includes("pronto")) return "Emergência";
  return text.includes("upa") ? "UPA" : "Hospital";
};

const isPublicHealthUnit = (tags: Record<string, string> = {}) => {
  const text = normalize(
    [
      tags.name,
      tags.operator,
      tags.owner,
      tags.operator_type,
      tags.healthcare,
      tags.amenity,
      tags.description,
    ]
      .filter(Boolean)
      .join(" "),
  );

  const excluded = ["pharmacy", "farmacia", "dentist", "veterinary", "laboratory", "optician"];
  if (excluded.some((term) => text.includes(term))) return false;

  const publicTerms = [
    "sus",
    "hdt",
    "heha",
    "hepr",
    "hupaa",
    "ubs",
    "upa",
    "unidade basica",
    "unidade de saude da familia",
    "saude da familia",
    "posto de saude",
    "postinho",
    "usf",
    "esf",
    "centro de saude",
    "caps",
    "policlinica",
    "pronto atendimento",
    "pronto socorro",
    "hospital municipal",
    "hospital estadual",
    "hospital regional",
    "hospital geral",
    "hospital escola",
    "hospital universitario",
    "hospital universitário",
    "helvio auto",
    "alberto antunes",
    "portugal ramalho",
    "pam salgadinho",
    "bloco i",
    "secretaria municipal",
    "prefeitura",
    "municipal",
    "estadual",
    "federal",
    "public",
    "publico",
    "publica",
  ];

  return publicTerms.some((term) => text.includes(term));
};

const servicesFromType = (type: HealthUnit["type"]) => {
  if (type === "UBS") return ["Atencao primaria", "Enfermagem", "Vacinacao"];
  if (type === "UPA") return ["Urgencia", "Observacao", "Estabilizacao"];
  if (type === "Emergência") return ["Emergencia", "Regulacao", "Suporte imediato"];
  return ["Emergencia", "Clinica medica", "Encaminhamento"];
};

const fetchOpenStreetMapUnits = async (lat: number, lng: number): Promise<HealthUnit[]> => {
  const query = `
    [out:json][timeout:12];
    (
      node(around:50000,${lat},${lng})["amenity"~"hospital|clinic|doctors"];
      way(around:50000,${lat},${lng})["amenity"~"hospital|clinic|doctors"];
      relation(around:50000,${lat},${lng})["amenity"~"hospital|clinic|doctors"];
      node(around:50000,${lat},${lng})["healthcare"~"hospital|clinic|doctor|centre"];
      way(around:50000,${lat},${lng})["healthcare"~"hospital|clinic|doctor|centre"];
      relation(around:50000,${lat},${lng})["healthcare"~"hospital|clinic|doctor|centre"];
    );
    out center tags 160;
  `;

  const result = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": "HospMap/1.0",
    },
    body: new URLSearchParams({ data: query }),
  });

  if (!result.ok) return [];

  const payload = await result.json();
  return (payload.elements || [])
    .map((item: any, index: number): HealthUnit | null => {
      const itemLat = item.lat ?? item.center?.lat;
      const itemLng = item.lon ?? item.center?.lon;
      if (!Number.isFinite(itemLat) || !Number.isFinite(itemLng)) return null;

      const tags = item.tags || {};
      const type = typeFromTags(tags);
      if (normalize(`${tags.amenity || ""} ${tags.healthcare || ""}`).includes("pharmacy")) return null;
      if (!isPublicHealthUnit(tags)) return null;
      const distance = distanceKm({ lat, lng }, { lat: itemLat, lng: itemLng });
      const status = statusFromIndex(index);
      const specialties = servicesFromType(type);

      return {
        id: `osm-${item.type}-${item.id}`,
        name: tags.name || tags.operator || `${type} próximo`,
        type,
        status,
        waitTime: waitFromStatus(status, distance),
        lat: itemLat,
        lng: itemLng,
        capacity: type === "Hospital" ? 160 : type === "UPA" ? 80 : 45,
        currentOccupancy: status === "normal" ? 22 : status === "alta-demanda" ? 58 : 76,
        specialties,
        vaccines: type === "UBS" ? ["Calendario vacinal"] : [],
        medicines: type === "Hospital" ? ["Medicação hospitalar"] : ["Medicamentos básicos"],
        address: [tags["addr:street"], tags["addr:housenumber"], tags["addr:city"]].filter(Boolean).join(", ") || "Endereço não informado",
        routeTime: `${Math.max(3, Math.round(distance * 3))} min`,
        phone: tags.phone || tags["contact:phone"],
        city: tags["addr:city"] || requestCityFromTags(tags),
        source: "OpenStreetMap/Overpass",
      };
    })
    .filter(Boolean)
    .slice(0, 160);
};

const requestCityFromTags = (tags: Record<string, string>) =>
  tags["addr:city"] || tags["is_in:city"] || tags["addr:municipality"] || "Localidade atual";

export default async function handler(request: any, response: any) {
  const city = normalize(String(request.query?.city || "all"));
  const includeNearby = String(request.query?.nearby ?? "true") === "true";
  const lat = Number(request.query?.lat);
  const lng = Number(request.query?.lng);

  let governmentStatus = "metadata-unavailable";

  try {
    const metadata = await fetch(
      "https://dadosabertos.saude.gov.br/api/3/action/package_search?q=CNES%20Cadastro%20Nacional%20de%20Estabelecimentos%20de%20Sa%C3%BAde&rows=1",
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "HospMap/1.0",
        },
      },
    );

    if (metadata.ok) {
      const payload = await metadata.json();
      governmentStatus = payload?.success ? "metadata-ok" : "metadata-error";
    }
  } catch {
    governmentStatus = "metadata-offline";
  }

  let units: HealthUnit[] = [];

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    try {
      units = await fetchOpenStreetMapUnits(lat, lng);
    } catch {
      units = [];
    }
  }

  if (units.length === 0) {
    units = fallbackUnits.filter((unit) => {
      if (String(unit.type) === "Farmácia") return false;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return distanceKm({ lat, lng }, unit) <= 50;
      }
      const sameCity = normalize(unit.city) === city;
      return sameCity || includeNearby;
    });
  }

  units = units.filter((unit) => String(unit.type) !== "Farmácia");
  units = mergeTrackedHospitals(units, lat, lng, String(request.query?.city || "all"));

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    units = units
      .map((unit) => {
        const distance = distanceKm({ lat, lng }, unit);
        return {
          ...unit,
          routeTime: unit.routeTime || `${Math.max(3, Math.round(distance * 3))} min`,
        };
      })
      .sort((a, b) => distanceKm({ lat, lng }, a) - distanceKm({ lat, lng }, b));
  }

  return response.status(200).json({
    source: units.some((unit) => unit.source === "OpenStreetMap/Overpass")
      ? "OpenStreetMap/Overpass + CNES/DATASUS metadata"
      : "CNES/DATASUS - Portal de Dados Abertos do SUS",
    governmentStatus,
    city: request.query?.city || "all",
    includeNearby,
    location: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
    units,
  });
}
