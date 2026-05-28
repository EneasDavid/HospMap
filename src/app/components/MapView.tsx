import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  AlertTriangle,
  Building2,
  Cross,
  LocateFixed,
  Navigation2,
  ShieldAlert,
  Syringe,
} from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

export interface HealthUnit {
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
  city?: string;
  source?: string;
}

export interface UserLocation {
  lat: number;
  lng: number;
  accuracy?: number;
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
    phone: "(82) 3312-5400",
    city: "Maceió",
    source: "HospMap",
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
    phone: "(82) 3312-5900",
    city: "Maceió",
    source: "HospMap",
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
    phone: "(82) 3315-3200",
    city: "Maceió",
    source: "HospMap",
  },
  {
    id: "helvio-auto",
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
    address: "R. Dr. Milton Ramires, Trapiche da Barra, Maceió",
    routeTime: "15 min",
    phone: "(82) 3315-6828",
    city: "Maceió",
    source: "OpenStreetMap/HospMap",
  },
  {
    id: "hupaa-ufal",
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
    address: "Av. Lourival Melo Mota, Cidade Universitária, Maceió",
    routeTime: "32 min",
    phone: "(82) 3202-3800",
    city: "Maceió",
    source: "OpenStreetMap/HospMap",
  },
  {
    id: "hepr",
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
    address: "R. Oldemburgo da Silva Paranhos, Farol, Maceió",
    routeTime: "18 min",
    phone: "(82) 3315-2491",
    city: "Maceió",
    source: "OpenStreetMap/HospMap",
  },
  {
    id: "pam-salgadinho-bloco-i",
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
    address: "Av. do Ferroviário / R. Mizael Domingues, 241, Centro, Maceió",
    routeTime: "14 min",
    phone: "(82) 3312-5290",
    city: "Maceió",
    source: "CNES/HospMap",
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
    phone: "(82) 3312-5900",
    city: "Maceió",
    source: "HospMap",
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
    phone: "(82) 3312-5400",
    city: "Maceió",
    source: "HospMap",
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
    phone: "192",
    city: "Maceió",
    source: "HospMap",
  },
];

const fallbackCenter: L.LatLngExpression = [-14.235, -51.9253];
const cookieName = "hospmap_location";

const getStatusColor = (status: HealthUnit["status"]) => {
  if (status === "normal") return "#22c55e";
  if (status === "alta-demanda") return "#eab308";
  return "#ef4444";
};

const getStatusLabel = (status: HealthUnit["status"]) => {
  if (status === "normal") return "Normal";
  if (status === "alta-demanda") return "Alta demanda";
  return "Lotado";
};

const unitIcon = (unit: HealthUnit, selected: boolean) =>
  L.divIcon({
    className: "",
    html: `<div class="map-unit-marker ${selected ? "is-selected" : ""}" style="--marker:${getStatusColor(unit.status)}"><span>${unit.type === "UBS" ? "+" : "H"}</span></div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });

const userIcon = L.divIcon({
  className: "",
  html: `<div class="map-user-marker"><span></span></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const setLocationCookie = (location: UserLocation) => {
  const approximate = {
    lat: Number(location.lat.toFixed(4)),
    lng: Number(location.lng.toFixed(4)),
    accuracy: location.accuracy ? Math.round(location.accuracy) : undefined,
    savedAt: Date.now(),
  };
  document.cookie = `${cookieName}=${encodeURIComponent(JSON.stringify(approximate))}; Max-Age=21600; Path=/; SameSite=Lax`;
};

const readLocationCookie = (): UserLocation | null => {
  const found = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${cookieName}=`))
    ?.split("=")[1];

  if (!found) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(found));
    if (typeof parsed.lat === "number" && typeof parsed.lng === "number") {
      return { lat: parsed.lat, lng: parsed.lng, accuracy: parsed.accuracy };
    }
  } catch {
    return null;
  }

  return null;
};

type OsrmRoute = {
  routes?: Array<{
    geometry?: {
      coordinates?: [number, number][];
    };
  }>;
};

const fetchRoadRoute = async (origin: UserLocation, destination: Pick<HealthUnit, "lat" | "lng">, signal: AbortSignal) => {
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "false",
  });
  const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?${params.toString()}`, { signal });
  if (!response.ok) throw new Error("Route request failed");

  const data = (await response.json()) as OsrmRoute;
  const coordinates = data.routes?.[0]?.geometry?.coordinates ?? [];
  if (coordinates.length < 2) throw new Error("Route geometry unavailable");

  return coordinates.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);
};

interface MapViewProps {
  units?: HealthUnit[];
  onSelectUnit?: (unit: HealthUnit) => void;
  onLocationChange?: (location: UserLocation) => void;
  onLocationError?: () => void;
  selectedUnitId?: string;
  showRiskArea?: boolean;
  showRouteToId?: string;
  focusLocation?: UserLocation | null;
}

