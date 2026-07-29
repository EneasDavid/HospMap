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
  cnes?: string;
  cnesUnitId?: string;
  name: string;
  officialRegisteredName?: string;
  type: "UBS" | "UPA" | "Hospital" | "Emergência" | "Especializada" | "Farmácia";
  careLevel?: "primario" | "secundario" | "terciario";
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
  sourceUrl?: string;
  verified?: boolean;
  lastUpdated?: string;
  distanceKm?: number;
  accessNote?: string;
  positionSource?: "CNES" | "CNES vinculado" | "Google Places" | "OpenStreetMap" | "Endereço CNES geocodificado";
  openingHours?: Array<{ day: string; start: string; end: string }>;
  alwaysOpen?: boolean;
  officialEstablishmentType?: string;
  careClassificationReason?: string;
  careClassificationBasis?: string;
  supplementalOfficialSources?: Array<{ name: string; url: string }>;
  mapEligible?: boolean;
  coordinateWarning?: string;
  resourceKind?: "facility" | "official-vehicle";
  coLocatedUnits?: HealthUnit[];
  campusSections?: Array<{
    code: string;
    name: string;
    services: string[];
    status: "confirmed" | "not-detailed";
    sourceUrl: string;
  }>;
}

export interface UserLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

const fallbackCenter: L.LatLngExpression = [-14.235, -51.9253];
const INITIAL_RADIUS_METERS = 500;

const focusOnNearbyRadius = (
  map: L.Map,
  location: Pick<UserLocation, "lat" | "lng">,
  animate = true,
) => {
  // LatLng.toBounds calcula a área geográfica sem depender de uma Layer
  // associada ao mapa. L.Circle.getBounds usa internamente `this._map` e
  // quebra durante mount/HMR quando a camada ainda não foi adicionada.
  const bounds = L.latLng(location.lat, location.lng).toBounds(INITIAL_RADIUS_METERS * 2);
  map.fitBounds(bounds, {
    animate,
    padding: [28, 28],
    maxZoom: 18,
  });
};
const cookieName = "hospmap_location";

const getStatusColor = (status: HealthUnit["status"]) => {
  if (status === "normal") return "#22c55e";
  if (status === "alta-demanda") return "#eab308";
  return "#ef4444";
};

