import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Car,
  Camera,
  CheckCircle2,
  FileAudio,
  History,
  Languages,
  ImagePlus,
  MessageCircle,
  Mic,
  Navigation,
  MapPin,
  Search,
  Database,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Info,
  Phone,
  Send,
  ShieldAlert,
  Signal,
  Sparkles,
  Square,
  Syringe,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { ThemeProvider } from "./components/ThemeProvider";
import { FloatingActionButton } from "./components/FloatingActionButton";
import { Header } from "./components/Header.tsx";
import { HealthUnit, MapView, UserLocation } from "./components/MapView.tsx";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Progress } from "./components/ui/progress";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";
import { ApplicationLanguageBridge, translateAppText } from "./i18n";

type Panel = "chat" | "analysis" | "recommendation" | "alerts" | "offline" | "route" | null;
type TriageMode = "auto" | "text" | "audio" | "photo" | "quick" | "translate";
type ChatLanguage = "PT" | "EN" | "ES";

const normalizeSearchText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

interface TriageAttachment {
  kind: "image" | "audio";
  name: string;
  mimeType: string;
  dataUrl: string;
}

interface TriagePayload {
  text: string;
  mode: TriageMode;
  attachments: TriageAttachment[];
  language?: ChatLanguage;
  attachmentMessageId?: string;
}

interface TriageResult {
  summary: string;
  possibleProblem: string;
  riskLevel: "baixo" | "moderado" | "alto" | "emergencia";
  woundSeverity?: "nenhuma" | "leve" | "moderada" | "profunda" | "grave";
  careLevel?: "primario" | "secundario" | "terciario";
  redFlags: string[];
  recommendedAction: string;
  recommendedUnitId: string;
  recommendedUnit?: HealthUnit;
  shouldCallSamu: boolean;
  ambulancePhone?: string;
  unitPhone?: string;
  routeInstruction?: string;
  confidence: number;
  transcription?: string;
}

interface GptHealth {
  status: "checking" | "online" | "offline" | "missing-key" | "invalid-key";
  message: string;
}

const genericFallbackTriage: TriageResult = {
  summary: "Com base no relato e nos anexos enviados, ha uma queixa que precisa de avaliacao presencial.",
  possibleProblem: "Voce pode estar com um quadro que precisa de avaliacao clinica. Esta e uma hipotese de triagem, nao um diagnostico definitivo.",
  riskLevel: "moderado",
  woundSeverity: "nenhuma",
  careLevel: "secundario",
  redFlags: ["Dor intensa", "Falta de ar", "Desmaio", "Piora rapida"],
  recommendedAction: "E recomendado que va para a unidade indicada para avaliar e tratar o quadro. Em falta de ar, desmaio, confusao, dor forte no peito, sangramento intenso ou piora rapida, acione o SAMU 192.",
  recommendedUnitId: "cnes-hge",
  shouldCallSamu: false,
  ambulancePhone: "192",
  unitPhone: undefined,
  routeInstruction: "Compare as rotas das unidades proximas e escolha a opcao indicada pela triagem.",
  confidence: 0.55,
};

type UiCopy = {
  assistant: string;
  placeholder: string;
  recording: string;
  recordAudio: string;
  attachAudio: string;
  audioReady: string;
  cameraFallback: string;
  audioSent: string;
  imageSent: string;
  analyzingToast: string;
  loadingTitle: string;
  doneTitle: string;
  loadingSummary: string;
  stepNormalized: string;
  stepRisk: string;
  stepSelecting: string;
  stepHypothesis: string;
  waitingAi: string;
  seeRecommendation: string;
  risk: string;
  aiReport: string;
  possibleCase: string;
  woundSeverity: string;
  careLevel: string;
  indicatedUnit: string;
  wait: string;
  route: string;
  capacity: string;
  samuWarning: string;
  monitorWarning: string;
  ambulance: string;
  unit: string;
  ownTransport: string;
  call: string;
  seeRoute: string;
  phoneMissing: string;
  localModeLabel: string;
  defaultRoute: (unit: HealthUnit) => string;
};

const uiText: Record<ChatLanguage, UiCopy> = {
  PT: {
    assistant: "Assistente Virtual",
    placeholder: "Pergunte alguma coisa",
    recording: "Gravando",
    recordAudio: "Gravar",
    attachAudio: "Áudio",
    audioReady: "Audio pronto para envio",
    cameraFallback: "Se a camera nao abrir, use a galeria.",
    audioSent: "Audio gravado",
    imageSent: "Imagem enviada",
    analyzingToast: "Analisando...",
    loadingTitle: "Análise inteligente em andamento",
    doneTitle: "Análise inteligente concluída",
    loadingSummary: "Cruzando sintomas, imagem, áudio, área de risco, lotação das unidades e capacidade operacional.",
    stepNormalized: "Texto, áudio e imagem normalizados pela API",
    stepRisk: "Risco epidemiológico regional verificado",
    stepSelecting: "Selecionando unidade responsável",
    stepHypothesis: "Hipótese de triagem",
    waitingAi: "Aguardando IA...",
    seeRecommendation: "Ver recomendação",
    risk: "Risco",
    localModeLabel: "Modo local (sem IA)",
    aiReport: "Relatorio da IA",
    possibleCase: "Possivel quadro",
    woundSeverity: "Grau da ferida",
    careLevel: "Nível de atendimento",
    indicatedUnit: "Unidade indicada",
    wait: "Espera",
    route: "Rota",
    capacity: "Cap.",
    samuWarning: "Em caso de desmaio, confusão mental, manchas roxas, falta de ar ou piora rápida, ligue para o SAMU 192.",
    monitorWarning: "Procure a unidade indicada e acompanhe sinais de piora.",
    ambulance: "Solicitar ambulância",
    unit: "Unidade",
    ownTransport: "Ir por conta própria",
    call: "Ligar",
    seeRoute: "Ver rota",
    phoneMissing: "Telefone não informado",
    defaultRoute: (unit: HealthUnit) => `Para ir por conta própria, siga a rota até ${unit.name}. Tempo estimado: ${unit.routeTime}.`,
  },
  EN: {
    assistant: "Virtual Assistant",
    placeholder: "Ask something",
    recording: "Recording",
    recordAudio: "Record",
    attachAudio: "Audio",
    audioReady: "Audio ready to send",
    cameraFallback: "If the camera does not open, use the gallery.",
    audioSent: "Recorded audio",
    imageSent: "Image sent",
    analyzingToast: "Analyzing...",
    loadingTitle: "Smart analysis in progress",
    doneTitle: "Smart analysis completed",
    loadingSummary: "Checking symptoms, image, audio, risk area, unit occupancy, and operational capacity.",
    stepNormalized: "Text, audio, and image normalized by the API",
    stepRisk: "Regional epidemiological risk checked",
    stepSelecting: "Selecting responsible unit",
    stepHypothesis: "Triage hypothesis",
    waitingAi: "Waiting for AI...",
    seeRecommendation: "See recommendation",
    risk: "Risk",
    localModeLabel: "Local mode (no AI)",
    aiReport: "AI report",
    possibleCase: "Possible condition",
    woundSeverity: "Wound severity",
    careLevel: "Care level",
    indicatedUnit: "Recommended unit",
    wait: "Wait",
    route: "Route",
    capacity: "Cap.",
    samuWarning: "In case of fainting, confusion, purple spots, shortness of breath, or rapid worsening, call SAMU 192.",
    monitorWarning: "Go to the recommended unit and watch for worsening signs.",
    ambulance: "Request ambulance",
    unit: "Unit",
    ownTransport: "Go on your own",
    call: "Call",
    seeRoute: "See route",
    phoneMissing: "Phone not available",
    defaultRoute: (unit: HealthUnit) => `If going on your own, follow the route to ${unit.name}. Estimated time: ${unit.routeTime}.`,
  },
  ES: {
    assistant: "Asistente Virtual",
    placeholder: "Pregunta algo",
    recording: "Grabando",
    recordAudio: "Grabar",
    attachAudio: "Audio",
    audioReady: "Audio listo para enviar",
    cameraFallback: "Si la cámara no abre, usa la galería.",
    audioSent: "Audio grabado",
    imageSent: "Imagen enviada",
    analyzingToast: "Analizando...",
    loadingTitle: "Análisis inteligente en curso",
    doneTitle: "Análisis inteligente concluido",
    loadingSummary: "Cruzando síntomas, imagen, audio, área de riesgo, ocupación de unidades y capacidad operativa.",
    stepNormalized: "Texto, audio e imagen normalizados por la API",
    stepRisk: "Riesgo epidemiológico regional verificado",
    stepSelecting: "Seleccionando unidad responsable",
    stepHypothesis: "Hipótesis de triaje",
    waitingAi: "Esperando IA...",
    seeRecommendation: "Ver recomendación",
    risk: "Riesgo",
    localModeLabel: "Modo local (sin IA)",
    aiReport: "Informe de IA",
    possibleCase: "Posible cuadro",
    woundSeverity: "Grado de la herida",
    careLevel: "Nivel de atención",
    indicatedUnit: "Unidad indicada",
    wait: "Espera",
    route: "Ruta",
    capacity: "Cap.",
    samuWarning: "En caso de desmayo, confusión, manchas moradas, falta de aire o empeoramiento rápido, llama al SAMU 192.",
    monitorWarning: "Busca la unidad indicada y observa señales de empeoramiento.",
    ambulance: "Solicitar ambulancia",
    unit: "Unidad",
    ownTransport: "Ir por cuenta propia",
    call: "Llamar",
    seeRoute: "Ver ruta",
    phoneMissing: "Teléfono no informado",
    defaultRoute: (unit: HealthUnit) => `Para ir por cuenta propia, sigue la ruta hasta ${unit.name}. Tiempo estimado: ${unit.routeTime}.`,
  },
};

const woundSeverityLabel = (value: TriageResult["woundSeverity"], language: ChatLanguage) => {
  const labels: Record<ChatLanguage, Record<NonNullable<TriageResult["woundSeverity"]>, string>> = {
    PT: { nenhuma: "sem ferida", leve: "leve", moderada: "moderada", profunda: "profunda", grave: "grave" },
    EN: { nenhuma: "none", leve: "mild", moderada: "moderate", profunda: "deep", grave: "severe" },
    ES: { nenhuma: "sin herida", leve: "leve", moderada: "moderada", profunda: "profunda", grave: "grave" },
  };
  return labels[language][value || "nenhuma"];
};

const careLevelLabel = (value: TriageResult["careLevel"], language: ChatLanguage) => {
  const labels: Record<ChatLanguage, Record<NonNullable<TriageResult["careLevel"]>, string>> = {
    PT: { primario: "primário / postinho", secundario: "secundário / UPA", terciario: "terciário / hospital especializado" },
    EN: { primario: "primary / clinic", secundario: "secondary / urgent care", terciario: "tertiary / specialized hospital" },
    ES: { primario: "primario / centro de salud", secundario: "secundario / urgencias", terciario: "terciario / hospital especializado" },
  };
  return labels[language][value || "secundario"];
};

