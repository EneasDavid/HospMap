import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Car,
  Camera,
  CheckCircle2,
  FileAudio,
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
}

interface TriageResult {
  summary: string;
  possibleProblem: string;
  riskLevel: "baixo" | "moderado" | "alto" | "emergencia";
  redFlags: string[];
  recommendedAction: string;
  recommendedUnitId: string;
  shouldCallSamu: boolean;
  ambulancePhone?: string;
  unitPhone?: string;
  routeInstruction?: string;
  confidence: number;
}

interface GptHealth {
  status: "checking" | "online" | "offline" | "missing-key";
  message: string;
}

const genericFallbackTriage: TriageResult = {
  summary: "Com base no relato e nos anexos enviados, ha uma queixa que precisa de avaliacao presencial.",
  possibleProblem: "Voce pode estar com um quadro que precisa de avaliacao clinica. Esta e uma hipotese de triagem, nao um diagnostico definitivo.",
  riskLevel: "moderado",
  redFlags: ["Dor intensa", "Falta de ar", "Desmaio", "Piora rapida"],
  recommendedAction: "E recomendado que va para a unidade indicada para avaliar e tratar o quadro. Em falta de ar, desmaio, confusao, dor forte no peito, sangramento intenso ou piora rapida, acione o SAMU 192.",
  recommendedUnitId: "cnes-hge",
  shouldCallSamu: false,
  ambulancePhone: "192",
  unitPhone: undefined,
  routeInstruction: "Compare as rotas das unidades proximas e escolha a opcao indicada pela triagem.",
  confidence: 0.55,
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
}: {
  onClose: () => void;
  onAnalyze: (payload: TriagePayload) => void;
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  gptHealth: GptHealth;
}) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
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
          toast.success("Audio pronto para envio");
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
  const gptStatusClass = {
    checking: "bg-amber-500",
    online: "bg-emerald-500",
    offline: "bg-red-500",
    "missing-key": "bg-slate-400",
  }[gptHealth.status];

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
                GPT {gptHealth.message}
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
          <div className="grid grid-cols-3 gap-2">
            {["PT", "EN", "ES"].map((language) => (
              <Button
                key={language}
                variant="outline"
                className="rounded-2xl"
                onClick={() => setMessage((current) => `${current}${current ? "\n" : ""}Responder em ${language}. `)}
              >
                {language}
              </Button>
            ))}
          </div>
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
            className="min-h-14 w-full resize-none bg-transparent text-base outline-none placeholder:text-muted-foreground"
            placeholder="Pergunte alguma coisa"
          />
          {(attachments.length > 0 || isRecording) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {isRecording && (
                <Badge variant="destructive" className="gap-1.5">
                  <span className="size-2 animate-pulse rounded-full bg-white" />
                  Gravando {recordingSeconds}s
                </Badge>
              )}
              {attachments.map((item) => (
                <Badge key={`${item.kind}-${item.name}`} variant="secondary" className="gap-1.5">
                  {item.kind === "audio" ? <FileAudio className="size-3" /> : <ImagePlus className="size-3" />}
                  {item.name}
                </Badge>
              ))}
              {!cameraAvailable && <span>Se a camera nao abrir, use a galeria.</span>}
            </div>
          )}
          {photoAttachment && (
            <div className="mt-3 rounded-2xl bg-black p-2 dark:bg-white">
              <img src={photoAttachment.dataUrl} alt="Imagem anexada para triagem" className="max-h-36 w-full rounded-2xl object-cover" />
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
          <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => handleFile(event, "image")} />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => handleFile(event, "image")} />
          <Button size="icon" variant="ghost" className="rounded-full" onClick={() => cameraInputRef.current?.click()}><Camera className="size-5" /></Button>
          <Button size="icon" variant="ghost" className="rounded-full" onClick={() => imageInputRef.current?.click()}><ImagePlus className="size-5" /></Button>
          <Button size="icon" variant="ghost" className="rounded-full" onClick={isRecording ? stopRecording : startRecording}>{isRecording ? <Square className="size-5" /> : <Mic className="size-5" />}</Button>
          <div className="flex-1" />
          <Button
            size="icon"
            className="rounded-full bg-[#0a7f3f] text-white hover:bg-[#0a7f3f]/90"
            disabled={!canSend || isRecording}
            onClick={() => {
              if (message.trim()) {
                setMessages((prev) => [...prev, { id: `user-${Date.now()}`, side: "right", text: message }]);
              }
              if (attachments.length > 0) {
                const attachmentText = attachments.map((item) => (item.kind === "audio" ? "Audio gravado" : "Imagem enviada")).join(" + ");
                setMessages((prev) => [...prev, { id: `attachment-${Date.now()}`, side: "right", text: attachmentText }]);
              }
              toast("Analisando...", { icon: "⏳" });
              onAnalyze({ text: message, mode: "auto", attachments });
              setMessage("");
              setAttachments([]);
            }}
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

