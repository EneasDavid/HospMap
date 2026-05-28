import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Car,
  Camera,
  CheckCircle2,
  FileAudio,
  Languages,
  ImagePlus,
  MessageCircle,
  Mic,
  Navigation,
  Phone,
  Send,
  ShieldAlert,
  Signal,
  Sparkles,
  Square,
  Syringe,
  WifiOff,
  X,
} from "lucide-react";
import { ThemeProvider } from "./components/ThemeProvider";
import { FloatingActionButton } from "./components/FloatingActionButton";
import { Header } from "./components/Header";
import { HealthUnit, healthUnits, MapView, UserLocation } from "./components/MapView";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Progress } from "./components/ui/progress";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";

type Panel = "chat" | "analysis" | "recommendation" | "alerts" | "offline" | "route" | null;
type TriageMode = "auto" | "text" | "audio" | "photo" | "quick" | "translate";
type ChatLanguage = "PT" | "EN" | "ES";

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
  if (!response.ok) throw new Error("Falha ao buscar unidades");
  return response.json();
};

const searchPlace = async (query: string) => {
  const response = await fetch(`/api/place-search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error("Falha na busca local");
  const data = await response.json();
  return data.places?.[0] as { label: string; lat: number; lng: number } | undefined;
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
  const destination = `${unit.lat},${unit.lng}`;
  const origin = location ? `&origin=${location.lat},${location.lng}` : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${destination}&travelmode=driving`;
};

const triageQuestions = [
  "Quando os sintomas comecaram e o que piora ou melhora?",
  "Ha falta de ar, dor no peito, desmaio, confusao ou sangramento intenso?",
  "Voce enviou foto, audio ou texto suficiente para a IA avaliar o caso?",
];

const alertItems = [
  {
    title: "Sinais de urgencia",
    area: "Sua localidade",
    level: "alto",
    text: "Procure atendimento imediato se houver falta de ar, dor forte no peito, desmaio, confusao, sangramento intenso ou piora rapida.",
  },
  {
    title: "Vacinação de rotina disponível",
    area: "Unidades basicas proximas",
    level: "vacina",
    text: "Confira a unidade basica mais proxima e leve documento, cartao SUS e caderneta de vacinacao.",
  },
];

function UnitBottomSheet({
  unit,
  onClose,
  onRoute,
}: {
  unit: HealthUnit;
  onClose: () => void;
  onRoute: () => void;
}) {
  const occupancyPct = Math.round((unit.currentOccupancy / unit.capacity) * 100);
  return (
    <Card className="fixed inset-x-3 bottom-24 z-40 max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-auto md:right-6 md:w-[380px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Badge className="mb-2 bg-[#003B8E] text-white hover:bg-[#003B8E]">{unit.type}</Badge>
          <h2 className="text-lg leading-tight">{unit.name}</h2>
          <p className="text-sm text-muted-foreground">{unit.address}</p>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}>
          <X className="size-5" />
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Metric label="Espera" value={`${unit.waitTime} min`} />
        <Metric label="Ocupação" value={`${Math.round((unit.currentOccupancy / unit.capacity) * 100)}%`} />
        <Metric label="Rota" value={unit.routeTime} />
      </div>
      <Progress
        value={(unit.currentOccupancy / unit.capacity) * 100}
        data-color={occupancyPct >= 85 ? "red" : occupancyPct >= 60 ? "yellow" : "green"}
        className="mt-4 h-2"
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {unit.specialties.map((item) => (
          <Badge key={item} variant="secondary">{item}</Badge>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-2xl bg-muted p-3">
          <p className="font-medium">Vacinas</p>
          <p className="text-muted-foreground">{unit.vaccines.length ? unit.vaccines.join(", ") : "Não aplicável"}</p>
        </div>
        <div className="rounded-2xl bg-muted p-3">
          <p className="font-medium">Medicamentos</p>
          <p className="text-muted-foreground">{unit.medicines.join(", ")}</p>
        </div>
      </div>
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

interface ChatMessage {
  id: string;
  side: "left" | "right";
  text: string;
}

function ChatPanel({
  onClose,
  onAnalyze,
  messages,
  setMessages,
  gptHealth,
  chatLanguage,
  onLanguageChange,
}: {
  onClose: () => void;
  onAnalyze: (payload: TriagePayload) => void;
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  gptHealth: GptHealth;
  chatLanguage: ChatLanguage;
  onLanguageChange: (language: ChatLanguage) => void;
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
    <Card className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[9000] mx-auto flex max-h-[72dvh] max-w-4xl flex-col overflow-hidden rounded-[2rem] border-2 bg-card/98 shadow-2xl backdrop-blur md:inset-x-8 md:bottom-8 md:max-h-[62dvh]">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-full bg-[#075E54] text-white">
            <MessageCircle className="size-5" />
          </div>
          <div>
            <h2 className="text-base">Triagem SUS IA</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5">
                <span className={`size-2 rounded-full ${gptStatusClass}`} />
                {text.assistant} {gptHealth.message}
              </span>
            </div>
          </div>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}>
          <X className="size-5" />
        </Button>
      </div>

      <div className="max-h-[34dvh] space-y-3 overflow-auto bg-[#eef5f1] p-4 dark:bg-[#071019] md:max-h-[28dvh]">
        {messages.map((msg) => (
          <Bubble key={msg.id} side={msg.side}>
            {msg.text}
          </Bubble>
        ))}
        <div className="space-y-3 rounded-3xl border bg-background p-4 shadow-sm">
          <div className="space-y-2">
            {triageQuestions.map((question) => (
              <button
                key={question}
                className="w-full rounded-2xl border bg-background p-3 text-left text-sm shadow-sm"
                onClick={() => setMessage((current) => `${current}${current ? "\n" : ""}${question} `)}
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t p-3">
        <div className="rounded-[1.5rem] border bg-background p-3 shadow-inner dark:bg-[#151515]">
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendCurrentMessage();
              }
            }}
            className="min-h-14 w-full resize-none bg-transparent text-base outline-none placeholder:text-muted-foreground"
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
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border bg-muted/70 px-3 py-2">
            <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Languages className="size-4" />
              <span>Idioma</span>
            </div>
            <div className="inline-flex rounded-full bg-background p-1 shadow-sm" aria-label="Idioma global do chat">
              {(["PT", "EN", "ES"] as ChatLanguage[]).map((language) => (
                <button
                  key={language}
                  type="button"
                  className={`min-w-10 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    chatLanguage === language ? "bg-[#075E54] text-white shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => onLanguageChange(language)}
                >
                  {language.toLowerCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => handleFile(event, "image")} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => handleFile(event, "image")} />
            <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={(event) => handleFile(event, "audio")} />
            <Button size="icon" variant="ghost" className="rounded-full" title="Câmera" onClick={() => cameraInputRef.current?.click()}><Camera className="size-5" /></Button>
            <Button size="icon" variant="ghost" className="rounded-full" title="Imagem" onClick={() => imageInputRef.current?.click()}><ImagePlus className="size-5" /></Button>
            <Button variant="secondary" className="h-10 rounded-full px-3 text-xs" title={text.attachAudio} onClick={() => audioInputRef.current?.click()}>
              <FileAudio className="mr-1.5 size-4" />
              {text.attachAudio}
            </Button>
            <Button variant={isRecording ? "destructive" : "secondary"} className="h-10 rounded-full px-3 text-xs" title={text.recordAudio} onClick={isRecording ? stopRecording : startRecording}>
              {isRecording ? <Square className="mr-1.5 size-4" /> : <Mic className="mr-1.5 size-4" />}
              {isRecording ? text.recording : text.recordAudio}
            </Button>
            <div className="flex-1" />
            <Button
              size="icon"
              className="rounded-full bg-[#0a7f3f] text-white hover:bg-[#0a7f3f]/90"
              disabled={!canSend || isRecording}
              onClick={sendCurrentMessage}
            >
              <Send className="size-4 text-white" />
            </Button>
          </div>
        </div>
      </div>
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
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-accent/10 shadow-[0_0_40px_rgba(91,77,255,0.28)]">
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
  const ambulancePhone = triage.ambulancePhone || "192";
  const unitPhone = triage.unitPhone || unit.phone || text.phoneMissing;
  const defaultRoute = text.defaultRoute(unit);
  const routeInstruction =
    triage.routeInstruction ||
    defaultRoute;

  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]">
      <div className="flex items-start justify-between">
        <Badge className="bg-red-600 text-white hover:bg-red-600">{text.risk} {triage.riskLevel}</Badge>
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

function AlertsPanel({ onClose, onOpenChat }: { onClose: () => void; onOpenChat: () => void }) {
  return (
    <Card className="fixed inset-x-3 top-20 z-[9999] max-h-[calc(100dvh-6rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]">
      <div className="flex items-start justify-between">
        <div>
          <Badge className="mb-2 bg-accent text-white hover:bg-accent">Alertas regionais</Badge>
          <h2 className="text-lg">Epidemiologia e vacinação</h2>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <div className="mt-4 space-y-3">
        {alertItems.map((item) => (
          <div key={item.title} className="rounded-3xl border bg-background p-3">
            <div className="flex gap-3">
              <div className={`grid size-10 shrink-0 place-items-center rounded-full ${item.level === "alto" ? "bg-red-500/15 text-red-600" : item.level === "vacina" ? "bg-[#003B8E]/10 text-[#003B8E] dark:text-blue-200" : "bg-accent/10 text-accent"}`}>
                {item.level === "alto" ? <ShieldAlert className="size-5" /> : item.level === "vacina" ? <Syringe className="size-5" /> : <AlertTriangle className="size-5" />}
              </div>
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.area}</p>
                <p className="mt-1 text-sm">{item.text}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button className="mt-4 w-full rounded-2xl bg-primary hover:bg-primary/90" onClick={onOpenChat}>
        Iniciar triagem a partir do alerta
      </Button>
    </Card>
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
  const routeUnits = [...units]
    .sort((a, b) => {
      if (!userLocation) return a.waitTime - b.waitTime;
      return distanceKm(userLocation, a) - distanceKm(userLocation, b);
    })
    .slice(0, 20);
  const selectedRouteUnit = selectedUnitId ? units.find((unit) => unit.id === selectedUnitId) : null;
  const visibleRouteUnits = selectedRouteUnit ? [selectedRouteUnit] : routeUnits;

  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[430px]">
      <div className="flex items-start justify-between">
        <div>
          <Badge className="mb-2 bg-accent text-white hover:bg-accent">Rota ativa</Badge>
          <h2 className="text-lg leading-tight">{selectedRouteUnit ? selectedRouteUnit.name : "Unidades próximas"}</h2>
          <p className="text-sm text-muted-foreground">
            {selectedRouteUnit ? "Rota até a unidade selecionada." : "Compare hospitais, UPAs e UBS carregadas no mapa."}
          </p>
        </div>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <div className="mt-4 space-y-2 text-sm">
        {visibleRouteUnits.map((unit, index) => (
          <div
            key={unit.id}
            className={`rounded-2xl border p-3 transition ${unit.id === selectedUnitId ? "border-accent bg-accent/10" : "bg-background"}`}
          >
            <button className="w-full text-left" onClick={() => onSelectUnit(unit)}>
              <div className="flex items-start gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-xs text-white">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{unit.name}</span>
                  <Badge variant="secondary" className="text-xs">{unit.type}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{unit.address}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {userLocation ? `${distanceKm(userLocation, unit).toFixed(1)} km - ` : ""}{unit.routeTime} - espera {unit.waitTime} min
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
      </div>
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
  const [unreadAlerts, setUnreadAlerts] = useState(alertItems.length);
  const [recommendedUnitId, setRecommendedUnitId] = useState("cnes-hge");
  const [allUnits, setAllUnits] = useState<HealthUnit[]>([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationSearchLoading, setLocationSearchLoading] = useState(false);
  const [needsCityPrompt, setNeedsCityPrompt] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: "intro", side: "left", text: "Olá. Sou a IA de triagem do HospMap. Descreva seus sintomas, o que te incomoda ou qualquer informação relevante (ex: 'fui picado por um escorpião', 'febre alta'). Vou analisar e indicar a unidade mais apropriada." },
  ]);
  const mergeRequiredUnits = (units: HealthUnit[]) => {
    const requiredNames = ["helvio auto", "pam salgadinho"];
    const merged = [...units];

    for (const fallbackUnit of healthUnits) {
      const fallbackName = fallbackUnit.name
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
      const isRequired = requiredNames.some((name) => fallbackName.includes(name));
      const alreadyPresent = merged.some((unit) => {
        const unitText = `${unit.id} ${unit.name}`
          .normalize("NFD")
          .replace(/\p{Diacritic}/gu, "")
          .toLowerCase();
        return unit.id === fallbackUnit.id || requiredNames.some((name) => unitText.includes(name));
      });

      if (isRequired && !alreadyPresent) merged.push(fallbackUnit);
    }

    return merged;
  };

  const displayedUnits = mergeRequiredUnits(allUnits.length > 0 ? allUnits : healthUnits);
  const recommendedUnit = useMemo(
    () =>
      triageResult?.recommendedUnit ??
      displayedUnits.find((unit) => unit.id === recommendedUnitId) ??
      displayedUnits[0] ??
      healthUnits[0],
    [displayedUnits, recommendedUnitId, triageResult],
  );
  const routeUnit = panel === "route" ? (selectedUnit ?? recommendedUnit) : null;

  const applyUnits = (units: HealthUnit[]) => {
    const healthOnly = units.filter((unit) => String(unit.type) !== "Farmácia");
    const nextUnits = mergeRequiredUnits(healthOnly.length > 0 ? healthOnly : units);
    setAllUnits(nextUnits);
    if (nextUnits.length > 0 && !nextUnits.some((unit) => unit.id === recommendedUnitId)) {
      setRecommendedUnitId(nextUnits.find((unit) => unit.type === "Hospital")?.id ?? nextUnits[0].id);
    }
  };

  useEffect(() => {
    window.localStorage.setItem("hospmap-chat-language", chatLanguage);
  }, [chatLanguage]);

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
    setUserLocation(location);
    setNeedsCityPrompt(false);
    fetchHealthUnits(location)
      .then((data) => {
        if (!Array.isArray(data.units) || data.units.length === 0) return;
        applyUnits(data.units);
      })
      .catch(() => {
        toast.error("Não foi possível atualizar unidades pela localização", {
          description: "Mantivemos unidades públicas próximas cadastradas.",
        });
      });
  };

  const handleCitySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = locationQuery.trim();
    if (!query) return;

    setLocationSearchLoading(true);
    try {
      const place = await searchPlace(query);
      if (!place) {
        toast.error("Localidade nao encontrada");
        return;
      }

      const nextLocation = { lat: place.lat, lng: place.lng };
      setUserLocation(nextLocation);
      setNeedsCityPrompt(false);
      setSelectedUnit(null);
      const data = await fetchHealthUnits(nextLocation);
      if (Array.isArray(data.units) && data.units.length > 0) {
        applyUnits(data.units);
        toast.success("Unidades locais carregadas", {
          description: place.label,
        });
      } else {
        toast.error("Nenhuma unidade local encontrada", {
          description: "Tente informar a cidade com UF, por exemplo: Recife, PE.",
        });
      }
    } catch {
      toast.error("Não foi possível buscar essa cidade");
    } finally {
      setLocationSearchLoading(false);
    }
  };

  const handleStartTriage = (_mode: TriageMode = "auto") => {
    setTriageMode("auto");
    setSelectedUnit(null);
    setPanel("chat");
  };

  const handleAnalyze = async (payload: TriagePayload) => {
    setPanel("analysis");
    setTriageLoading(true);
    setTriageResult(null);
    const unitsForTriage = displayedUnits;

    try {
      const response = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          language: chatLanguage,
          location: userLocation,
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
        setAllUnits((current) => mergeRequiredUnits([...current, nextResult.recommendedUnit as HealthUnit]));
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
    } catch {
      setTriageResult({ ...genericFallbackTriage, recommendedUnitId: unitsForTriage[0]?.id || genericFallbackTriage.recommendedUnitId });
      setRecommendedUnitId(unitsForTriage[0]?.id || genericFallbackTriage.recommendedUnitId);
      toast.error("Usando recomendação local de segurança", {
        description: "A API de IA não respondeu. Mantivemos o fluxo de urgência.",
      });
    } finally {
      setTriageLoading(false);
    }
  };

  return (
    <ThemeProvider>
      <div className="size-full min-h-dvh overflow-hidden bg-background text-foreground">
        <Header
          onAlertsClick={() => {
            const opening = panel !== "alerts";
            setPanel(opening ? "alerts" : null);
            if (opening) setUnreadAlerts(0);
          }}
          alertCount={unreadAlerts}
        />
        <main className="relative h-[calc(100dvh-4rem)]">
          <MapView
            units={displayedUnits}
            selectedUnitId={selectedUnit?.id}
            showRouteToId={routeUnit?.id}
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

          {needsCityPrompt && !userLocation && (
            <CityPromptPanel
              value={locationQuery}
              loading={locationSearchLoading}
              onChange={setLocationQuery}
              onSubmit={handleCitySubmit}
            />
          )}


          {panel === "alerts" && <AlertsPanel onClose={() => setPanel(null)} onOpenChat={() => handleStartTriage("quick")} />}
          {panel === "offline" && <OfflinePanel onClose={() => setPanel(null)} />}
          {panel === "chat" && (
            <ChatPanel
              onClose={() => setPanel(null)}
              onAnalyze={handleAnalyze}
              messages={chatMessages}
              setMessages={setChatMessages}
              gptHealth={gptHealth}
              chatLanguage={chatLanguage}
              onLanguageChange={setChatLanguage}
            />
          )}
          {panel === "analysis" && <AnalysisPanel loading={triageLoading} result={triageResult} language={chatLanguage} onDone={() => setPanel("recommendation")} />}
          {panel === "recommendation" && <RecommendationPanel unit={recommendedUnit} result={triageResult} language={chatLanguage} onClose={() => setPanel(null)} onRoute={() => setPanel("route")} />}
          {panel === "route" && (
            <RoutesPanel
              units={displayedUnits}
              selectedUnitId={routeUnit?.id}
              userLocation={userLocation}
              onSelectUnit={(unit) => {
                setSelectedUnit(unit);
                setRecommendedUnitId(unit.id);
              }}
              onClose={() => setPanel(null)}
            />
          )}
          {selectedUnit && panel === null && (
            <UnitBottomSheet unit={selectedUnit} onClose={() => setSelectedUnit(null)} onRoute={() => setPanel("route")} />
          )}

          <FloatingActionButton
            onStartTriage={handleStartTriage}
            chatOpen={panel === "chat"}
            onFocusChat={() => setPanel("chat")}
          />
          {/* Global quick-close button to close any open panel or unit sheet */}
          {(panel !== null || selectedUnit !== null) && (
            <Button
              size="icon"
              variant="ghost"
              className="fixed right-3 top-3 z-[10000] rounded-full"
              onClick={() => {
                setPanel(null);
                setSelectedUnit(null);
              }}
            >
              <X className="size-5" />
            </Button>
          )}
        </main>
        <Toaster />
      </div>
    </ThemeProvider>
  );
}