export function MapView({
  units = healthUnits,
  onSelectUnit,
  onLocationChange,
  onLocationError,
  selectedUnitId,
  showRiskArea = false,
  showRouteToId,
  focusLocation,
}: MapViewProps) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const onSelectUnitRef = useRef(onSelectUnit);
  const onLocationChangeRef = useRef(onLocationChange);
  const onLocationErrorRef = useRef(onLocationError);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationStatus, setLocationStatus] = useState<"idle" | "asking" | "allowed" | "denied">("idle");
  const [showConsent, setShowConsent] = useState(() => !readLocationCookie());
  const [legendOpen, setLegendOpen] = useState(false);

  const routeTarget = useMemo(() => units.find((unit) => unit.id === showRouteToId), [showRouteToId, units]);

  useEffect(() => {
    if (!focusLocation) return;
    setUserLocation(focusLocation);
    setLocationCookie(focusLocation);
    setShowConsent(false);
    setLocationStatus("allowed");
    mapRef.current?.setView([focusLocation.lat, focusLocation.lng], 14, { animate: true });
  }, [focusLocation]);

  useEffect(() => {
    onSelectUnitRef.current = onSelectUnit;
  }, [onSelectUnit]);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    onLocationErrorRef.current = onLocationError;
  }, [onLocationError]);

  const applyLocation = (location: UserLocation, shouldMove = true) => {
    setUserLocation(location);
    setLocationCookie(location);
    onLocationChangeRef.current?.(location);
    if (shouldMove) {
      mapRef.current?.setView([location.lat, location.lng], 14, { animate: true });
    }
  };

  const requestDeviceLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus("denied");
      setShowConsent(false);
      onLocationErrorRef.current?.();
      return;
    }

    setLocationStatus("asking");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        setLocationStatus("allowed");
        setShowConsent(false);
        applyLocation(nextLocation);
      },
      () => {
        setLocationStatus("denied");
        setShowConsent(false);
        onLocationErrorRef.current?.();
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  };

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;

    const map = L.map(mapEl.current, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
    }).setView(fallbackCenter, 5);

    L.control.zoom({ position: "bottomleft" }).addTo(map);
    const tileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      className: "hospmap-map-tiles",
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layersRef.current = layerGroup;
    tileRef.current = tileLayer;

    const resizeMap = () => map.invalidateSize({ animate: false });
    const resizeObserver = new ResizeObserver(resizeMap);
    resizeObserver.observe(mapEl.current);
    requestAnimationFrame(resizeMap);
    window.setTimeout(resizeMap, 250);
    window.setTimeout(resizeMap, 800);
    window.addEventListener("resize", resizeMap);

    const saved = readLocationCookie();
    if (saved) {
      setUserLocation(saved);
      onLocationChangeRef.current?.(saved);
      map.setView([saved.lat, saved.lng], 14);
    } else {
      requestDeviceLocation();
    }

    return () => {
      window.removeEventListener("resize", resizeMap);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
      tileRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layerGroup = layersRef.current;
    if (!layerGroup) return;

    layerGroup.clearLayers();

    units.forEach((unit) => {
      const marker = L.marker([unit.lat, unit.lng], {
        icon: unitIcon(unit, unit.id === selectedUnitId || unit.id === showRouteToId),
        title: unit.name,
      });

      marker.bindPopup(`
        <strong>${unit.name}</strong><br />
        ${unit.type} • ${getStatusLabel(unit.status)}<br />
        Espera: ${unit.waitTime} min<br />
        Ocupação: ${unit.currentOccupancy}/${unit.capacity}
      `);
      const services = [
        unit.specialties.length ? `Faz: ${unit.specialties.join(", ")}` : "Faz: Atendimento em saude",
        unit.vaccines.length ? `Vacinas: ${unit.vaccines.join(", ")}` : "",
        unit.medicines.length ? `Medicamentos: ${unit.medicines.join(", ")}` : "",
      ].filter(Boolean);
      marker.bindPopup(`
        <strong>${unit.name}</strong><br />
        ${unit.type} - ${getStatusLabel(unit.status)}<br />
        ${services.join("<br />")}<br />
        Espera: ${unit.waitTime} min<br />
        Ocupacao: ${unit.currentOccupancy}/${unit.capacity}
      `);
      marker.on("click", () => onSelectUnitRef.current?.(unit));
      marker.addTo(layerGroup);
    });

    if (userLocation) {
      L.marker([userLocation.lat, userLocation.lng], {
        icon: userIcon,
        title: "Sua localização aproximada",
      }).addTo(layerGroup);

      if (userLocation.accuracy) {
        L.circle([userLocation.lat, userLocation.lng], {
          radius: Math.min(userLocation.accuracy, 250),
          color: "#5B4DFF",
          fillColor: "#5B4DFF",
          fillOpacity: 0.08,
          weight: 1,
        }).addTo(layerGroup);
      }
    }

    if (showRiskArea) {
      L.circle([-9.652, -35.724], {
        radius: 1550,
        color: "#ef4444",
        fillColor: "#ef4444",
        fillOpacity: 0.14,
        weight: 2,
      }).addTo(layerGroup);
    }

    if (!userLocation && units.length > 0 && !showRouteToId) {
      const bounds = L.latLngBounds(units.map((unit) => [unit.lat, unit.lng] as L.LatLngExpression));
      mapRef.current?.fitBounds(bounds.pad(0.22), { animate: true, maxZoom: 12 });
    }
  }, [onSelectUnit, selectedUnitId, showRiskArea, showRouteToId, userLocation, units]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    routeRef.current?.remove();
    routeRef.current = null;

    if (!routeTarget || !userLocation) return;

    const controller = new AbortController();

    fetchRoadRoute(userLocation, routeTarget, controller.signal)
      .then((route) => {
        routeRef.current?.remove();
        routeRef.current = L.polyline(route, {
          color: "#5B4DFF",
          weight: 6,
          opacity: 0.9,
        }).addTo(map);

        map.fitBounds(L.latLngBounds(route).pad(0.25), { animate: true });
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.warn("road-route-error", error);
        }
      });

    return () => controller.abort();
  }, [routeTarget, userLocation]);

  return (
    <div className="relative h-full min-h-[calc(100dvh-4rem)] w-full overflow-hidden bg-[#dfe9f5] dark:bg-[#070B14]">
      <div className="absolute inset-0 bg-[linear-gradient(135deg,#dbeafe,#e0f2fe_45%,#bae6fd)] dark:bg-[linear-gradient(135deg,#07111f,#0b1730_50%,#06121e)]" />
      <div ref={mapEl} className="map-real absolute inset-0 z-0 size-full" aria-label="Mapa real com unidades de saude proximas" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/5 via-transparent to-background/20 dark:from-[#070B14]/30 dark:to-[#070B14]/55" />

      <Button
        size="icon"
        aria-label="Usar localização real do dispositivo"
        className="absolute right-3 top-3 z-[500] size-12 rounded-full bg-card/95 text-foreground shadow-xl backdrop-blur hover:bg-card sm:right-4 sm:top-4"
        onClick={requestDeviceLocation}
      >
        <LocateFixed className="size-5 text-[#5B4DFF]" />
      </Button>

      {showConsent && locationStatus !== "denied" && (
        <Card className="absolute inset-x-3 top-24 z-[500] rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-auto md:right-5 md:w-[360px]">
          <div className="flex gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-accent" />
            <div>
              <p className="font-medium">Usar localização real</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Com sua permissão, salvamos uma localização aproximada em cookie por 6 horas para calcular unidades próximas e rotas.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  className="rounded-2xl"
                  onClick={() => {
                    setShowConsent(false);
                    setLocationStatus("denied");
                    onLocationErrorRef.current?.();
                  }}
                >
                  Agora não
                </Button>
                <Button className="rounded-2xl bg-accent hover:bg-accent/90" onClick={requestDeviceLocation}>
                  Permitir
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

<Button
  size="sm"
  variant="secondary"
  className="absolute bottom-3 left-3 z-[500] rounded-full border !bg-violet-200 hover:!bg-violet-300 text-violet-950 shadow-xl backdrop-blur md:hidden"
  onClick={() => setLegendOpen((current) => !current)}
>
  Legenda
</Button>

      <Card className={`absolute bottom-16 left-3 z-[500] max-w-[calc(100%-1.5rem)] rounded-2xl border bg-card/95 p-3 shadow-xl backdrop-blur md:bottom-4 md:left-4 md:block md:max-w-[calc(100%-260px)] ${legendOpen ? "block" : "hidden"}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-sm text-foreground"><span className="size-3 rounded-full bg-[#22c55e]" />Normal</span>
          <span className="flex items-center gap-2 text-sm text-foreground"><span className="size-3 rounded-full bg-[#eab308]" />Alta demanda</span>
          <span className="flex items-center gap-2 text-sm text-foreground"><span className="size-3 rounded-full bg-[#ef4444]" />Lotado</span>
          <span className="flex items-center gap-2 text-sm text-red-600 dark:text-red-300"><AlertTriangle className="size-4" />Risco</span>
          <span className="flex items-center gap-2 text-sm text-[#5B4DFF]"><Navigation2 className="size-4" />Sua posição</span>
          <span className="hidden items-center gap-2 text-sm text-foreground sm:flex"><Cross className="size-4" />UBS</span>
          <span className="hidden items-center gap-2 text-sm text-foreground sm:flex"><Building2 className="size-4" />Hospital/UPA</span>
          <span className="hidden items-center gap-2 text-sm text-foreground sm:flex"><Syringe className="size-4" />Vacinação</span>
        </div>
      </Card>

      {locationStatus === "asking" && (
        <div className="absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-1/2 rounded-full bg-card/95 px-4 py-2 text-sm shadow-xl backdrop-blur">
          Solicitando localização...
        </div>
      )}
    </div>
  );
}