const fileToAttachment = (file: File, kind: TriageAttachment["kind"]) =>
  new Promise<TriageAttachment>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        kind,
        name: file.name,
        mimeType: file.type || (kind === "audio" ? "audio/webm" : "image/jpeg"),
        dataUrl: String(reader.result),
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const fetchHealthUnits = async (location?: UserLocation | null) => {
  if (!location) throw new Error("Localização necessária");

  const params = new URLSearchParams({
    city: "all",
    uf: "BR",
    nearby: "true",
  });

  params.set("lat", String(location.lat));
  params.set("lng", String(location.lng));

  const response = await fetch(`/api/health-units?${params.toString()}`);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.code === "OUTSIDE_BRAZIL" ? "OUTSIDE_BRAZIL" : "Falha ao buscar unidades");
  }
  return response.json();
};

type CareFilter = "todos" | "primario" | "secundario" | "terciario";

const careOptions: Array<{ value: CareFilter; label: string; short: string; description: string }> = [
  { value: "todos", label: "Todos os níveis", short: "Todos", description: "Veja toda a rede SUS encontrada para esta localidade." },
  { value: "primario", label: "Atenção primária", short: "Primária", description: "Primeiro cuidado: consultas básicas, curativos, pressão, pré-natal, vacinação e acompanhamento." },
  { value: "secundario", label: "Atenção secundária", short: "Secundária", description: "Especialistas, exames, policlínicas, CAPS e pronto atendimento. Pode exigir encaminhamento." },
  { value: "terciario", label: "Atenção terciária", short: "Terciária", description: "Hospitais e alta complexidade: cirurgias, internação, UTI e atendimento de casos graves." },
];

