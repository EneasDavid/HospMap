import {
  AlertTriangle,
  Building2,
  Clock,
  Cross,
  LocateFixed,
  MapPin,
  Navigation2,
  Pill,
  ShieldAlert,
  Syringe,
  Users,
} from "lucide-react";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { Button } from "./ui/button";

export interface HealthUnit {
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
}

export const healthUnits: HealthUnit[] = [
  {
    id: "ubs-jacintinho",
    name: "UBS Jacintinho",
    type: "UBS",
    status: "normal",
    waitTime: 18,
    lat: -9.6367,
    lng: -35.7245,
    capacity: 54,
    currentOccupancy: 22,
    specialties: ["Clínico Geral", "Pediatria", "Vacinação"],
    vaccines: ["Influenza", "COVID-19", "Tríplice viral"],
    medicines: ["Dipirona", "Losartana", "Metformina"],
    address: "R. Afonso Pena, Jacintinho",
    routeTime: "11 min",
  },
  {
    id: "upa-benedito",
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
    medicines: ["Antitérmicos", "Soro", "Antibióticos"],
    address: "Av. Cachoeira do Meirim, Benedito Bentes",
    routeTime: "24 min",
  },
  {
    id: "hge",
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
    medicines: ["Antibióticos EV", "Soro", "Analgesia"],
    address: "Av. Siqueira Campos, Trapiche da Barra",
    routeTime: "16 min",
  },
  {
    id: "upa-trapiche",
    name: "UPA Trapiche",
    type: "UPA",
    status: "lotado",
    waitTime: 118,
    lat: -9.6768,
    lng: -35.7565,
    capacity: 82,
    currentOccupancy: 80,
    specialties: ["Urgência", "Estabilização", "Pediatria"],
    vaccines: [],
    medicines: ["Soro", "Antitérmicos"],
    address: "Trapiche da Barra, Maceió",
    routeTime: "18 min",
  },
  {
    id: "farmacia-centro",
    name: "Farmácia Popular Centro",
    type: "Farmácia",
    status: "normal",
    waitTime: 6,
    lat: -9.6666,
    lng: -35.7355,
    capacity: 34,
    currentOccupancy: 9,
    specialties: ["Medicamentos", "Hipertensão", "Diabetes"],
    vaccines: [],
    medicines: ["Atenolol", "Sinvastatina", "Insulinas"],
    address: "Centro, Maceió",
    routeTime: "9 min",
  },
  {
    id: "ubs-ponta-verde",
    name: "UBS Ponta Verde",
    type: "UBS",
    status: "normal",
    waitTime: 21,
    lat: -9.6602,
    lng: -35.7047,
    capacity: 62,
    currentOccupancy: 29,
    specialties: ["Clínico Geral", "Enfermagem", "Vacinação"],
    vaccines: ["Meningocócica C", "Hepatite B", "Febre amarela"],
    medicines: ["Paracetamol", "Sais de reidratação"],
    address: "Ponta Verde, Maceió",
    routeTime: "13 min",
  },
  {
    id: "samu-farol",
    name: "Base SAMU Farol",
    type: "Emergência",
    status: "normal",
    waitTime: 0,
    lat: -9.6488,
    lng: -35.735,
    capacity: 12,
    currentOccupancy: 4,
    specialties: ["192", "Regulação", "Suporte avançado"],
    vaccines: [],
    medicines: ["Atendimento móvel"],
    address: "Farol, Maceió",
    routeTime: "Emergência",
  },
];

const bounds = {
  north: -9.555,
  south: -9.705,
  west: -35.785,
  east: -35.685,
};

const tiles = [
  [1640, 2157],
  [1641, 2157],
  [1642, 2157],
  [1640, 2158],
  [1641, 2158],
  [1642, 2158],
  [1640, 2159],
  [1641, 2159],
  [1642, 2159],
];

const getPosition = (lat: number, lng: number) => ({
  left: `${((lng - bounds.west) / (bounds.east - bounds.west)) * 100}%`,
  top: `${((bounds.north - lat) / (bounds.north - bounds.south)) * 100}%`,
});

const getStatusColor = (status: HealthUnit["status"]) => {
  if (status === "normal") return "bg-[#22c55e] shadow-[0_0_14px_rgba(34,197,94,0.55)]";
  if (status === "alta-demanda") return "bg-[#eab308] shadow-[0_0_14px_rgba(234,179,8,0.55)]";
  return "bg-[#ef4444] shadow-[0_0_16px_rgba(239,68,68,0.65)]";
};

const getStatusLabel = (status: HealthUnit["status"]) => {
  if (status === "normal") return "Normal";
  if (status === "alta-demanda") return "Alta demanda";
  return "Lotado";
};

interface MapViewProps {
  onSelectUnit?: (unit: HealthUnit) => void;
  selectedUnitId?: string;
  showRiskArea?: boolean;
  showRouteToId?: string;
}