const mapDistanceKm = (
  origin: Pick<UserLocation, "lat" | "lng">,
  destination: Pick<HealthUnit, "lat" | "lng">,
) => {
  const radius = 6371;
  const dLat = ((destination.lat - origin.lat) * Math.PI) / 180;
  const dLng = ((destination.lng - origin.lng) * Math.PI) / 180;
  const lat1 = (origin.lat * Math.PI) / 180;
  const lat2 = (destination.lat * Math.PI) / 180;
  const value =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const getStatusLabel = (status: HealthUnit["status"]) => {
  if (status === "normal") return "Normal";
  if (status === "alta-demanda") return "Alta demanda";
  return "Lotado";
};

const unitIcon = (unit: HealthUnit, selected: boolean, groupSize = 1) =>
  L.divIcon({
    className: "",
    html: `<div class="map-unit-marker care-${unit.careLevel || "secundario"} ${selected ? "is-selected" : ""}"><span>${unit.type === "UBS" ? "✚" : unit.type === "UPA" ? "U" : unit.type === "Hospital" ? "H" : "E"}</span>${groupSize > 1 ? `<b class="map-unit-count">${groupSize}</b>` : ""}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });

const unitDisplayPriority = (unit: HealthUnit) => {
  if (unit.type === "Hospital" || unit.careLevel === "terciario") return 50;
  if (unit.type === "UPA" || unit.type === "Emergência") return 40;
  if (/\bPAM\b|POLICLINICA/i.test(unit.name)) return 35;
  if (unit.type === "UBS" || unit.careLevel === "primario") return 30;
  return 20;
};

const normalizedUnitAddress = (unit: HealthUnit) =>
  unit.address.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

const groupNearbyUnits = (units: HealthUnit[], thresholdMeters = 35) => {
  const groups: HealthUnit[][] = [];
  for (const unit of [...units].sort((left, right) => unitDisplayPriority(right) - unitDisplayPriority(left))) {
    const group = groups.find((items) =>
      normalizedUnitAddress(items[0]) === normalizedUnitAddress(unit) ||
      mapDistanceKm(items[0], unit) * 1000 <= thresholdMeters,
    );
    if (group) group.push(unit);
    else groups.push([unit]);
  }
  return groups.map((items) => ({
    representative: [...items].sort((left, right) =>
      unitDisplayPriority(right) - unitDisplayPriority(left) ||
      left.name.localeCompare(right.name, "pt-BR"),
    )[0],
    items,
  }));
};

const escapeMapHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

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
  loading?: boolean;
  onSelectUnit?: (unit: HealthUnit) => void;
  onLocationChange?: (location: UserLocation) => void;
  onLocationError?: () => void;
  selectedUnitId?: string;
  showRiskArea?: boolean;
  showRouteToId?: string;
  focusLocation?: UserLocation | null;
  hiddenUnitIds?: string[];
}

export function MapView({
  units = [],
  loading = false,
  onSelectUnit,
  onLocationChange,
  onLocationError,
  selectedUnitId,
  showRiskArea = false,
  showRouteToId,
  focusLocation,
  hiddenUnitIds = [],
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

  const mappableUnits = useMemo(
    () => units.filter((unit) => unit.mapEligible !== false && !hiddenUnitIds.includes(unit.id)),
    [units, hiddenUnitIds],
  );
  const routeTarget = useMemo(
    () => mappableUnits.find((unit) => unit.id === showRouteToId),
    [showRouteToId, mappableUnits],
  );
  const nearestUnit = useMemo(() => {
    if (!userLocation || mappableUnits.length === 0) return null;
    return [...mappableUnits].sort(
      (left, right) => mapDistanceKm(userLocation, left) - mapDistanceKm(userLocation, right),
    )[0];
  }, [mappableUnits, userLocation]);
  const unitsWithinInitialRadius = useMemo(
    () => userLocation ? mappableUnits.filter((unit) => mapDistanceKm(userLocation, unit) <= INITIAL_RADIUS_METERS / 1000) : [],
    [mappableUnits, userLocation],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !userLocation ||
      !nearestUnit ||
      unitsWithinInitialRadius.length > 0 ||
      selectedUnitId ||
      showRouteToId
    ) return;
    map.fitBounds(
      L.latLngBounds([
        [userLocation.lat, userLocation.lng],
        [nearestUnit.lat, nearestUnit.lng],
      ]).pad(0.35),
      { animate: true, maxZoom: 16, padding: [36, 36] },
    );
  }, [nearestUnit, selectedUnitId, showRouteToId, unitsWithinInitialRadius.length, userLocation]);

  useEffect(() => {
    if (!focusLocation) return;
    setUserLocation(focusLocation);
    setLocationCookie(focusLocation);
    setShowConsent(false);
    setLocationStatus("allowed");
    if (mapRef.current) focusOnNearbyRadius(mapRef.current, focusLocation);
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
      if (mapRef.current) focusOnNearbyRadius(mapRef.current, location);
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

    const saved = readLocationCookie();
    const map = L.map(mapEl.current, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
    }).setView(saved ? [saved.lat, saved.lng] : fallbackCenter, saved ? 16 : 5);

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

    if (saved) {
      setUserLocation(saved);
      onLocationChangeRef.current?.(saved);
      focusOnNearbyRadius(map, saved, false);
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

    groupNearbyUnits(mappableUnits).forEach(({ representative: unit, items }) => {
      const selectedInGroup = items.some((item) => item.id === selectedUnitId || item.id === showRouteToId);
      const marker = L.marker([unit.lat, unit.lng], {
        icon: unitIcon(unit, selectedInGroup, items.length),
        title: items.length > 1 ? `${unit.name} e mais ${items.length - 1} unidades` : unit.name,
        zIndexOffset: unitDisplayPriority(unit) * 100,
      });

      const services = [
        unit.specialties.length ? `Faz: ${unit.specialties.join(", ")}` : "Faz: Atendimento em saude",
        unit.vaccines.length ? `Vacinas: ${unit.vaccines.join(", ")}` : "",
        unit.medicines.length ? `Medicamentos: ${unit.medicines.join(", ")}` : "",
      ].filter(Boolean);
      marker.bindPopup(`
        <strong>${escapeMapHtml(unit.name)}</strong><br />
        ${escapeMapHtml(unit.type)} · Atenção ${escapeMapHtml(unit.careLevel || "secundária")}<br />
        ${services.map(escapeMapHtml).join("<br />")}<br />
        ${unit.cnes ? `CNES ${unit.cnes}<br />` : ""}
        ${unit.distanceKm != null ? `${unit.distanceKm.toFixed(1)} km da localização` : ""}
        ${items.length > 1 ? `<br /><strong>${items.length} unidades neste endereço.</strong><br />Clique para consultar a ficha completa.` : ""}
      `);
      marker.on("click", () => onSelectUnitRef.current?.({
        ...unit,
        coLocatedUnits: items.map((item) => ({ ...item, coLocatedUnits: undefined })),
      }));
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
          color: "#2563eb",
          fillColor: "#2563eb",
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

    if (!userLocation && mappableUnits.length > 0 && !showRouteToId) {
      const bounds = L.latLngBounds(mappableUnits.map((unit) => [unit.lat, unit.lng] as L.LatLngExpression));
      mapRef.current?.fitBounds(bounds.pad(0.22), { animate: true, maxZoom: 12 });
    }
  }, [mappableUnits, onSelectUnit, selectedUnitId, showRiskArea, showRouteToId, userLocation]);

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
          color: "#2563eb",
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
    <div className="relative h-full min-h-[calc(100dvh-4rem)] w-full overflow-hidden bg-[#dfe9f5] dark:bg-[#061411]">
      <div className="absolute inset-0 bg-[linear-gradient(135deg,#dbeafe,#e0f2fe_45%,#bae6fd)] dark:bg-[linear-gradient(135deg,#061411,#0b211b_50%,#071813)]" />
      <div ref={mapEl} className="map-real absolute inset-0 z-0 size-full" aria-label="Mapa real com unidades de saude proximas" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/5 via-transparent to-background/20 dark:from-[#061411]/30 dark:to-[#061411]/55" />

      {!selectedUnitId && !showRouteToId && (
        <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2 sm:right-4 sm:top-4">
          <Button
            size="icon"
            aria-label="Usar localização real do dispositivo"
            className="size-12 rounded-full bg-card/95 text-foreground shadow-xl backdrop-blur hover:bg-card"
            onClick={requestDeviceLocation}
          >
            <LocateFixed className="size-5 text-information" />
          </Button>
          {mappableUnits.length > 1 && (
            <Button
              size="icon"
              variant="secondary"
              aria-label="Ver toda a rede de atendimento"
              title="Ver toda a rede"
              className="size-12 rounded-full bg-card/95 text-foreground shadow-xl backdrop-blur hover:bg-card"
              onClick={() => {
                const map = mapRef.current;
                if (!map) return;
                map.fitBounds(
                  L.latLngBounds(mappableUnits.map((unit) => [unit.lat, unit.lng] as L.LatLngExpression)).pad(0.08),
                  { animate: true, padding: [32, 32], maxZoom: 15 },
                );
              }}
            >
              <Building2 className="size-5 text-teal-700" />
            </Button>
          )}
        </div>
      )}

      {showConsent && locationStatus !== "denied" && !selectedUnitId && !showRouteToId && (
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

      {locationStatus === "asking" && (
        <div className="absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-1/2 rounded-full bg-card/95 px-4 py-2 text-sm shadow-xl backdrop-blur">
          Solicitando localização...
        </div>
      )}

      {!loading && mappableUnits.length === 0 && locationStatus !== "asking" && (
        <Card className="absolute left-1/2 top-1/2 z-[550] w-[min(90vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border bg-card/98 p-5 text-center shadow-2xl backdrop-blur">
          <p className="font-semibold">Nenhuma unidade carregada</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Tente atualizar sua localização ou pesquisar novamente pelo endereço, cidade e UF.
          </p>
        </Card>
      )}

      {loading && mappableUnits.length === 0 && (
        <Card className="absolute left-1/2 top-1/2 z-[550] flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full border bg-card/98 px-5 py-3 text-sm shadow-xl backdrop-blur">
          <span className="size-4 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          Buscando unidades oficiais…
        </Card>
      )}

      {userLocation && mappableUnits.length > 0 && unitsWithinInitialRadius.length === 0 && nearestUnit && !selectedUnitId && !showRouteToId && (
        <Card className="absolute inset-x-3 bottom-24 z-[550] mx-auto max-w-sm rounded-2xl border bg-card/98 p-3 shadow-xl backdrop-blur md:bottom-auto md:left-auto md:right-4 md:top-20 md:mx-0">
          <p className="text-sm font-semibold">Nenhuma unidade em até 500 m</p>
          <p className="mt-1 text-xs text-muted-foreground">
            A mais próxima é {nearestUnit.name}, a {mapDistanceKm(userLocation, nearestUnit).toFixed(1)} km.
          </p>
          <Button
            variant="outline"
            className="mt-2 h-9 w-full rounded-xl text-xs"
            onClick={() => {
              mapRef.current?.setView([nearestUnit.lat, nearestUnit.lng], 16, { animate: true });
              onSelectUnitRef.current?.(nearestUnit);
            }}
          >
            Ver unidade mais próxima
          </Button>
        </Card>
      )}
    </div>
  );
}