function DiscoveryPanel({
  units,
  officialVehicles,
  filter,
  locationName,
  loading,
  query,
  onQueryChange,
  onSubmit,
  onFilter,
  onSelectUnit,
}: {
  units: HealthUnit[];
  officialVehicles: HealthUnit[];
  filter: CareFilter;
  locationName: string;
  loading: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onFilter: (value: CareFilter) => void;
  onSelectUnit: (unit: HealthUnit) => void;
}) {
  const [minimized, setMinimized] = useState(false);
  const [infoCare, setInfoCare] = useState<Exclude<CareFilter, "todos"> | null>(null);
  const [showUrgencies, setShowUrgencies] = useState(false);
  const [showVehicles, setShowVehicles] = useState(false);
  const [nearestPage, setNearestPage] = useState(1);
  const compactOptions = careOptions.filter((option) => option.value !== "todos");
  const urgencyUnits = units.filter((unit) => unit.type === "Hospital" || unit.type === "UPA");
  const nearestUnitsAll = [...units]
    .filter((unit) => unit.mapEligible !== false && unit.distanceKm != null)
    .sort((left, right) => (left.distanceKm ?? Number.POSITIVE_INFINITY) - (right.distanceKm ?? Number.POSITIVE_INFINITY));
  const nearestPageSize = 8;
  const { pageItems: nearestUnits, pageCount: nearestPageCount, currentPage: nearestCurrentPage } = paginate(
    nearestUnitsAll,
    nearestPage,
    nearestPageSize,
  );

  useEffect(() => {
    setNearestPage(1);
  }, [units]);

  if (minimized) {
    return (
      <>
        {infoCare && (
          <div className="absolute bottom-20 left-1/2 z-[650] w-[min(90vw,360px)] -translate-x-1/2 rounded-2xl border bg-card/98 p-3 text-sm shadow-2xl backdrop-blur">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0 text-teal-700" />
              <div>
                <p className="font-semibold">{careOptions.find((option) => option.value === infoCare)?.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{careOptions.find((option) => option.value === infoCare)?.description}</p>
              </div>
            </div>
          </div>
        )}
        <div className="animate-in slide-in-from-bottom-4 absolute inset-x-3 bottom-3 z-[600] mx-auto flex max-w-xl items-center gap-1 rounded-2xl border bg-card/95 p-1.5 shadow-xl duration-300 backdrop-blur">
          <Button size="icon" variant="ghost" className="size-9 shrink-0 rounded-xl" onClick={() => { setMinimized(false); setInfoCare(null); }} aria-label="Expandir menu de atendimento">
            <ChevronRight className="size-4" />
          </Button>
          {compactOptions.map((option) => {
            const colors = option.value === "primario" ? "bg-brand" : option.value === "secundario" ? "bg-information" : "bg-tertiary";
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  const nextFilter = filter === option.value ? "todos" : option.value;
                  onFilter(nextFilter);
                  setInfoCare(nextFilter === "todos" ? null : option.value as Exclude<CareFilter, "todos">);
                }}
                className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs transition ${
                  filter === option.value ? "bg-muted font-semibold ring-1 ring-inset ring-teal-500/40" : "hover:bg-muted"
                }`}
                aria-pressed={filter === option.value}
              >
                <span className={`size-2.5 shrink-0 rounded-full ${colors}`} />
                <span className="truncate">{option.short}</span>
              </button>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <aside className="animate-in slide-in-from-left-4 absolute inset-x-2 top-2 z-[600] max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain rounded-[1.6rem] border border-white/70 bg-white/95 p-3 shadow-[0_22px_60px_rgba(15,23,42,.16)] duration-300 backdrop-blur-xl dark:border-teal-300/10 dark:bg-[#0b1f1a]/95 sm:inset-x-3 sm:top-3 md:bottom-4 md:left-4 md:right-auto md:top-4 md:w-[320px] md:p-4">
      <div className="hidden md:block">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">Rede SUS perto de você</p>
          <Button size="icon" variant="ghost" className="size-8 rounded-xl" onClick={() => setMinimized(true)} aria-label="Minimizar menu lateral">
            <ChevronLeft className="size-4" />
          </Button>
        </div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight">Onde buscar atendimento?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Unidades ativas verificadas no cadastro oficial do Ministério da Saúde.</p>
      </div>

      <form className="mt-0 flex gap-2 md:mt-4" onSubmit={onSubmit}>
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Cidade, endereço ou unidade"
            aria-label="Buscar outra localidade"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10 dark:border-white/10 dark:bg-white/5"
          />
        </label>
        <Button type="submit" size="icon" disabled={loading || !query.trim()} className="size-11 shrink-0 rounded-xl bg-teal-700 hover:bg-teal-800">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
        </Button>
      </form>
      <Button variant="ghost" size="sm" className="mt-2 w-full rounded-xl md:hidden" onClick={() => setMinimized(true)}>
        <ChevronLeft className="mr-1 size-4" />
        Minimizar menu
      </Button>

      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-1">
        {careOptions.map((option) => {
          const count = option.value === "todos" ? units.length : units.filter((unit) => unit.careLevel === option.value).length;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onFilter(filter === option.value && option.value !== "todos" ? "todos" : option.value)}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition md:w-full md:px-3 md:text-sm ${
                option.value === "todos" ? "col-span-2 md:col-span-1" : ""
              } ${
                filter === option.value
                  ? "border-teal-700 bg-teal-700 text-white shadow-md shadow-teal-900/15"
                  : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              }`}
            >
              <span className="truncate">{option.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${filter === option.value ? "bg-white/20" : "bg-slate-100 dark:bg-white/10"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 rounded-xl bg-teal-50 px-3 py-2.5 text-xs leading-relaxed text-teal-950 dark:bg-teal-950/40 dark:text-teal-100">
        {careOptions.find((option) => option.value === filter)?.description}
      </div>
      {nearestUnitsAll.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-xl border border-teal-200 bg-background/90 dark:border-teal-900">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-left text-sm">
            <span>
              <span className="block font-medium">Unidades mais próximas</span>
              <span className="block text-[11px] text-muted-foreground">Toque no nome para localizar no mapa</span>
            </span>
            <MapPin className="size-4 shrink-0 text-teal-700" />
          </div>
          <div className="max-h-52 space-y-1 overflow-y-auto border-t p-1.5">
              {nearestUnits.map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition hover:bg-muted focus-visible:bg-muted"
                  onClick={() => onSelectUnit(unit)}
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold text-white ${
                    unit.careLevel === "primario" ? "bg-brand" : unit.careLevel === "terciario" ? "bg-tertiary" : "bg-information"
                  }`}>
                    {unit.careLevel === "primario" ? "+" : unit.type === "Hospital" ? "H" : unit.type === "UPA" ? "U" : "E"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{unit.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {unit.type} · {(unit.distanceKm ?? 0).toFixed(1)} km · CNES {unit.cnes}
                    </span>
                  </span>
                </button>
              ))}
          </div>
          <PaginationControls
            page={nearestCurrentPage}
            pageCount={nearestPageCount}
            onPrev={() => setNearestPage((value) => Math.max(1, value - 1))}
            onNext={() => setNearestPage((value) => Math.min(nearestPageCount, value + 1))}
            size="sm"
          />
        </div>
      )}
      {urgencyUnits.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-xl border bg-background/80">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-muted"
            onClick={() => setShowUrgencies((current) => !current)}
            aria-expanded={showUrgencies}
          >
            <span>
              <span className="block font-medium">Hospitais e urgências</span>
              <span className="block text-[11px] text-muted-foreground">{urgencyUnits.length} unidades oficiais encontradas</span>
            </span>
            <ChevronRight className={`size-4 shrink-0 transition ${showUrgencies ? "rotate-90" : ""}`} />
          </button>
          {showUrgencies && (
            <div className="max-h-52 space-y-1 overflow-y-auto border-t p-1.5">
              {urgencyUnits.map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition hover:bg-muted"
                  onClick={() => onSelectUnit(unit)}
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold text-white ${unit.type === "UPA" ? "bg-information" : "bg-tertiary"}`}>
                    {unit.type === "UPA" ? "U" : "H"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{unit.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {unit.distanceKm != null ? `${unit.distanceKm.toFixed(1)} km` : unit.routeTime} · CNES {unit.cnes}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {officialVehicles.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-xl border bg-background/80">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-muted"
            onClick={() => setShowVehicles((current) => !current)}
            aria-expanded={showVehicles}
          >
            <span>
              <span className="block font-medium">Veículos oficiais de atendimento</span>
              <span className="block text-[11px] text-muted-foreground">
                {officialVehicles.length} recursos móveis cadastrados no CNES
              </span>
            </span>
            <ChevronRight className={`size-4 shrink-0 transition ${showVehicles ? "rotate-90" : ""}`} />
          </button>
          {showVehicles && (
            <div className="max-h-48 space-y-1 overflow-y-auto border-t p-1.5">
              {officialVehicles.map((vehicle) => (
                <div key={vehicle.id} className="flex items-center gap-2 rounded-lg px-2 py-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-information text-xs font-bold text-white">
                    M
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{vehicle.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      Veículo de resposta móvel · CNES {vehicle.cnes}
                    </span>
                  </span>
                  {vehicle.sourceUrl && (
                    <a
                      href={vehicle.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-[11px] text-teal-700 hover:underline dark:text-teal-300"
                    >
                      CNES
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 hidden border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400 md:block">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-teal-700" />
          <span>{locationName || (loading ? "Identificando sua localidade…" : "Permita a localização ou busque uma cidade")}</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Database className="size-4 shrink-0 text-teal-700" />
          <span>Fonte: CNES / Ministério da Saúde</span>
        </div>
      </div>
    </aside>
  );
}

const searchPlace = async (query: string) => {
  const response = await fetch(`/api/place-search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error("Falha na busca local");
  const data = await response.json();
  return data.places?.[0] as { label: string; lat: number; lng: number; countryCode?: string } | undefined;
};

const distanceKm = (a: UserLocation, b: Pick<HealthUnit, "lat" | "lng">) => {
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

const googleMapsUrl = (unit: HealthUnit, location: UserLocation | null) => {
  const destination = unit.mapEligible === false
    ? encodeURIComponent(`${unit.name}, ${unit.address}`)
    : `${unit.lat},${unit.lng}`;
  const origin = location ? `&origin=${location.lat},${location.lng}` : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${destination}&travelmode=driving`;
};

const paginate = <T,>(items: T[], page: number, pageSize: number) => {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const pageItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  return { pageItems, pageCount, currentPage };
};

const introChatMessage: ChatMessage = {
  id: "intro",
  side: "left",
  text: "Olá. Sou a IA de triagem do HospMap. Descreva seus sintomas, o que te incomoda ou qualquer informação relevante (ex: 'fui picado por um escorpião', 'febre alta'). Vou analisar e indicar a unidade mais apropriada.",
};

const triageQuestions = [
  "Quando os sintomas comecaram e o que piora ou melhora?",
  "Ha falta de ar, dor no peito, desmaio, confusao ou sangramento intenso?",
  "Voce enviou foto, audio ou texto suficiente para a IA avaliar o caso?",
];

interface HealthAlert {
  id: string;
  source: "e-SUS Sinan" | "SISS-Geo" | "e-SUS VS / Notifica";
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
  acknowledgedAt?: string;
}

interface AlertSourceStatus {
  source: HealthAlert["source"];
  status: "connected" | "not-configured" | "unavailable";
  officialUrl: string;
  count: number;
}

const alertHistoryKey = "hospmap-alert-history-v2";
const alertPageSize = 5;

const readAlertHistory = (): HealthAlert[] => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(alertHistoryKey) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const normalizeWeekday = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/-feira/g, "")
    .trim();

const weekdayNames = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

const minutesFromTime = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
};

const getOpeningStatus = (unit: HealthUnit, now: Date) => {
  if (unit.alwaysOpen) return { open: true, label: "Aberto 24 horas", detail: "Aberto agora" };
  if (!unit.openingHours?.length) return null;

  const weekday = weekdayNames[now.getDay()];
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayRanges = unit.openingHours.filter((hour) => {
    const normalized = normalizeWeekday(hour.day);
    return normalized === weekday || normalized.includes("todos os dias");
  });
  const activeRange = todayRanges.find((hour) => {
    const start = minutesFromTime(hour.start);
    const end = minutesFromTime(hour.end);
    if (start == null || end == null) return false;
    return end < start
      ? currentMinutes >= start || currentMinutes < end
      : currentMinutes >= start && currentMinutes < end;
  });

  if (activeRange) {
    return {
      open: true,
      label: "Aberto agora",
      detail: `Fecha às ${activeRange.end}`,
    };
  }
  return { open: false, label: "Fechado agora", detail: "Fechado agora" };
};

function UnitBottomSheet({
  unit,
  onClose,
  onRoute,
}: {
  unit: HealthUnit;
  onClose: () => void;
  onRoute: () => void;
}) {
  const careLabel = unit.careLevel === "primario" ? "Atenção primária" : unit.careLevel === "terciario" ? "Atenção terciária" : "Atenção secundária";
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [insights, setInsights] = useState<any>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [openCampusSection, setOpenCampusSection] = useState<string | null>(null);
  const campusListRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const panel = document.getElementById("unit-details-panel");
    if (panel) panel.scrollTop = 0;
    setOpenCampusSection(null);
  }, [unit.id]);
  useEffect(() => {
    if (!openCampusSection) return;
    const target = campusListRef.current?.querySelector<HTMLElement>(
      `[data-campus-code="${CSS.escape(openCampusSection)}"]`,
    );
    target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [openCampusSection]);
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const openingStatus = getOpeningStatus(unit, currentTime);
  const loadInsights = async () => {
    if (!unit.cnes || insightsLoading) return;
    setInsightsLoading(true);
    try {
      const result = await fetch(`/api/cnes-insights?cnes=${encodeURIComponent(unit.cnes)}`);
      const data = await result.json();
      if (!result.ok) throw new Error(data.error);
      setInsights(data);
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Não foi possível analisar a ficha completa";
      toast.error(message, {
        description: "Confira se o provedor de IA está configurado e tente novamente.",
      });
    } finally {
      setInsightsLoading(false);
    }
  };
  return (
    <Card
      id="unit-details-panel"
      style={{ scrollbarGutter: "stable" }}
      className="fixed inset-x-2 bottom-16 top-auto z-[800] max-h-[min(76dvh,680px)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border bg-card/98 p-3 shadow-2xl backdrop-blur sm:inset-x-3 sm:bottom-20 sm:mx-auto sm:max-w-[420px] md:bottom-4 md:left-auto md:right-4 md:mx-0 md:max-h-[calc(100dvh-5rem)] md:w-[min(380px,calc(100vw-2rem))] md:max-w-none md:rounded-3xl md:p-4"
    >
      <div className="sticky top-0 z-10 -mx-3 -mt-3 flex items-start justify-between gap-3 bg-card/98 px-3 pb-2 pt-3 backdrop-blur md:-mx-4 md:-mt-4 md:px-4 md:pt-4">
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge className="bg-teal-700 text-white hover:bg-teal-700">{careLabel}</Badge>
            {unit.verified && <Badge variant="secondary">CNES verificado</Badge>}
            {openingStatus && (
              <Badge
                className={
                  openingStatus.open
                    ? "bg-emerald-600 text-white hover:bg-emerald-600"
                    : "motion-safe:animate-pulse bg-red-600 text-white shadow-md shadow-red-600/30 hover:bg-red-600"
                }
              >
                {openingStatus.label}
              </Badge>
            )}
          </div>
          <h2 className="text-lg leading-tight">{unit.name}</h2>
          {unit.officialRegisteredName && unit.officialRegisteredName !== unit.name && (
            <p className="mt-1 text-xs text-muted-foreground">
              Cadastro CNES: {unit.officialRegisteredName}
            </p>
          )}
          <p className="text-sm text-muted-foreground">{unit.address}</p>
          {unit.phone && (
            <a href={`tel:${unit.phone.replace(/\D/g, "")}`} className="mt-2 inline-flex items-center gap-1.5 text-sm text-teal-700 hover:underline dark:text-teal-300">
              <Phone className="size-4" />
              {unit.phone}
            </a>
          )}
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}>
          <X className="size-5" />
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Metric label="Tipo" value={unit.type} />
        <Metric label="Distância" value={unit.distanceKm != null ? `${unit.distanceKm.toFixed(1)} km` : unit.routeTime} />
        <Metric label="CNES" value={unit.cnes || "—"} />
      </div>
      <p className="mt-2 text-center text-[11px] text-muted-foreground">
        Posição: {
          unit.mapEligible === false
            ? "coordenada do CNES rejeitada pela validação territorial"
            : unit.positionSource === "Google Places"
            ? "Google Places, unidade validada em fonte oficial"
            : unit.positionSource === "Endereço CNES geocodificado"
              ? "endereço oficial do CNES geocodificado no mapa"
              : unit.positionSource === "OpenStreetMap"
                ? "posição cartográfica reconciliada com o endereço e o complexo CNES"
              : unit.positionSource === "CNES vinculado"
                ? "coordenada de outro cadastro CNES vinculado ao mesmo complexo"
              : "coordenada cadastrada no CNES"
        }
      </p>
      {(unit.coLocatedUnits?.length || 0) > 1 && (
        <details className="group mt-4 rounded-2xl border bg-muted/25">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 [&::-webkit-details-marker]:hidden">
            <div>
              <p className="text-sm font-semibold">Unidades neste endereço</p>
              <p className="text-xs text-muted-foreground">{unit.coLocatedUnits?.length} cadastros oficiais no mesmo complexo.</p>
            </div>
            <span className="flex items-center gap-2">
              <Badge variant="secondary">{unit.coLocatedUnits?.length}</Badge>
              <ChevronRight className="size-4 transition group-open:rotate-90" />
            </span>
          </summary>
          <div className="space-y-2 border-t p-2">
            {unit.coLocatedUnits?.map((relatedUnit) => {
              const relatedStatus = getOpeningStatus(relatedUnit, currentTime);
              return (
                <div key={relatedUnit.id} className="rounded-xl border bg-background p-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-tight">{relatedUnit.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{relatedUnit.type} · CNES {relatedUnit.cnes || "não informado"}</p>
                    </div>
                    {relatedStatus && (
                      <Badge className={relatedStatus.open ? "shrink-0 bg-emerald-600 text-white" : "shrink-0 bg-red-600 text-white"}>
                        {relatedStatus.open ? "Aberto" : "Fechado"}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <span className="text-muted-foreground">Distância</span>
                    <span className="text-right font-medium">{relatedUnit.distanceKm != null ? `${relatedUnit.distanceKm.toFixed(1)} km` : "posição pendente"}</span>
                    <span className="text-muted-foreground">Horário</span>
                    <span className="text-right font-medium">
                      {relatedUnit.alwaysOpen
                        ? "24 horas"
                        : relatedUnit.openingHours?.length
                          ? `${relatedUnit.openingHours[0].start}–${relatedUnit.openingHours[0].end}`
                          : "não informado"}
                    </span>
                  </div>
                  {relatedUnit.sourceUrl && (
                    <a href={relatedUnit.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-xs text-teal-700 hover:underline dark:text-teal-300">
                      Abrir ficha oficial
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      )}
      {(unit.campusSections?.length || 0) > 0 && (
        <section className="mt-3 min-w-0 overflow-hidden rounded-2xl border bg-muted/25">
          <div className="flex min-w-0 items-start justify-between gap-2 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Blocos internos do complexo</p>
              <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                {unit.campusSections?.length} blocos listados. Funções exibidas somente quando descritas por fonte oficial.
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-2">
              <Badge variant="secondary">{unit.campusSections?.length}</Badge>
            </span>
          </div>
          <div
            ref={campusListRef}
            data-campus-list
            className="grid w-full max-w-full max-h-[min(42dvh,360px)] min-w-0 gap-1.5 overflow-x-hidden overflow-y-auto overscroll-contain border-t p-1.5 sm:p-2"
          >
            {unit.campusSections?.map((section) => {
              const isOpen = openCampusSection === section.code;
              return (
              <div
                key={section.code}
                data-campus-section
                data-campus-code={section.code}
                style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}
                className="min-w-0 overflow-hidden rounded-xl border bg-background"
              >
                <button
                  type="button"
                  className="flex w-full min-w-0 cursor-pointer items-start gap-2 p-2 text-left sm:p-2.5"
                  onClick={() => setOpenCampusSection(isOpen ? null : section.code)}
                  aria-expanded={isOpen}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-information text-xs font-bold text-white sm:size-8 sm:text-sm">
                    {section.code}
                  </span>
                  <span className="min-w-0 flex-1 break-words pt-1 text-sm font-medium leading-snug">
                    Bloco {section.code} · {section.name}
                  </span>
                  <ChevronRight className={`mt-1.5 size-3.5 shrink-0 transition ${isOpen ? "rotate-90" : ""}`} />
                </button>
                {isOpen && (
                  <div className="min-w-0 border-t px-3 pb-3 pt-2">
                    {section.services.length > 0 ? (
                      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{section.services.join(" · ")}</p>
                    ) : (
                      <p className="mt-1 break-words text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                        Função não detalhada nas publicações oficiais consultadas.
                      </p>
                    )}
                    <a href={section.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex break-words text-[11px] text-teal-700 hover:underline dark:text-teal-300">
                      Conferir fonte oficial
                    </a>
                  </div>
                )}
              </div>
            )})}
          </div>
        </section>
      )}
      {unit.coordinateWarning && (
        <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-semibold">Posição aguardando validação</p>
          <p className="mt-1">{unit.coordinateWarning}</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {unit.specialties.map((item) => (
          <Badge key={item} variant="secondary">{item}</Badge>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-3 text-sm dark:border-teal-900 dark:bg-teal-950/25">
        <p className="font-medium">Por que é {careLabel.toLocaleLowerCase("pt-BR")}?</p>
        {unit.officialEstablishmentType && (
          <p className="mt-2 text-xs">
            <span className="font-medium">Tipo oficial no CNES:</span> {unit.officialEstablishmentType}
          </p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {unit.careClassificationReason || "Classificação assistencial baseada no tipo de estabelecimento registrado no CNES."}
        </p>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {unit.careClassificationBasis || "Organização assistencial do HospMap; não substitui a classificação detalhada da ficha CNES nem a regulação do SUS."}
        </p>
      </div>
      {(unit.alwaysOpen || (unit.openingHours?.length || 0) > 0) && (
        <div className="mt-4 rounded-2xl border bg-muted/40 p-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">Horário cadastrado no CNES</p>
            {openingStatus && (
              <span className={`text-xs font-semibold ${openingStatus.open ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                {openingStatus.detail}
              </span>
            )}
          </div>
          {unit.alwaysOpen ? (
            <p className="mt-1 text-muted-foreground">Atendimento contínuo (sempre aberto).</p>
          ) : (
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              {unit.openingHours?.map((hour) => (
                <div
                  key={`${hour.day}-${hour.start}`}
                  className={`flex justify-between gap-4 rounded-lg px-2 py-1 transition ${
                    normalizeWeekday(hour.day) === weekdayNames[currentTime.getDay()]
                      ? "motion-safe:animate-pulse bg-teal-100 font-semibold text-teal-950 ring-1 ring-teal-400/60 dark:bg-teal-950/60 dark:text-teal-100"
                      : ""
                  }`}
                >
                  <span>{hour.day}{normalizeWeekday(hour.day) === weekdayNames[currentTime.getDay()] ? " · Hoje" : ""}</span>
                  <span className="font-medium text-foreground">{hour.start}–{hour.end}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-medium">Como acessar</p>
        <p className="mt-1 opacity-80">{unit.accessNote || "Confirme telefone, horário e forma de acesso antes de sair."}</p>
        {unit.lastUpdated && <p className="mt-2 text-xs opacity-70">Cadastro atualizado em {unit.lastUpdated}.</p>}
      </div>
      {unit.sourceUrl && (
        <a href={unit.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-xs font-medium text-teal-700 underline-offset-4 hover:underline dark:text-teal-300">
          Conferir fonte oficial
        </a>
      )}
      {(unit.supplementalOfficialSources?.length || 0) > 0 && (
        <div className="mt-3 rounded-2xl border bg-muted/40 p-3">
          <p className="text-xs font-medium">Confirmações em outros portais oficiais</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {unit.supplementalOfficialSources?.map((source) => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
              >
                {source.name}
              </a>
            ))}
          </div>
        </div>
      )}
      {unit.cnes && !insights && (
        <Button variant="outline" className="mt-4 w-full rounded-2xl" disabled={insightsLoading} onClick={loadInsights}>
          {insightsLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
          {insightsLoading ? "Analisando ficha oficial…" : "Gerar resumo inteligente do CNES"}
        </Button>
      )}
      {insights?.analysis && (
        <div className="mt-4 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-sm dark:border-teal-900 dark:bg-teal-950/25">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-teal-700 dark:text-teal-300" />
            <p className="font-semibold">Resumo da ficha oficial</p>
          </div>
          <p className="leading-relaxed">{insights.analysis.resumoCidadao}</p>
          {insights.analysis.orientacoesAntesDeIr?.length > 0 && (
            <div>
              <p className="font-medium">Antes de ir</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                {insights.analysis.orientacoesAntesDeIr.map((item: string) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
          {insights.analysis.perfilAssistencial?.capacidadesClinicasConfirmadas?.length > 0 && (
            <div>
              <p className="font-medium">Capacidades cadastradas</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {insights.analysis.perfilAssistencial.capacidadesClinicasConfirmadas.map((item: string) => <Badge key={item} variant="secondary">{item}</Badge>)}
              </div>
            </div>
          )}
          {insights.analysis.limitacoesDosDados?.length > 0 && (
            <p className="text-xs text-muted-foreground">Limitações: {insights.analysis.limitacoesDosDados.join(" · ")}</p>
          )}
          <p className="text-[11px] text-muted-foreground">
            Gerado por IA a partir do CNES · confiança informada: {Math.round((insights.analysis.qualidade?.confianca || 0) * 100)}%
          </p>
        </div>
      )}
      <Button className="mt-4 w-full rounded-2xl bg-accent shadow-lg shadow-accent/20 hover:bg-accent/90" onClick={onRoute}>
        <Navigation className="mr-2 size-4" />
        Navegar até a unidade
      </Button>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-muted p-3 text-center">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium text-primary dark:text-white">{value}</p>
    </div>
  );
}

function PaginationControls({
  page,
  pageCount,
  onPrev,
  onNext,
  size = "default",
}: {
  page: number;
  pageCount: number;
  onPrev: () => void;
  onNext: () => void;
  size?: "default" | "sm";
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
      <Button size={size === "sm" ? "sm" : undefined} variant="outline" className="rounded-xl" disabled={page <= 1} onClick={onPrev}>
        Anterior
      </Button>
      <span className="text-xs text-muted-foreground">Página {page} de {pageCount}</span>
      <Button size={size === "sm" ? "sm" : undefined} variant="outline" className="rounded-xl" disabled={page >= pageCount} onClick={onNext}>
        Próxima
      </Button>
    </div>
  );
}

interface ChatMessage {
  id: string;
  side: "left" | "right";
  text: string;
}

interface ChatHistoryEntry {
  id: string;
  userId: string;
  createdAt: string;
  question: string;
  summary: string;
  riskLevel: TriageResult["riskLevel"];
  careLevel?: TriageResult["careLevel"];
  recommendedAction: string;
  unit?: Pick<HealthUnit, "id" | "cnes" | "name" | "type" | "address" | "phone">;
}

const chatUserId = () => {
  const key = "hospmap-anonymous-user-id";
  const existing = window.localStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  window.localStorage.setItem(key, created);
  return created;
};

const chatHistoryKey = () => `hospmap-chat-history:${chatUserId()}`;

const readChatHistory = (): ChatHistoryEntry[] => {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(chatHistoryKey()) || "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
};

const chatMessagesKey = () => `hospmap-chat-messages:${chatUserId()}`;
const chatMessagesLimit = 200;

const readChatMessages = (): ChatMessage[] => {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(chatMessagesKey()) || "[]");
    return Array.isArray(parsed) ? parsed.slice(-chatMessagesLimit) : [];
  } catch {
    return [];
  }
};

const writeChatMessages = (messages: ChatMessage[]) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(chatMessagesKey(), JSON.stringify(messages.slice(-chatMessagesLimit)));
  } catch {
    // Armazenamento indisponível (modo privado, cota excedida etc.); a conversa segue em memória.
  }
};

const clearChatMessages = () => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(chatMessagesKey());
};

function ChatPanel({
  onClose,
  onAnalyze,
  messages,
  setMessages,
  onClearMessages,
  gptHealth,
  chatLanguage,
  onLanguageChange,
  history,
}: {
  onClose: () => void;
  onAnalyze: (payload: TriagePayload) => void;
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  onClearMessages: () => void;
  gptHealth: GptHealth;
  chatLanguage: ChatLanguage;
  onLanguageChange: (language: ChatLanguage) => void;
  history: ChatHistoryEntry[];
}) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const [message, setMessage] = useState("");
  const [attachments, setAttachments] = useState<TriageAttachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 8;
  const { pageItems: visibleHistory, pageCount: historyPageCount, currentPage: historyCurrentPage } = paginate(
    history,
    historyPage,
    historyPageSize,
  );
  useEffect(() => {
    setCameraAvailable(Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  useEffect(() => {
    if (!isRecording) return;

    const timer = window.setInterval(() => {
      setRecordingSeconds((current) => current + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      mediaRecorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>, kind: TriageAttachment["kind"]) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const nextAttachments = await Promise.all(files.map((file) => fileToAttachment(file, kind)));
    setAttachments((current) => [...current.filter((item) => item.kind !== kind), ...nextAttachments]);
    event.target.value = "";
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Microfone indisponível neste dispositivo");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          setAttachments((current) => [
            ...current.filter((item) => item.kind !== "audio"),
            {
              kind: "audio",
              name: `relato-${Date.now()}.webm`,
              mimeType: blob.type,
              dataUrl: String(reader.result),
            },
          ]);
          setIsRecording(false);
          toast.success(text.audioReady);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
    } catch {
      toast.error("Não foi possível acessar o microfone");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
  };

  const hasAudio = attachments.some((item) => item.kind === "audio");
  const hasImage = attachments.some((item) => item.kind === "image");
  const photoAttachment = attachments.find((item) => item.kind === "image");
  const canSend = message.trim().length > 0 || attachments.length > 0;
  const text = uiText[chatLanguage];
  const gptStatusClass = {
    checking: "bg-amber-500",
    online: "bg-emerald-500",
    offline: "bg-red-500",
    "missing-key": "bg-slate-400",
    "invalid-key": "bg-red-600",
  }[gptHealth.status];

  const sendCurrentMessage = () => {
    if (!canSend || isRecording) return;

    const timestamp = Date.now();
    if (message.trim()) {
      setMessages((prev) => [...prev, { id: `user-${timestamp}`, side: "right", text: message }]);
    }
    if (attachments.length > 0) {
      const attachmentText = attachments.map((item) => (item.kind === "audio" ? text.audioSent : text.imageSent)).join(" + ");
      setMessages((prev) => [...prev, { id: `attachment-${timestamp}`, side: "right", text: attachmentText }]);
    }
    toast(text.analyzingToast, { icon: "⏳" });
    onAnalyze({ text: message, mode: "auto", attachments, language: chatLanguage, attachmentMessageId: attachments.length > 0 ? `attachment-${timestamp}` : undefined });
    setMessage("");
    setAttachments([]);
  };

  return (
    <Card className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+1rem)] top-20 z-[9000] mx-auto flex max-w-3xl flex-col overflow-hidden rounded-[1.75rem] border bg-card/98 shadow-2xl backdrop-blur md:inset-x-8 md:bottom-8 md:top-auto md:h-[min(76dvh,720px)]">
      <div className="flex items-center justify-between border-b px-4 py-3 md:px-5">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-2xl bg-teal-700 text-white">
            <MessageCircle className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold md:text-base">Triagem SUS</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${gptStatusClass}`} />
                {gptHealth.status === "online"
                  ? translateAppText("Assistente disponível", chatLanguage)
                  : `${text.assistant} ${translateAppText(gptHealth.message, chatLanguage)}`}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant={view === "history" ? "secondary" : "ghost"}
            className="h-9 rounded-xl px-3 text-xs"
            onClick={() => setView((current) => current === "chat" ? "history" : "chat")}
          >
            <History className="mr-1.5 size-4" />
            <span className="hidden sm:inline">Histórico</span>
            {history.length > 0 && <span className="ml-1 rounded-full bg-teal-700 px-1.5 text-[10px] text-white">{history.length}</span>}
          </Button>
          {view === "chat" && messages.length > 1 && (
            <Button
              size="icon"
              variant="ghost"
              className="size-9 rounded-xl"
              onClick={() => {
                if (window.confirm("Apagar o histórico desta conversa salvo neste dispositivo?")) onClearMessages();
              }}
              aria-label="Limpar histórico do chat"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
          <Button size="icon" variant="ghost" className="size-9 rounded-xl" onClick={onClose} aria-label="Fechar chat">
            <X className="size-5" />
          </Button>
        </div>
      </div>

      {view === "history" ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/25 p-4">
          <div className="mb-4">
            <h3 className="font-semibold">Atendimentos anteriores</h3>
            <p className="text-xs text-muted-foreground">Salvos somente neste dispositivo para o seu perfil anônimo.</p>
          </div>
          {history.length === 0 ? (
            <div className="grid min-h-52 place-items-center rounded-2xl border border-dashed bg-background p-6 text-center">
              <div>
                <History className="mx-auto size-7 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">Nenhum atendimento salvo</p>
                <p className="mt-1 text-xs text-muted-foreground">As recomendações aparecerão aqui após uma triagem.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleHistory.map((entry) => {
                const expanded = selectedHistoryId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="w-full rounded-2xl border bg-background p-3 text-left transition hover:border-teal-400"
                    onClick={() => setSelectedHistoryId(expanded ? null : entry.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{entry.question || "Triagem por anexo"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{new Date(entry.createdAt).toLocaleString("pt-BR")}</p>
                      </div>
                      <Badge variant="secondary" className="shrink-0">{entry.careLevel || entry.riskLevel}</Badge>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{entry.summary}</p>
                    {entry.unit && <p className="mt-2 text-xs font-semibold text-teal-700 dark:text-teal-300">Unidade: {entry.unit.name}</p>}
                    {expanded && (
                      <div className="mt-3 border-t pt-3 text-xs">
                        <p>{entry.recommendedAction}</p>
                        {entry.unit?.address && <p className="mt-2 text-muted-foreground">{entry.unit.address}</p>}
                      </div>
                    )}
                  </button>
                );
              })}
              <PaginationControls
                page={historyCurrentPage}
                pageCount={historyPageCount}
                onPrev={() => setHistoryPage((value) => Math.max(1, value - 1))}
                onNext={() => setHistoryPage((value) => Math.min(historyPageCount, value + 1))}
                size="sm"
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/20 p-4 md:p-5">
            {messages.map((msg) => (
              <Bubble key={msg.id} side={msg.side}>
                {msg.text}
              </Bubble>
            ))}
          </div>

          <div className="border-t bg-card px-3 pt-3 md:px-4">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Perguntas para completar o relato</p>
            <div className="flex gap-2 overflow-x-auto pb-2">
            {triageQuestions.map((question) => {
              const localizedQuestion = translateAppText(question, chatLanguage);
              return (
                <button
                  key={question}
                  className="shrink-0 rounded-full border bg-background px-3 py-2 text-xs transition hover:border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                  onClick={() => setMessage((current) => `${current}${current ? "\n" : ""}${localizedQuestion} `)}
                >
                  {localizedQuestion.length > 56 ? `${localizedQuestion.slice(0, 56)}…` : localizedQuestion}
                </button>
              );
            })}
            </div>
          </div>

          <div className="bg-card p-3 pt-1 md:p-4 md:pt-1">
            <div className="rounded-2xl border bg-background p-2 shadow-sm focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-500/10">
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendCurrentMessage();
              }
            }}
            className="max-h-32 min-h-16 w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
            placeholder={text.placeholder}
          />
          {(attachments.length > 0 || isRecording) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {isRecording && (
                <Badge variant="destructive" className="gap-1.5">
                  <span className="size-2 animate-pulse rounded-full bg-white" />
                  {text.recording} {recordingSeconds}s
                </Badge>
              )}
              {attachments.map((item) => (
                <Badge key={`${item.kind}-${item.name}`} variant="secondary" className="gap-1.5">
                  {item.kind === "audio" ? <FileAudio className="size-3" /> : <ImagePlus className="size-3" />}
                  {item.name}
                </Badge>
              ))}
              {!cameraAvailable && <span>{text.cameraFallback}</span>}
            </div>
          )}
          {photoAttachment && (
            <div className="mt-3 rounded-2xl bg-black p-2 dark:bg-white">
              <img src={photoAttachment.dataUrl} alt="Imagem anexada para triagem" className="max-h-36 w-full rounded-2xl object-cover" />
            </div>
          )}
          <div className="mt-2 flex items-center gap-1 border-t pt-2">
            <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => handleFile(event, "image")} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => handleFile(event, "image")} />
            <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={(event) => handleFile(event, "audio")} />
            <Button size="icon" variant="ghost" className="size-9 rounded-xl" title="Câmera" onClick={() => cameraInputRef.current?.click()}><Camera className="size-4" /></Button>
            <Button size="icon" variant="ghost" className="size-9 rounded-xl" title="Imagem" onClick={() => imageInputRef.current?.click()}><ImagePlus className="size-4" /></Button>
            <Button size="icon" variant={isRecording ? "destructive" : "ghost"} className="size-9 rounded-xl" title={text.recordAudio} onClick={isRecording ? stopRecording : startRecording}>
              {isRecording ? <Square className="size-4" /> : <Mic className="size-4" />}
            </Button>
            <Button size="icon" variant="ghost" className="size-9 rounded-xl" title={text.attachAudio} onClick={() => audioInputRef.current?.click()}><FileAudio className="size-4" /></Button>
            <div className="ml-auto inline-flex rounded-xl bg-muted p-0.5" aria-label="Idioma da aplicação">
              {(["PT", "EN", "ES"] as ChatLanguage[]).map((language) => (
                <button
                  key={language}
                  type="button"
                  className={`min-w-8 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                    chatLanguage === language ? "bg-[#075E54] text-white shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => onLanguageChange(language)}
                >
                  {language.toLowerCase()}
                </button>
              ))}
            </div>
            <Button
              size="icon"
              className="ml-1 size-9 rounded-xl bg-teal-700 text-white hover:bg-teal-800"
              disabled={!canSend || isRecording}
              onClick={sendCurrentMessage}
            >
              <Send className="size-4 text-white" />
            </Button>
          </div>
        </div>
      </div>
        </>
      )}
    </Card>
  );
}

function Bubble({ side, children }: { side: "left" | "right"; children: string }) {
  return (
    <div className={`flex ${side === "right" ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm shadow-sm ${side === "right" ? "bg-[#dcf8c6] text-black" : "bg-background text-foreground"}`}>
        {children}
      </div>
    </div>
  );
}

function AnalysisPanel({
  loading,
  result,
  language,
  onDone,
}: {
  loading: boolean;
  result: TriageResult | null;
  language: ChatLanguage;
  onDone: () => void;
}) {
  const text = uiText[language];
  return (
    <Card className="fixed left-1/2 top-1/2 z-[9999] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] border-2 bg-card/95 p-6 text-center shadow-2xl backdrop-blur">
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-accent/10 shadow-[0_0_40px_rgba(20,184,166,0.28)]">
        <Sparkles className="size-9 animate-pulse text-accent" />
      </div>
      <h2 className="mt-4 text-xl">{loading ? text.loadingTitle : text.doneTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {result?.summary ?? text.loadingSummary}
      </p>
      <div className="mt-5 space-y-3 text-left text-sm">
        <Step done text={text.stepNormalized} />
        <Step done text={text.stepRisk} />
        <Step done={!loading} text={result ? `${text.stepHypothesis}: ${result.possibleProblem}` : text.stepSelecting} />
      </div>
      <Progress value={loading ? 78 : 100} className="mt-5 h-2" />
      <Button className="mt-5 w-full rounded-2xl bg-accent hover:bg-accent/90" onClick={onDone} disabled={loading}>
        {loading ? text.waitingAi : text.seeRecommendation}
      </Button>
    </Card>
  );
}

function Step({ text, done = false }: { text: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-muted p-3">
      {done ? <CheckCircle2 className="size-4 text-[#22c55e]" /> : <Signal className="size-4 animate-pulse text-accent" />}
      <span>{text}</span>
    </div>
  );
}

function RecommendationPanel({
  unit,
  result,
  language,
  onRoute,
  onClose,
}: {
  unit: HealthUnit;
  result: TriageResult | null;
  language: ChatLanguage;
  onRoute: () => void;
  onClose: () => void;
}) {
  const text = uiText[language];
  const triage = result ?? genericFallbackTriage;
  const isLocalFallback = /chave de ia|resultado local de seguranca|provedor de ia/i.test(triage.summary || "");
  const ambulancePhone = triage.ambulancePhone || "192";
  const unitPhone = triage.unitPhone || unit.phone || text.phoneMissing;
  const defaultRoute = text.defaultRoute(unit);
  const routeInstruction =
    triage.routeInstruction ||
    defaultRoute;

  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Badge className="bg-red-600 text-white hover:bg-red-600">{text.risk} {triage.riskLevel}</Badge>
          {isLocalFallback && <Badge variant="secondary">{text.localModeLabel}</Badge>}
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <h2 className="mt-3 text-xl leading-tight">{text.aiReport}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{triage.recommendedAction}</p>
      <div className="mt-4 rounded-3xl border bg-background p-4">
        <p className="text-sm text-muted-foreground">{text.possibleCase}</p>
        <h3 className="text-base">{triage.possibleProblem}</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-muted p-3">
            <p className="text-xs text-muted-foreground">{text.woundSeverity}</p>
            <p className="font-medium">{woundSeverityLabel(triage.woundSeverity, language)}</p>
          </div>
          <div className="rounded-2xl bg-muted p-3">
            <p className="text-xs text-muted-foreground">{text.careLevel}</p>
            <p className="font-medium">{careLevelLabel(triage.careLevel, language)}</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {triage.redFlags.map((flag) => (
            <Badge key={flag} variant="secondary" className="text-xs">{flag}</Badge>
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-3xl border bg-background p-4">
        <p className="text-sm text-muted-foreground">{text.indicatedUnit}</p>
        <h3 className="text-lg">{unit.name}</h3>
        <p className="text-sm text-muted-foreground">{unit.specialties.join(" • ")}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Metric label={text.wait} value={`${unit.waitTime} min`} />
          <Metric label={text.route} value={unit.routeTime} />
          <Metric label={text.capacity} value={`${Math.round((unit.currentOccupancy / unit.capacity) * 100)}%`} />
        </div>
      </div>
      <div className="mt-3 rounded-3xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-200">
        <AlertTriangle className="mr-2 inline size-4" />
        {triage.shouldCallSamu ? text.samuWarning : text.monitorWarning}
      </div>
      <div className="mt-3 grid gap-2">
        <div className="rounded-3xl border bg-background p-3">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-600">
              <Phone className="size-5" />
            </div>
            <div>
              <p className="font-medium">{text.ambulance}</p>
              <p className="text-sm text-muted-foreground">SAMU: {ambulancePhone}</p>
              <p className="text-sm text-muted-foreground">{text.unit}: {unitPhone}</p>
            </div>
          </div>
        </div>
        <div className="rounded-3xl border bg-background p-3">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
              <Car className="size-5" />
            </div>
            <div>
              <p className="font-medium">{text.ownTransport}</p>
              <p className="text-sm text-muted-foreground">{routeInstruction}</p>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="destructive" className="rounded-2xl"><Phone className="mr-2 size-4" />{text.call} {ambulancePhone}</Button>
        <Button className="rounded-2xl bg-accent hover:bg-accent/90" onClick={onRoute}><Navigation className="mr-2 size-4" />{text.seeRoute}</Button>
      </div>
    </Card>
  );
}

function AlertsPanel({
  alerts,
  sources,
  page,
  onPage,
  onClose,
  onSelectUnit,
}: {
  alerts: HealthAlert[];
  sources: AlertSourceStatus[];
  page: number;
  onPage: (page: number) => void;
  onClose: () => void;
  onSelectUnit: (alert: HealthAlert) => void;
}) {
  const { pageItems: visible, pageCount: pages, currentPage } = paginate(alerts, page, alertPageSize);
  return (
    <Card className="fixed inset-x-3 top-20 z-[9999] max-h-[calc(100dvh-6rem)] overflow-auto rounded-3xl border bg-card/98 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[440px]">
      <div className="flex items-start justify-between">
        <div>
          <Badge className="mb-2 bg-teal-700 text-white hover:bg-teal-700">Histórico por localidade</Badge>
          <h2 className="text-lg font-semibold">Notificações oficiais</h2>
          <p className="text-xs text-muted-foreground">Mantidas para todas as localidades consultadas neste dispositivo.</p>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {sources.map((source) => (
          <a key={source.source} href={source.officialUrl} target="_blank" rel="noreferrer">
            <Badge variant="secondary" className="gap-1.5 text-[11px]">
              <span className={`size-1.5 rounded-full ${source.status === "connected" ? "bg-emerald-500" : source.status === "unavailable" ? "bg-red-500" : "bg-slate-400"}`} />
              {source.source}
            </Badge>
          </a>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {visible.map((item) => (
          <div key={item.id} className={`rounded-3xl border bg-background p-3 ${!item.acknowledgedAt ? "border-amber-400" : ""}`}>
            <div className="flex gap-3">
              <div className={`grid size-10 shrink-0 place-items-center rounded-full ${item.severity === "alto" ? "bg-red-500/15 text-red-600" : item.severity === "atencao" ? "bg-amber-500/15 text-amber-700" : "bg-teal-500/15 text-teal-700"}`}>
                {item.severity === "alto" ? <ShieldAlert className="size-5" /> : <AlertTriangle className="size-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{item.title}</p>
                  {!item.acknowledgedAt && <span className="mt-1 size-2 shrink-0 rounded-full bg-amber-500" title="Não lida" />}
                </div>
                <p className="text-xs text-muted-foreground">{item.municipality} · {item.source} · {new Date(item.publishedAt).toLocaleDateString("pt-BR")}</p>
                <p className="mt-1 text-sm">{item.summary}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" className="rounded-xl" onClick={() => onSelectUnit(item)}>Unidade de suporte</Button>
                  <a className="self-center text-xs text-teal-700 hover:underline dark:text-teal-300" href={item.sourceUrl} target="_blank" rel="noreferrer">Fonte oficial</a>
                </div>
              </div>
            </div>
          </div>
        ))}
        {visible.length === 0 && (
          <div className="rounded-3xl border border-dashed p-5 text-center">
            <p className="font-medium">Nenhuma notificação pública recebida</p>
            <p className="mt-1 text-sm text-muted-foreground">Fontes sem conexão institucional não geram alertas no HospMap.</p>
          </div>
        )}
      </div>
      <PaginationControls
        page={currentPage}
        pageCount={pages}
        onPrev={() => onPage(Math.max(1, currentPage - 1))}
        onNext={() => onPage(Math.min(pages, currentPage + 1))}
        size="sm"
      />
    </Card>
  );
}

function AlertPopup({
  alert,
  supportUnit,
  onAcknowledge,
  onUnit,
}: {
  alert: HealthAlert;
  supportUnit?: HealthUnit;
  onAcknowledge: () => void;
  onUnit: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[12000] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="regional-alert-title">
      <Card className="w-full max-w-md rounded-[2rem] border-0 bg-card p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className={`grid size-12 place-items-center rounded-2xl ${alert.severity === "alto" ? "bg-red-500/15 text-red-600" : "bg-amber-500/15 text-amber-700"}`}>
            <ShieldAlert className="size-6" />
          </div>
          <div>
            <Badge variant="secondary">{alert.source}</Badge>
            <p className="mt-1 text-xs text-muted-foreground">{alert.municipality} · {new Date(alert.publishedAt).toLocaleDateString("pt-BR")}</p>
          </div>
        </div>
        <h2 id="regional-alert-title" className="mt-4 text-xl font-semibold">{alert.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{alert.summary}</p>
        {supportUnit && (
          <button className="mt-4 w-full rounded-2xl border bg-muted/60 p-3 text-left transition hover:border-teal-500" onClick={onUnit}>
            <p className="text-xs font-medium uppercase tracking-wide text-teal-700 dark:text-teal-300">Unidade que pode dar suporte</p>
            <p className="mt-1 font-medium">{supportUnit.name}</p>
            <p className="text-xs text-muted-foreground">{supportUnit.address} · {supportUnit.routeTime}</p>
          </button>
        )}
        <a href={alert.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs text-teal-700 hover:underline dark:text-teal-300">Ver registro na fonte oficial</a>
        <Button className="mt-5 w-full rounded-2xl bg-teal-700 hover:bg-teal-800" onClick={onAcknowledge}>
          Estou ciente disso
        </Button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Este aviso permanecerá aberto até sua confirmação.</p>
      </Card>
    </div>
  );
}

function OfflinePanel({ onClose }: { onClose: () => void }) {
  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[360px]">
      <div className="flex items-start justify-between">
        <div className="flex gap-3">
          <div className="grid size-11 place-items-center rounded-full bg-muted">
            <WifiOff className="size-5 text-accent" />
          </div>
          <div>
            <h2 className="text-lg">Modo offline</h2>
            <p className="text-sm text-muted-foreground">Cartão SUS, rotas recentes, unidades salvas e checklist de sinais graves ficam disponíveis sem internet.</p>
          </div>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
    </Card>
  );
}

function CityPromptPanel({
  value,
  loading,
  onChange,
  onSubmit,
}: {
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Card className="fixed inset-x-3 top-24 z-[9999] rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]">
      <div className="flex gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10">
          <Navigation className="size-5 text-accent" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg">Qual cidade você está?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Informe sua cidade para rastrear unidades públicas de saúde, UBS, postinhos, UPAs e hospitais próximos.
          </p>
          <form className="mt-4 flex gap-2" onSubmit={onSubmit}>
            <input
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className="min-w-0 flex-1 rounded-2xl border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              placeholder="Ex: Recife, PE"
            />
            <Button className="rounded-2xl" disabled={loading}>
              {loading ? "Buscando" : "Usar"}
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}

function RoutesPanel({
  units,
  selectedUnitId,
  userLocation,
  onSelectUnit,
  onClose,
}: {
  units: HealthUnit[];
  selectedUnitId?: string;
  userLocation: UserLocation | null;
  onSelectUnit: (unit: HealthUnit) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const normalizedQuery = query
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
  const matchingUnits = units.filter((unit) => {
    if (!normalizedQuery) return true;
    return [unit.name, unit.type, unit.address, unit.cnes, ...unit.specialties]
      .join(" ")
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase("pt-BR")
      .includes(normalizedQuery);
  });
  const sortedUnits = [...matchingUnits]
    .sort((a, b) => {
      if (!userLocation) return a.waitTime - b.waitTime;
      return distanceKm(userLocation, a) - distanceKm(userLocation, b);
    });
  const pageSize = 20;
  const { pageItems: routeUnits, pageCount, currentPage } = paginate(sortedUnits, page, pageSize);
  const selectedRouteUnit = selectedUnitId ? units.find((unit) => unit.id === selectedUnitId) : null;
  const visibleRouteUnits = selectedRouteUnit && !normalizedQuery ? [selectedRouteUnit] : routeUnits;

  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[430px]">
      <div className="flex items-start justify-between">
        <div>
          <Badge className="mb-2 bg-accent text-white hover:bg-accent">Rota ativa</Badge>
          <h2 className="text-lg leading-tight">{selectedRouteUnit ? selectedRouteUnit.name : "Unidades próximas"}</h2>
          <p className="text-sm text-muted-foreground">
            {selectedRouteUnit && !normalizedQuery ? "Rota até a unidade selecionada." : `${matchingUnits.length} unidades oficiais encontradas.`}
          </p>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
        className="mt-4 w-full rounded-2xl border bg-background px-4 py-3 text-sm outline-none placeholder:text-muted-foreground focus:border-teal-600"
        placeholder="Buscar nome, CNES, tipo ou endereço"
        aria-label="Buscar unidade oficial"
      />
      <div className="mt-4 space-y-2 text-sm">
        {visibleRouteUnits.map((unit) => (
          <div
            key={unit.id}
            className={`rounded-2xl border p-3 transition ${unit.id === selectedUnitId ? "border-accent bg-accent/10" : "bg-background"}`}
          >
            <button className="w-full text-left" onClick={() => onSelectUnit(unit)}>
              <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{unit.name}</span>
                  <Badge variant="secondary" className="text-xs">{unit.type}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{unit.address}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {userLocation ? `${distanceKm(userLocation, unit).toFixed(1)} km da sua localização` : unit.routeTime}
                </p>
                <p className="mt-1 text-xs">{unit.specialties.join(", ") || "Atendimento em saude"}</p>
              </div>
              </div>
            </button>
            <div className="mt-3">
              <Button
                variant="secondary"
                className="w-full rounded-2xl"
                onClick={() => window.open(googleMapsUrl(unit, userLocation), "_blank", "noopener,noreferrer")}
              >
                Google Maps
              </Button>
            </div>
          </div>
        ))}
        {visibleRouteUnits.length === 0 && (
          <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">
            Nenhuma unidade corresponde à busca.
          </p>
        )}
      </div>
      {(!selectedRouteUnit || normalizedQuery) && (
        <PaginationControls
          page={currentPage}
          pageCount={pageCount}
          onPrev={() => setPage((value) => Math.max(1, value - 1))}
          onNext={() => setPage((value) => Math.min(pageCount, value + 1))}
        />
      )}
    </Card>
  );
}

export default function App() {
  const getInitialChatLanguage = (): ChatLanguage => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem("hospmap-chat-language") : null;
    const value = String(stored || import.meta.env.VITE_CHAT_LANGUAGE || "PT").toUpperCase();
    return value === "EN" || value === "ES" ? value : "PT";
  };

  const [panel, setPanel] = useState<Panel>(null);
  const [triageMode, setTriageMode] = useState<TriageMode>("text");
  const [chatLanguage, setChatLanguage] = useState<ChatLanguage>(getInitialChatLanguage);
  const [selectedUnit, setSelectedUnit] = useState<HealthUnit | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [triageLoading, setTriageLoading] = useState(false);
  const [gptHealth, setGptHealth] = useState<GptHealth>({ status: "checking", message: "verificando" });
  const [alerts, setAlerts] = useState<HealthAlert[]>(readAlertHistory);
  const [alertSources, setAlertSources] = useState<AlertSourceStatus[]>([]);
  const [alertPage, setAlertPage] = useState(1);
  const [activeAlert, setActiveAlert] = useState<HealthAlert | null>(null);
  const [municipalityMeta, setMunicipalityMeta] = useState<{ code: string; city: string } | null>(null);
  const [recommendedUnitId, setRecommendedUnitId] = useState("cnes-hge");
  const [allUnits, setAllUnits] = useState<HealthUnit[]>([]);
  const [officialVehicles, setOfficialVehicles] = useState<HealthUnit[]>([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationSearchLoading, setLocationSearchLoading] = useState(false);
  const [needsCityPrompt, setNeedsCityPrompt] = useState(false);
  const [careFilter, setCareFilter] = useState<CareFilter>("todos");
  const [locationName, setLocationName] = useState("");
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    const stored = readChatMessages();
    return stored.length > 0 ? stored : [introChatMessage];
  });
  useEffect(() => {
    writeChatMessages(chatMessages);
  }, [chatMessages]);
  const clearChatConversation = () => {
    setChatMessages([introChatMessage]);
    clearChatMessages();
  };
  const [chatHistory, setChatHistory] = useState<ChatHistoryEntry[]>(readChatHistory);
  const locationRequestRef = useRef(0);
  const triageCommandKeyRef = useRef<string | null>(null);
  const unreadAlerts = alerts.filter((alert) => !alert.acknowledgedAt).length;
  const displayedUnits = useMemo(
    () => (careFilter === "todos" ? allUnits : allUnits.filter((unit) => unit.careLevel === careFilter)),
    [allUnits, careFilter],
  );
  const recommendedUnit = useMemo(
    () =>
      triageResult?.recommendedUnit ??
      displayedUnits.find((unit) => unit.id === recommendedUnitId) ??
      displayedUnits[0] ??
      allUnits[0],
    [displayedUnits, recommendedUnitId, triageResult],
  );
  const routeUnit = panel === "route" ? (selectedUnit ?? recommendedUnit) : null;
  const supportUnitForAlert = (alert: HealthAlert) =>
    allUnits.find((unit) => unit.careLevel === alert.recommendedCareLevel) ??
    allUnits.find((unit) => unit.careLevel === "secundario") ??
    allUnits[0];
  const activeAlertSupportUnit = activeAlert ? supportUnitForAlert(activeAlert) : undefined;

  const applyUnits = (units: HealthUnit[]) => {
    const healthOnly = units.filter((unit) => String(unit.type) !== "Farmácia");
    const nextUnits = healthOnly.length > 0 ? healthOnly : units;
    setAllUnits(nextUnits);
    if (nextUnits.length > 0 && !nextUnits.some((unit) => unit.id === recommendedUnitId)) {
      setRecommendedUnitId(nextUnits.find((unit) => unit.type === "Hospital")?.id ?? nextUnits[0].id);
    }
  };

  useEffect(() => {
    window.localStorage.setItem("hospmap-chat-language", chatLanguage);
  }, [chatLanguage]);

  useEffect(() => {
    window.localStorage.setItem(alertHistoryKey, JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    if (!userLocation || !municipalityMeta) return;
    const params = new URLSearchParams({
      lat: String(userLocation.lat),
      lng: String(userLocation.lng),
      municipalityCode: municipalityMeta.code,
      municipality: municipalityMeta.city,
    });
    fetch(`/api/health-alerts?${params}`)
      .then((response) => response.json())
      .then((data) => {
        if (Array.isArray(data.sources)) setAlertSources(data.sources);
        if (!Array.isArray(data.alerts)) return;
        let firstNew: HealthAlert | null = null;
        setAlerts((history) => {
          const historyById = new Map(history.map((alert) => [alert.id, alert]));
          const incoming = data.alerts.map((alert: HealthAlert) => {
            const existing = historyById.get(alert.id);
            const merged = { ...alert, acknowledgedAt: existing?.acknowledgedAt };
            if (!existing && !firstNew) firstNew = merged;
            historyById.set(alert.id, merged);
            return merged;
          });
          const incomingIds = new Set(incoming.map((alert: HealthAlert) => alert.id));
          return [
            ...incoming,
            ...history.filter((alert) => !incomingIds.has(alert.id)),
          ].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
        });
        window.setTimeout(() => {
          if (firstNew) setActiveAlert(firstNew);
        }, 0);
      })
      .catch(() => {
        setAlertSources((current) => current.map((source) => ({ ...source, status: "unavailable" })));
      });
  }, [municipalityMeta, userLocation]);

  useEffect(() => {
    let active = true;

    fetch("/api/gpt-health")
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        const status = data.configured === false ? "missing-key" : data.ok ? "online" : data.message === "chave inválida" ? "invalid-key" : "offline";
        setGptHealth({
          status,
          message: data.configured === false ? "sem chave" : data.ok ? "online" : data.message || "offline",
        });
      })
      .catch(() => {
        if (active) setGptHealth({ status: "offline", message: "offline" });
      });

    return () => {
      active = false;
    };
  }, []);


  const handleLocationChange = (location: UserLocation) => {
    const requestId = ++locationRequestRef.current;
    setUserLocation(location);
    setNeedsCityPrompt(false);
    setUnitsLoading(true);
    fetchHealthUnits(location)
      .then((data) => {
        if (requestId !== locationRequestRef.current) return;
        setLocationName([data.municipality?.city, data.municipality?.stateCode].filter(Boolean).join(" · "));
        setMunicipalityMeta(data.municipality?.fullCode && data.municipality?.city ? { code: data.municipality.fullCode, city: data.municipality.city } : null);
        if (!Array.isArray(data.units)) return;
        setOfficialVehicles(Array.isArray(data.officialVehicles) ? data.officialVehicles : []);
        applyUnits(data.units);
      })
      .catch((error) => {
        if (requestId !== locationRequestRef.current) return;
        setAllUnits([]);
        setOfficialVehicles([]);
        setLocationName("");
        setMunicipalityMeta(null);
        if (error instanceof Error && error.message === "OUTSIDE_BRAZIL") {
          toast.error("Ainda não temos cobertura nesta área", {
            description: "No momento, o HospMap está disponível somente para localidades no Brasil.",
          });
        } else {
          toast.error("A fonte oficial não respondeu", {
            description: "Nenhum dado estimado ou simulado será exibido.",
          });
        }
      })
      .finally(() => {
        if (requestId === locationRequestRef.current) setUnitsLoading(false);
      });
  };

  const handleCitySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = locationQuery.trim();
    if (!query) return;

    // Unit-name searches should not be sent to a city geocoder. Matching the
    // current official result set keeps the selection precise and lets users
    // locate facilities such as "São José Canaã" directly on the map.
    const unitVocabulary = new Set([
      "ubs",
      "usf",
      "unidade",
      "centro",
      "posto",
      "saude",
      "familia",
      "distrito",
      "sanitario",
    ]);
    const queryTokens = normalizeSearchText(query)
      .split(/\s+/)
      .filter((token) => token.length >= 2 && !unitVocabulary.has(token));
    if (queryTokens.length >= 2) {
      const unitMatch = [...allUnits]
        .filter((unit) => {
          const officialName = normalizeSearchText(unit.name);
          return queryTokens.every((token) => officialName.includes(token));
        })
        .sort(
          (left, right) =>
            (left.distanceKm ?? Number.POSITIVE_INFINITY) -
            (right.distanceKm ?? Number.POSITIVE_INFINITY),
        )[0];

      if (unitMatch) {
        setSelectedUnit(unitMatch);
        setCareFilter("todos");
        setPanel(null);
        toast.success("Unidade oficial localizada", {
          description: `${unitMatch.name} · CNES ${unitMatch.cnes}`,
        });
        return;
      }
    }

    const requestId = ++locationRequestRef.current;
    setLocationSearchLoading(true);
    setUnitsLoading(true);
    try {
      const place = await searchPlace(query);
      if (requestId !== locationRequestRef.current) return;
      if (!place) {
        toast.error("Localidade nao encontrada");
        return;
      }
      if (place.countryCode !== "BR") {
        setSelectedUnit(null);
        setAllUnits([]);
        setOfficialVehicles([]);
        setMunicipalityMeta(null);
        toast.error("Ainda não temos cobertura nesta área", {
          description: "No momento, o HospMap está disponível somente para localidades no Brasil.",
        });
        return;
      }

      const nextLocation = { lat: place.lat, lng: place.lng };
      setUserLocation(nextLocation);
      setNeedsCityPrompt(false);
      setSelectedUnit(null);
      setAllUnits([]);
      setMunicipalityMeta(null);
      setLocationName(place.label);
      const data = await fetchHealthUnits(nextLocation);
      if (requestId !== locationRequestRef.current) return;
      setLocationName([data.municipality?.city, data.municipality?.stateCode].filter(Boolean).join(" · "));
      setMunicipalityMeta(data.municipality?.fullCode && data.municipality?.city ? { code: data.municipality.fullCode, city: data.municipality.city } : null);
      if (Array.isArray(data.units) && data.units.length > 0) {
        setOfficialVehicles(Array.isArray(data.officialVehicles) ? data.officialVehicles : []);
        applyUnits(data.units);
        toast.success("Unidades locais carregadas", {
          description: place.label,
        });
      } else {
        toast.error("Nenhuma unidade local encontrada", {
          description: "Tente informar a cidade com UF, por exemplo: Recife, PE.",
        });
      }
    } catch (error) {
      if (requestId !== locationRequestRef.current) return;
      setAllUnits([]);
      setOfficialVehicles([]);
      setMunicipalityMeta(null);
      if (error instanceof Error && error.message === "OUTSIDE_BRAZIL") {
        toast.error("Ainda não temos cobertura nesta área", {
          description: "No momento, o HospMap está disponível somente para localidades no Brasil.",
        });
      } else {
        toast.error("Não foi possível buscar essa cidade");
      }
    } finally {
      setLocationSearchLoading(false);
      setUnitsLoading(false);
    }
  };

  const handleStartTriage = (_mode: TriageMode = "auto") => {
    setTriageMode("auto");
    setSelectedUnit(null);
    setPanel("chat");
  };

  const persistChatRecommendation = (
    payload: TriagePayload,
    result: TriageResult,
    unit?: HealthUnit,
  ) => {
    const entry: ChatHistoryEntry = {
      id: crypto.randomUUID(),
      userId: chatUserId(),
      createdAt: new Date().toISOString(),
      question: payload.text?.trim() || (payload.attachments.length > 0 ? "Relato enviado por anexo" : "Triagem sem texto"),
      summary: result.summary,
      riskLevel: result.riskLevel,
      careLevel: result.careLevel,
      recommendedAction: result.recommendedAction,
      unit: unit ? {
        id: unit.id,
        cnes: unit.cnes,
        name: unit.name,
        type: unit.type,
        address: unit.address,
        phone: unit.phone,
      } : undefined,
    };
    setChatHistory((current) => {
      const next = [entry, ...current].slice(0, 50);
      window.localStorage.setItem(chatHistoryKey(), JSON.stringify(next));
      return next;
    });
  };

  const handleAnalyze = async (payload: TriagePayload) => {
    if (triageCommandKeyRef.current) return;
    const commandKey = crypto.randomUUID();
    triageCommandKeyRef.current = commandKey;
    setPanel("analysis");
    setTriageLoading(true);
    setTriageResult(null);
    const unitsForTriage = displayedUnits;

    try {
      const response = await fetch("/api/triage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": commandKey,
        },
        body: JSON.stringify({
          ...payload,
          language: chatLanguage,
          location: userLocation,
          municipality: municipalityMeta?.city,
          municipalityCode: municipalityMeta?.code,
          units: unitsForTriage.map(({ id, name, type, status, waitTime, lat, lng, capacity, currentOccupancy, specialties, vaccines, medicines, address, routeTime, city, phone }) => ({
            id,
            name,
            type,
            status,
            waitTime,
            lat,
            lng,
            capacity,
            currentOccupancy,
            specialties,
            vaccines,
            medicines,
            address,
            routeTime,
            city,
            phone,
          })),
        }),
      });

      if (!response.ok) throw new Error("Falha na triagem por IA");

      const data = await response.json();
      const nextResult = { ...genericFallbackTriage, ...data } as TriageResult;
      const nextUnit = unitsForTriage.find((unit) => unit.id === nextResult.recommendedUnitId) ?? nextResult.recommendedUnit;
      if (!nextResult.unitPhone && nextUnit?.phone) {
        nextResult.unitPhone = nextUnit.phone;
      }
      if (nextResult.recommendedUnit && !unitsForTriage.some((unit) => unit.id === nextResult.recommendedUnit?.id)) {
        setAllUnits((current) => [...current, nextResult.recommendedUnit as HealthUnit]);
      }
      if (payload.attachmentMessageId && nextResult.transcription) {
        setChatMessages((current) =>
          current.map((message) =>
            message.id === payload.attachmentMessageId ? { ...message, text: `${uiText[chatLanguage].audioSent}: ${nextResult.transcription}` } : message,
          ),
        );
      }
      setTriageResult(nextResult);
      setRecommendedUnitId(nextResult.recommendedUnit?.id || nextResult.recommendedUnitId || unitsForTriage[0]?.id || genericFallbackTriage.recommendedUnitId);
      persistChatRecommendation(payload, nextResult, nextUnit);
    } catch {
      const fallbackResult = { ...genericFallbackTriage, recommendedUnitId: unitsForTriage[0]?.id || genericFallbackTriage.recommendedUnitId };
      setTriageResult(fallbackResult);
      setRecommendedUnitId(fallbackResult.recommendedUnitId);
      persistChatRecommendation(payload, fallbackResult, unitsForTriage[0]);
      toast.error("Usando recomendação local de segurança", {
        description: "A API de IA não respondeu. Mantivemos o fluxo de urgência.",
      });
    } finally {
      if (triageCommandKeyRef.current === commandKey) triageCommandKeyRef.current = null;
      setTriageLoading(false);
    }
  };

  return (
    <ThemeProvider>
      <div className="size-full min-h-dvh overflow-hidden bg-background text-foreground">
        <ApplicationLanguageBridge language={chatLanguage} />
        <Header
          onAlertsClick={() => {
            setAlertPage(1);
            setPanel(panel !== "alerts" ? "alerts" : null);
          }}
          alertCount={unreadAlerts}
        />
        <main className="relative h-[calc(100dvh-4rem)]">
          <MapView
            units={panel === "route" ? allUnits : displayedUnits}
            loading={unitsLoading || locationSearchLoading}
            focusLocation={userLocation}
            selectedUnitId={selectedUnit?.id}
            showRouteToId={routeUnit?.id}
            hiddenUnitIds={panel === "route" && routeUnit ? allUnits.filter((u) => u.id !== routeUnit.id).map((u) => u.id) : []}
            onLocationChange={handleLocationChange}
            onLocationError={() => {
              setNeedsCityPrompt(true);
              toast.error("Localização indisponível", {
                description: "Informe sua cidade para carregarmos unidades públicas locais.",
              });
            }}
            onSelectUnit={(unit) => {
              setSelectedUnit(unit);
              setPanel(null);
            }}
          />

          {panel === null && selectedUnit === null && (
            <DiscoveryPanel
              units={allUnits}
              officialVehicles={officialVehicles}
              filter={careFilter}
              locationName={locationName}
              loading={unitsLoading || locationSearchLoading}
              query={locationQuery}
              onQueryChange={setLocationQuery}
              onSubmit={handleCitySubmit}
              onFilter={(value) => {
                setCareFilter(value);
                setSelectedUnit(null);
              }}
              onSelectUnit={(unit) => {
                setSelectedUnit(unit);
                setPanel(null);
              }}
            />
          )}

          {needsCityPrompt && !userLocation && (
            <CityPromptPanel
              value={locationQuery}
              loading={locationSearchLoading}
              onChange={setLocationQuery}
              onSubmit={handleCitySubmit}
            />
          )}


          {panel === "alerts" && (
            <AlertsPanel
              alerts={alerts}
              sources={alertSources}
              page={alertPage}
              onPage={setAlertPage}
              onClose={() => setPanel(null)}
              onSelectUnit={(alert) => {
                const unit = supportUnitForAlert(alert);
                if (unit) {
                  setSelectedUnit(unit);
                  setPanel(null);
                }
              }}
            />
          )}
          {panel === "offline" && <OfflinePanel onClose={() => setPanel(null)} />}
          {panel === "chat" && (
            <ChatPanel
              onClose={() => setPanel(null)}
              onAnalyze={handleAnalyze}
              messages={chatMessages}
              setMessages={setChatMessages}
              onClearMessages={clearChatConversation}
              gptHealth={gptHealth}
              chatLanguage={chatLanguage}
              onLanguageChange={setChatLanguage}
              history={chatHistory}
            />
          )}
          {panel === "analysis" && <AnalysisPanel loading={triageLoading} result={triageResult} language={chatLanguage} onDone={() => setPanel("recommendation")} />}
          {panel === "recommendation" && <RecommendationPanel unit={recommendedUnit} result={triageResult} language={chatLanguage} onClose={() => setPanel(null)} onRoute={() => setPanel("route")} />}
          {panel === "route" && (
            <RoutesPanel
              units={allUnits}
              selectedUnitId={routeUnit?.id}
              userLocation={userLocation}
              onSelectUnit={(unit) => {
                setSelectedUnit(unit);
                setRecommendedUnitId(unit.id);
                setCareFilter("todos");
              }}
              onClose={() => setPanel(null)}
            />
          )}
          {selectedUnit && panel === null && (
            <UnitBottomSheet unit={selectedUnit} onClose={() => setSelectedUnit(null)} onRoute={() => setPanel("route")} />
          )}

          {panel === null && selectedUnit === null && (
            <FloatingActionButton
              onStartTriage={handleStartTriage}
              chatOpen={false}
              onFocusChat={() => setPanel("chat")}
            />
          )}
          {activeAlert && (
            <AlertPopup
              alert={activeAlert}
              supportUnit={activeAlertSupportUnit}
              onUnit={() => {
                if (activeAlertSupportUnit) {
                  setSelectedUnit(activeAlertSupportUnit);
                  setPanel(null);
                }
              }}
              onAcknowledge={() => {
                const acknowledgedAt = new Date().toISOString();
                setAlerts((history) => history.map((alert) => alert.id === activeAlert.id ? { ...alert, acknowledgedAt } : alert));
                setActiveAlert(null);
              }}
            />
          )}
        </main>
        <Toaster />
      </div>
    </ThemeProvider>
  );
}