function AnalysisPanel({ loading, result, onDone }: { loading: boolean; result: TriageResult | null; onDone: () => void }) {
  return (
    <Card className="fixed left-1/2 top-1/2 z-[9999] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] border-2 bg-card/95 p-6 text-center shadow-2xl backdrop-blur">
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-accent/10 shadow-[0_0_40px_rgba(91,77,255,0.28)]">
        <Sparkles className="size-9 animate-pulse text-accent" />
      </div>
      <h2 className="mt-4 text-xl">{loading ? "Análise inteligente em andamento" : "Análise inteligente concluída"}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {result?.summary ?? "Cruzando sintomas, imagem, áudio, área de risco, lotação das unidades e capacidade operacional."}
      </p>
      <div className="mt-5 space-y-3 text-left text-sm">
        <Step done text="Texto, áudio e imagem normalizados pela API" />
        <Step done text="Risco epidemiológico regional verificado" />
        <Step done={!loading} text={result ? `Hipótese de triagem: ${result.possibleProblem}` : "Selecionando unidade responsável"} />
      </div>
      <Progress value={loading ? 78 : 100} className="mt-5 h-2" />
      <Button className="mt-5 w-full rounded-2xl bg-accent hover:bg-accent/90" onClick={onDone} disabled={loading}>
        {loading ? "Aguardando IA..." : "Ver recomendação"}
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
  onRoute,
  onClose,
}: {
  unit: HealthUnit;
  result: TriageResult | null;
  onRoute: () => void;
  onClose: () => void;
}) {
  const triage = result ?? genericFallbackTriage;
  const ambulancePhone = triage.ambulancePhone || "192";
  const unitPhone = triage.unitPhone || unit.phone || "Telefone não informado";
  const routeInstruction =
    triage.routeInstruction ||
    `Para ir por conta própria, siga a rota até ${unit.name}. Tempo estimado: ${unit.routeTime}.`;

  return (
    <Card className="fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]">
      <div className="flex items-start justify-between">
        <Badge className="bg-red-600 text-white hover:bg-red-600">Risco {triage.riskLevel}</Badge>
        <Button size="icon" variant="ghost" className="rounded-full" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <h2 className="mt-3 text-xl leading-tight">Relatorio da IA</h2>
      <p className="mt-1 text-sm text-muted-foreground">{triage.recommendedAction}</p>
      <div className="mt-4 rounded-3xl border bg-background p-4">
        <p className="text-sm text-muted-foreground">Possivel quadro</p>
        <h3 className="text-base">{triage.possibleProblem}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {triage.redFlags.map((flag) => (
            <Badge key={flag} variant="secondary" className="text-xs">{flag}</Badge>
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-3xl border bg-background p-4">
        <p className="text-sm text-muted-foreground">Unidade indicada</p>
        <h3 className="text-lg">{unit.name}</h3>
        <p className="text-sm text-muted-foreground">{unit.specialties.join(" • ")}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Metric label="Espera" value={`${unit.waitTime} min`} />
          <Metric label="Rota" value={unit.routeTime} />
          <Metric label="Cap." value={`${Math.round((unit.currentOccupancy / unit.capacity) * 100)}%`} />
        </div>
      </div>
      <div className="mt-3 rounded-3xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-200">
        <AlertTriangle className="mr-2 inline size-4" />
        {triage.shouldCallSamu ? "Em caso de desmaio, confusão mental, manchas roxas, falta de ar ou piora rápida, ligue para o SAMU 192." : "Procure a unidade indicada e acompanhe sinais de piora."}
      </div>
      <div className="mt-3 grid gap-2">
        <div className="rounded-3xl border bg-background p-3">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-600">
              <Phone className="size-5" />
            </div>
            <div>
              <p className="font-medium">Solicitar ambulância</p>
              <p className="text-sm text-muted-foreground">SAMU: {ambulancePhone}</p>
              <p className="text-sm text-muted-foreground">Unidade: {unitPhone}</p>
            </div>
          </div>
        </div>
        <div className="rounded-3xl border bg-background p-3">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
              <Car className="size-5" />
            </div>
            <div>
              <p className="font-medium">Ir por conta própria</p>
              <p className="text-sm text-muted-foreground">{routeInstruction}</p>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="destructive" className="rounded-2xl"><Phone className="mr-2 size-4" />Ligar {ambulancePhone}</Button>
        <Button className="rounded-2xl bg-accent hover:bg-accent/90" onClick={onRoute}><Navigation className="mr-2 size-4" />Ver rota</Button>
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
  const [panel, setPanel] = useState<Panel>(null);
  const [triageMode, setTriageMode] = useState<TriageMode>("text");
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
  const recommendedUnit = useMemo(() => allUnits.find((unit) => unit.id === recommendedUnitId) ?? allUnits[0] ?? healthUnits[0], [allUnits, recommendedUnitId]);
  const routeUnit = panel === "route" ? (selectedUnit ?? recommendedUnit) : null;

  const applyUnits = (units: HealthUnit[]) => {
    const healthOnly = units.filter((unit) => String(unit.type) !== "Farmácia");
    setAllUnits(healthOnly.length > 0 ? healthOnly : units);
    const nextUnits = healthOnly.length > 0 ? healthOnly : units;
    if (nextUnits.length > 0 && !nextUnits.some((unit) => unit.id === recommendedUnitId)) {
      setRecommendedUnitId(nextUnits.find((unit) => unit.type === "Hospital")?.id ?? nextUnits[0].id);
    }
  };

  useEffect(() => {
    let active = true;

    fetch("/api/gpt-health")
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        const status = data.configured === false ? "missing-key" : data.ok ? "online" : "offline";
        setGptHealth({
          status,
          message: data.configured === false ? "sem chave" : data.ok ? "online" : "offline",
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
    toast.success("Triagem iniciada", {
      description: "Texto, áudio, foto e perguntas rápidas disponíveis.",
    });
  };

  const handleAnalyze = async (payload: TriagePayload) => {
    setPanel("analysis");
    setTriageLoading(true);
    setTriageResult(null);

    try {
      const response = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          location: userLocation,
          units: allUnits.map(({ id, name, type, status, waitTime, capacity, currentOccupancy, specialties, vaccines, medicines, address, routeTime, city, phone }) => ({
            id,
            name,
            type,
            status,
            waitTime,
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
      const nextUnit = allUnits.find((unit) => unit.id === nextResult.recommendedUnitId);
      if (!nextResult.unitPhone && nextUnit?.phone) {
        nextResult.unitPhone = nextUnit.phone;
      }
      setTriageResult(nextResult);
      setRecommendedUnitId(nextResult.recommendedUnitId || allUnits[0]?.id || genericFallbackTriage.recommendedUnitId);
    } catch {
      setTriageResult({ ...genericFallbackTriage, recommendedUnitId: allUnits[0]?.id || genericFallbackTriage.recommendedUnitId });
      setRecommendedUnitId(allUnits[0]?.id || genericFallbackTriage.recommendedUnitId);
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
            units={allUnits}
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
            />
          )}
          {panel === "analysis" && <AnalysisPanel loading={triageLoading} result={triageResult} onDone={() => setPanel("recommendation")} />}
          {panel === "recommendation" && <RecommendationPanel unit={recommendedUnit} result={triageResult} onClose={() => setPanel(null)} onRoute={() => setPanel("route")} />}
          {panel === "route" && (
            <RoutesPanel
              units={allUnits}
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
