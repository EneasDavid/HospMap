type HealthUnit = {
  id: string;
  name: string;
  type: "UBS" | "UPA" | "Hospital" | "Farmácia" | "Emergência";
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

export default async function handler(request: any, response: any) {
  const city = normalize(String(request.query?.city || "maceio"));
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

  const units = fallbackUnits.filter((unit) => {
    const sameCity = normalize(unit.city) === city;
    return Number.isFinite(lat) && Number.isFinite(lng) ? true : sameCity || includeNearby;
  });

  return response.status(200).json({
    source: "CNES/DATASUS - Portal de Dados Abertos do SUS",
    governmentStatus,
    city: request.query?.city || "Maceió",
    includeNearby,
    location: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
    units,
  });
}