export function MapView({ onSelectUnit, selectedUnitId, showRiskArea = true, showRouteToId }: MapViewProps) {
  const routeTarget = healthUnits.find((unit) => unit.id === showRouteToId);

  return (
    <div className="relative size-full overflow-hidden bg-[#dfe9f5] dark:bg-[#070B14]">
      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 scale-110">
        {tiles.map(([x, y]) => (
          <img
            key={`${x}-${y}`}
            src={`https://tile.openstreetmap.org/12/${x}/${y}.png`}
            alt=""
            className="size-full object-cover opacity-95 saturate-[1.05] contrast-[1.02] dark:opacity-70 dark:invert dark:hue-rotate-180 dark:saturate-[0.8] dark:brightness-[0.72]"
            draggable={false}
          />
        ))}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-background/10 via-transparent to-background/35 dark:from-[#070B14]/65 dark:via-[#071123]/20 dark:to-[#070B14]/75" />

      {showRiskArea && (
        <div
          className="absolute rounded-full border-2 border-[#ef4444]/60 bg-[#ef4444]/18 shadow-[0_0_50px_rgba(239,68,68,0.24)] dark:bg-[#ef4444]/16"
          style={{ ...getPosition(-9.652, -35.724), width: "34%", height: "21%", transform: "translate(-50%, -50%) rotate(-10deg)" }}
        >
          <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-red-400/40 bg-card/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <ShieldAlert className="size-4 text-red-500" />
            <span className="font-medium">Área de risco: meningite</span>
          </div>
        </div>
      )}

      {routeTarget && (
        <svg className="absolute inset-0 z-10 size-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d={`M 51 63 C 48 55, 55 48, ${parseFloat(getPosition(routeTarget.lat, routeTarget.lng).left)} ${parseFloat(getPosition(routeTarget.lat, routeTarget.lng).top)}`}
            fill="none"
            stroke="#5B4DFF"
            strokeWidth="1.4"
            strokeDasharray="3 2"
            strokeLinecap="round"
            className="drop-shadow-[0_0_8px_rgba(91,77,255,0.75)]"
          />
        </svg>
      )}

      <div className="absolute left-4 top-4 z-20 flex flex-wrap items-center gap-2">
        <Badge className="gap-2 rounded-full bg-card/95 px-3 py-2 text-foreground shadow-lg backdrop-blur hover:bg-card">
          <MapPin className="size-4 text-[#003B8E] dark:text-[#8ea2ff]" />
          Maceió - AL
        </Badge>
        <Badge variant="outline" className="rounded-full border-[#5B4DFF]/30 bg-card/90 px-3 py-2 shadow-lg backdrop-blur">
          Tempo real
        </Badge>
      </div>

      <Button
        size="icon"
        aria-label="Centralizar mapa em Maceió"
        className="absolute right-4 top-20 z-30 size-12 rounded-full bg-card/95 text-foreground shadow-xl backdrop-blur hover:bg-card"
      >
        <LocateFixed className="size-5 text-[#5B4DFF]" />
      </Button>

      <div className="absolute inset-0 z-20">
        {healthUnits.map((unit) => {
          const isSelected = unit.id === selectedUnitId || unit.id === showRouteToId;
          return (
            <button
              key={unit.id}
              className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer text-left"
              style={getPosition(unit.lat, unit.lng)}
              onClick={() => onSelectUnit?.(unit)}
              aria-label={`${unit.name}, ${getStatusLabel(unit.status)}`}
            >
              <span className={`relative grid size-9 place-items-center rounded-full border-2 border-white/90 ${getStatusColor(unit.status)} ${isSelected ? "scale-125 ring-4 ring-[#5B4DFF]/35" : ""}`}>
                {unit.type === "Farmácia" ? <Pill className="size-4 text-white" /> : unit.type === "UBS" ? <Cross className="size-4 text-white" /> : <Building2 className="size-4 text-white" />}
                <span className="absolute inset-0 rounded-full border border-white/60 animate-ping" />
              </span>

              <Card className="pointer-events-none absolute left-1/2 top-11 z-50 hidden w-[268px] -translate-x-1/2 border-2 bg-card/95 p-3 opacity-0 shadow-2xl backdrop-blur transition-opacity duration-200 group-hover:opacity-100 sm:block">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="leading-tight font-medium">{unit.name}</p>
                      <p className="text-xs text-muted-foreground">{unit.type} • {unit.address}</p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {getStatusLabel(unit.status)}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <span className="flex items-center gap-1 text-muted-foreground"><Clock className="size-3.5" />{unit.waitTime} min</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><Users className="size-3.5" />{unit.currentOccupancy}/{unit.capacity}</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><Navigation2 className="size-3.5" />{unit.routeTime}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {unit.specialties.slice(0, 3).map((item) => (
                      <Badge key={item} variant="secondary" className="text-[11px]">{item}</Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {unit.vaccines.length > 0 && <Badge className="gap-1 bg-[#003B8E] text-white hover:bg-[#003B8E]"><Syringe className="size-3" /> Vacinas</Badge>}
                    {unit.medicines.length > 0 && <Badge className="gap-1 bg-[#5B4DFF] text-white hover:bg-[#5B4DFF]"><Pill className="size-3" /> Medicamentos</Badge>}
                  </div>
                </div>
              </Card>
            </button>
          );
        })}
      </div>

      <div className="absolute bottom-24 left-3 right-3 z-30 rounded-2xl border bg-card/95 p-3 shadow-xl backdrop-blur md:bottom-4 md:left-4 md:right-auto md:max-w-[calc(100%-260px)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-sm"><span className="size-3 rounded-full bg-[#22c55e]" />Normal</span>
          <span className="flex items-center gap-2 text-sm"><span className="size-3 rounded-full bg-[#eab308]" />Alta demanda</span>
          <span className="flex items-center gap-2 text-sm"><span className="size-3 rounded-full bg-[#ef4444]" />Lotado</span>
          <span className="flex items-center gap-2 text-sm text-red-600 dark:text-red-300"><AlertTriangle className="size-4" />Risco epidemiológico</span>
        </div>
      </div>
    </div>
  );
}
