import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Car, Camera, CheckCircle2, FileAudio, ImagePlus, MessageCircle, Mic, Navigation, Phone, Send, ShieldAlert, Signal, Sparkles, Square, Syringe, WifiOff, X, } from "lucide-react";
import { ThemeProvider } from "./components/ThemeProvider";
import { FloatingActionButton } from "./components/FloatingActionButton";
import { Header } from "./components/Header";
import { healthUnits, MapView } from "./components/MapView";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Progress } from "./components/ui/progress";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";
const genericFallbackTriage = {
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
const fileToAttachment = (file, kind) => new Promise((resolve, reject) => {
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
const fetchHealthUnits = async (location) => {
    if (!location)
        throw new Error("Localização necessária");
    const params = new URLSearchParams({
        city: "all",
        uf: "BR",
        nearby: "true",
    });
    params.set("lat", String(location.lat));
    params.set("lng", String(location.lng));
    const response = await fetch(`/api/health-units?${params.toString()}`);
    if (!response.ok)
        throw new Error("Falha ao buscar unidades");
    return response.json();
};
const searchPlace = async (query) => {
    const response = await fetch(`/api/place-search?q=${encodeURIComponent(query)}`);
    if (!response.ok)
        throw new Error("Falha na busca local");
    const data = await response.json();
    return data.places?.[0];
};
const distanceKm = (a, b) => {
    const earthRadius = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;
    const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return earthRadius * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};
const googleMapsUrl = (unit, location) => {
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
function UnitBottomSheet({ unit, onClose, onRoute, }) {
    const occupancyPct = Math.round((unit.currentOccupancy / unit.capacity) * 100);
    return (_jsxs(Card, { className: "fixed inset-x-3 bottom-24 z-40 max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-auto md:right-6 md:w-[380px]", children: [_jsxs("div", { className: "flex items-start justify-between gap-3", children: [_jsxs("div", { children: [_jsx(Badge, { className: "mb-2 bg-[#003B8E] text-white hover:bg-[#003B8E]", children: unit.type }), _jsx("h2", { className: "text-lg leading-tight", children: unit.name }), _jsx("p", { className: "text-sm text-muted-foreground", children: unit.address })] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }), _jsxs("div", { className: "mt-4 grid grid-cols-3 gap-2", children: [_jsx(Metric, { label: "Espera", value: `${unit.waitTime} min` }), _jsx(Metric, { label: "Ocupa\u00E7\u00E3o", value: `${Math.round((unit.currentOccupancy / unit.capacity) * 100)}%` }), _jsx(Metric, { label: "Rota", value: unit.routeTime })] }), _jsx(Progress, { value: (unit.currentOccupancy / unit.capacity) * 100, "data-color": occupancyPct >= 85 ? "red" : occupancyPct >= 60 ? "yellow" : "green", className: "mt-4 h-2" }), _jsx("div", { className: "mt-4 flex flex-wrap gap-2", children: unit.specialties.map((item) => (_jsx(Badge, { variant: "secondary", children: item }, item))) }), _jsxs("div", { className: "mt-4 grid grid-cols-2 gap-2 text-sm", children: [_jsxs("div", { className: "rounded-2xl bg-muted p-3", children: [_jsx("p", { className: "font-medium", children: "Vacinas" }), _jsx("p", { className: "text-muted-foreground", children: unit.vaccines.length ? unit.vaccines.join(", ") : "Não aplicável" })] }), _jsxs("div", { className: "rounded-2xl bg-muted p-3", children: [_jsx("p", { className: "font-medium", children: "Medicamentos" }), _jsx("p", { className: "text-muted-foreground", children: unit.medicines.join(", ") })] })] }), _jsxs(Button, { className: "mt-4 w-full rounded-2xl bg-accent shadow-lg shadow-accent/20 hover:bg-accent/90", onClick: onRoute, children: [_jsx(Navigation, { className: "mr-2 size-4" }), "Navegar at\u00E9 a unidade"] })] }));
}
function Metric({ label, value }) {
    return (_jsxs("div", { className: "rounded-2xl bg-muted p-3 text-center", children: [_jsx("p", { className: "text-xs text-muted-foreground", children: label }), _jsx("p", { className: "font-medium text-primary dark:text-white", children: value })] }));
}
function ChatPanel({ onClose, onAnalyze, messages, setMessages, gptHealth, }) {
    const imageInputRef = useRef(null);
    const cameraInputRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const [message, setMessage] = useState("");
    const [attachments, setAttachments] = useState([]);
    const [isRecording, setIsRecording] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [cameraAvailable, setCameraAvailable] = useState(false);
    useEffect(() => {
        setCameraAvailable(Boolean(navigator.mediaDevices?.getUserMedia));
    }, []);
    useEffect(() => {
        if (!isRecording)
            return;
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
    const handleFile = async (event, kind) => {
        const files = Array.from(event.target.files ?? []);
        if (files.length === 0)
            return;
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
                if (event.data.size > 0)
                    audioChunksRef.current.push(event.data);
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
        }
        catch {
            toast.error("Não foi possível acessar o microfone");
        }
    };
    const stopRecording = () => {
        mediaRecorderRef.current?.stop();
    };
    const defaultChatLanguage = (import.meta.env.VITE_CHAT_LANGUAGE || "PT").toUpperCase();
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
    return (_jsxs(Card, { className: "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[9000] mx-auto flex max-h-[72dvh] max-w-4xl flex-col overflow-hidden rounded-[2rem] border-2 bg-card/98 shadow-2xl backdrop-blur md:inset-x-8 md:bottom-8 md:max-h-[62dvh]", children: [_jsxs("div", { className: "flex items-center justify-between border-b px-4 py-3", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "grid size-11 place-items-center rounded-full bg-[#075E54] text-white", children: _jsx(MessageCircle, { className: "size-5" }) }), _jsxs("div", { children: [_jsx("h2", { className: "text-base", children: "Triagem SUS IA" }), _jsx("div", { className: "flex flex-wrap items-center gap-2 text-xs text-muted-foreground", children: _jsxs("span", { className: "inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5", children: [_jsx("span", { className: `size-2 rounded-full ${gptStatusClass}` }), "Assistente Virtual  ", gptHealth.message] }) })] })] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }), _jsxs("div", { className: "max-h-[34dvh] space-y-3 overflow-auto bg-[#eef5f1] p-4 dark:bg-[#071019] md:max-h-[28dvh]", children: [messages.map((msg) => (_jsx(Bubble, { side: msg.side, children: msg.text }, msg.id))), _jsx("div", { className: "space-y-3 rounded-3xl border bg-background p-4 shadow-sm", children: _jsx("div", { className: "space-y-2", children: triageQuestions.map((question) => (_jsx("button", { className: "w-full rounded-2xl border bg-background p-3 text-left text-sm shadow-sm", onClick: () => setMessage((current) => `${current}${current ? "\n" : ""}${question} `), children: question }, question))) }) })] }), _jsx("div", { className: "border-t p-3", children: _jsxs("div", { className: "rounded-[1.5rem] border bg-background p-3 shadow-inner dark:bg-[#151515]", children: [_jsx("textarea", { value: message, onChange: (event) => setMessage(event.target.value), className: "min-h-14 w-full resize-none bg-transparent text-base outline-none placeholder:text-muted-foreground", placeholder: "Pergunte alguma coisa" }), (attachments.length > 0 || isRecording) && (_jsxs("div", { className: "mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground", children: [isRecording && (_jsxs(Badge, { variant: "destructive", className: "gap-1.5", children: [_jsx("span", { className: "size-2 animate-pulse rounded-full bg-white" }), "Gravando ", recordingSeconds, "s"] })), attachments.map((item) => (_jsxs(Badge, { variant: "secondary", className: "gap-1.5", children: [item.kind === "audio" ? _jsx(FileAudio, { className: "size-3" }) : _jsx(ImagePlus, { className: "size-3" }), item.name] }, `${item.kind}-${item.name}`))), !cameraAvailable && _jsx("span", { children: "Se a camera nao abrir, use a galeria." })] })), photoAttachment && (_jsx("div", { className: "mt-3 rounded-2xl bg-black p-2 dark:bg-white", children: _jsx("img", { src: photoAttachment.dataUrl, alt: "Imagem anexada para triagem", className: "max-h-36 w-full rounded-2xl object-cover" }) })), _jsxs("div", { className: "mt-3 flex items-center gap-2", children: [_jsx("input", { ref: imageInputRef, type: "file", accept: "image/*", multiple: true, className: "hidden", onChange: (event) => handleFile(event, "image") }), _jsx("input", { ref: cameraInputRef, type: "file", accept: "image/*", capture: "environment", className: "hidden", onChange: (event) => handleFile(event, "image") }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: () => cameraInputRef.current?.click(), children: _jsx(Camera, { className: "size-5" }) }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: () => imageInputRef.current?.click(), children: _jsx(ImagePlus, { className: "size-5" }) }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: isRecording ? stopRecording : startRecording, children: isRecording ? _jsx(Square, { className: "size-5" }) : _jsx(Mic, { className: "size-5" }) }), _jsx("div", { className: "flex-1" }), _jsx(Button, { size: "icon", className: "rounded-full bg-[#0a7f3f] text-white hover:bg-[#0a7f3f]/90", disabled: !canSend || isRecording, onClick: () => {
                                        if (message.trim()) {
                                            setMessages((prev) => [...prev, { id: `user-${Date.now()}`, side: "right", text: message }]);
                                        }
                                        if (attachments.length > 0) {
                                            const attachmentText = attachments.map((item) => (item.kind === "audio" ? "Audio gravado" : "Imagem enviada")).join(" + ");
                                            setMessages((prev) => [...prev, { id: `attachment-${Date.now()}`, side: "right", text: attachmentText }]);
                                        }
                                        toast("Analisando...", { icon: "⏳" });
                                        onAnalyze({ text: message, mode: "auto", attachments, language: defaultChatLanguage });
                                        setMessage("");
                                        setAttachments([]);
                                    }, children: _jsx(Send, { className: "size-4 text-white" }) })] })] }) })] }));
}
function Bubble({ side, children }) {
    return (_jsx("div", { className: `flex ${side === "right" ? "justify-end" : "justify-start"}`, children: _jsx("div", { className: `max-w-[82%] rounded-2xl px-3 py-2 text-sm shadow-sm ${side === "right" ? "bg-[#dcf8c6] text-black" : "bg-background text-foreground"}`, children: children }) }));
}
function AnalysisPanel({ loading, result, onDone }) {
    return (_jsxs(Card, { className: "fixed left-1/2 top-1/2 z-[9999] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] border-2 bg-card/95 p-6 text-center shadow-2xl backdrop-blur", children: [_jsx("div", { className: "mx-auto grid size-20 place-items-center rounded-full bg-accent/10 shadow-[0_0_40px_rgba(91,77,255,0.28)]", children: _jsx(Sparkles, { className: "size-9 animate-pulse text-accent" }) }), _jsx("h2", { className: "mt-4 text-xl", children: loading ? "Análise inteligente em andamento" : "Análise inteligente concluída" }), _jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: result?.summary ?? "Cruzando sintomas, imagem, áudio, área de risco, lotação das unidades e capacidade operacional." }), _jsxs("div", { className: "mt-5 space-y-3 text-left text-sm", children: [_jsx(Step, { done: true, text: "Texto, \u00E1udio e imagem normalizados pela API" }), _jsx(Step, { done: true, text: "Risco epidemiol\u00F3gico regional verificado" }), _jsx(Step, { done: !loading, text: result ? `Hipótese de triagem: ${result.possibleProblem}` : "Selecionando unidade responsável" })] }), _jsx(Progress, { value: loading ? 78 : 100, className: "mt-5 h-2" }), _jsx(Button, { className: "mt-5 w-full rounded-2xl bg-accent hover:bg-accent/90", onClick: onDone, disabled: loading, children: loading ? "Aguardando IA..." : "Ver recomendação" })] }));
}
function Step({ text, done = false }) {
    return (_jsxs("div", { className: "flex items-center gap-2 rounded-2xl bg-muted p-3", children: [done ? _jsx(CheckCircle2, { className: "size-4 text-[#22c55e]" }) : _jsx(Signal, { className: "size-4 animate-pulse text-accent" }), _jsx("span", { children: text })] }));
}
function RecommendationPanel({ unit, result, onRoute, onClose, }) {
    const triage = result ?? genericFallbackTriage;
    const ambulancePhone = triage.ambulancePhone || "192";
    const unitPhone = triage.unitPhone || unit.phone || "Telefone não informado";
    const routeInstruction = triage.routeInstruction ||
        `Para ir por conta própria, siga a rota até ${unit.name}. Tempo estimado: ${unit.routeTime}.`;
    return (_jsxs(Card, { className: "fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]", children: [_jsxs("div", { className: "flex items-start justify-between", children: [_jsxs(Badge, { className: "bg-red-600 text-white hover:bg-red-600", children: ["Risco ", triage.riskLevel] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }), _jsx("h2", { className: "mt-3 text-xl leading-tight", children: "Relatorio da IA" }), _jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: triage.recommendedAction }), _jsxs("div", { className: "mt-4 rounded-3xl border bg-background p-4", children: [_jsx("p", { className: "text-sm text-muted-foreground", children: "Possivel quadro" }), _jsx("h3", { className: "text-base", children: triage.possibleProblem }), _jsx("div", { className: "mt-2 flex flex-wrap gap-1.5", children: triage.redFlags.map((flag) => (_jsx(Badge, { variant: "secondary", className: "text-xs", children: flag }, flag))) })] }), _jsxs("div", { className: "mt-3 rounded-3xl border bg-background p-4", children: [_jsx("p", { className: "text-sm text-muted-foreground", children: "Unidade indicada" }), _jsx("h3", { className: "text-lg", children: unit.name }), _jsx("p", { className: "text-sm text-muted-foreground", children: unit.specialties.join(" • ") }), _jsxs("div", { className: "mt-3 grid grid-cols-3 gap-2", children: [_jsx(Metric, { label: "Espera", value: `${unit.waitTime} min` }), _jsx(Metric, { label: "Rota", value: unit.routeTime }), _jsx(Metric, { label: "Cap.", value: `${Math.round((unit.currentOccupancy / unit.capacity) * 100)}%` })] })] }), _jsxs("div", { className: "mt-3 rounded-3xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-200", children: [_jsx(AlertTriangle, { className: "mr-2 inline size-4" }), triage.shouldCallSamu ? "Em caso de desmaio, confusão mental, manchas roxas, falta de ar ou piora rápida, ligue para o SAMU 192." : "Procure a unidade indicada e acompanhe sinais de piora."] }), _jsxs("div", { className: "mt-3 grid gap-2", children: [_jsx("div", { className: "rounded-3xl border bg-background p-3", children: _jsxs("div", { className: "flex items-start gap-3", children: [_jsx("div", { className: "grid size-10 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-600", children: _jsx(Phone, { className: "size-5" }) }), _jsxs("div", { children: [_jsx("p", { className: "font-medium", children: "Solicitar ambul\u00E2ncia" }), _jsxs("p", { className: "text-sm text-muted-foreground", children: ["SAMU: ", ambulancePhone] }), _jsxs("p", { className: "text-sm text-muted-foreground", children: ["Unidade: ", unitPhone] })] })] }) }), _jsx("div", { className: "rounded-3xl border bg-background p-3", children: _jsxs("div", { className: "flex items-start gap-3", children: [_jsx("div", { className: "grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent", children: _jsx(Car, { className: "size-5" }) }), _jsxs("div", { children: [_jsx("p", { className: "font-medium", children: "Ir por conta pr\u00F3pria" }), _jsx("p", { className: "text-sm text-muted-foreground", children: routeInstruction })] })] }) })] }), _jsxs("div", { className: "mt-4 grid grid-cols-2 gap-2", children: [_jsxs(Button, { variant: "destructive", className: "rounded-2xl", children: [_jsx(Phone, { className: "mr-2 size-4" }), "Ligar ", ambulancePhone] }), _jsxs(Button, { className: "rounded-2xl bg-accent hover:bg-accent/90", onClick: onRoute, children: [_jsx(Navigation, { className: "mr-2 size-4" }), "Ver rota"] })] })] }));
}
function AlertsPanel({ onClose, onOpenChat }) {
    return (_jsxs(Card, { className: "fixed inset-x-3 top-20 z-[9999] max-h-[calc(100dvh-6rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]", children: [_jsxs("div", { className: "flex items-start justify-between", children: [_jsxs("div", { children: [_jsx(Badge, { className: "mb-2 bg-accent text-white hover:bg-accent", children: "Alertas regionais" }), _jsx("h2", { className: "text-lg", children: "Epidemiologia e vacina\u00E7\u00E3o" })] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }), _jsx("div", { className: "mt-4 space-y-3", children: alertItems.map((item) => (_jsx("div", { className: "rounded-3xl border bg-background p-3", children: _jsxs("div", { className: "flex gap-3", children: [_jsx("div", { className: `grid size-10 shrink-0 place-items-center rounded-full ${item.level === "alto" ? "bg-red-500/15 text-red-600" : item.level === "vacina" ? "bg-[#003B8E]/10 text-[#003B8E] dark:text-blue-200" : "bg-accent/10 text-accent"}`, children: item.level === "alto" ? _jsx(ShieldAlert, { className: "size-5" }) : item.level === "vacina" ? _jsx(Syringe, { className: "size-5" }) : _jsx(AlertTriangle, { className: "size-5" }) }), _jsxs("div", { children: [_jsx("p", { className: "font-medium", children: item.title }), _jsx("p", { className: "text-xs text-muted-foreground", children: item.area }), _jsx("p", { className: "mt-1 text-sm", children: item.text })] })] }) }, item.title))) }), _jsx(Button, { className: "mt-4 w-full rounded-2xl bg-primary hover:bg-primary/90", onClick: onOpenChat, children: "Iniciar triagem a partir do alerta" })] }));
}
function OfflinePanel({ onClose }) {
    return (_jsx(Card, { className: "fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[360px]", children: _jsxs("div", { className: "flex items-start justify-between", children: [_jsxs("div", { className: "flex gap-3", children: [_jsx("div", { className: "grid size-11 place-items-center rounded-full bg-muted", children: _jsx(WifiOff, { className: "size-5 text-accent" }) }), _jsxs("div", { children: [_jsx("h2", { className: "text-lg", children: "Modo offline" }), _jsx("p", { className: "text-sm text-muted-foreground", children: "Cart\u00E3o SUS, rotas recentes, unidades salvas e checklist de sinais graves ficam dispon\u00EDveis sem internet." })] })] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }) }));
}
function CityPromptPanel({ value, loading, onChange, onSubmit, }) {
    return (_jsx(Card, { className: "fixed inset-x-3 top-24 z-[9999] rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[390px]", children: _jsxs("div", { className: "flex gap-3", children: [_jsx("div", { className: "grid size-11 shrink-0 place-items-center rounded-full bg-accent/10", children: _jsx(Navigation, { className: "size-5 text-accent" }) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("h2", { className: "text-lg", children: "Qual cidade voc\u00EA est\u00E1?" }), _jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: "Informe sua cidade para rastrear unidades p\u00FAblicas de sa\u00FAde, UBS, postinhos, UPAs e hospitais pr\u00F3ximos." }), _jsxs("form", { className: "mt-4 flex gap-2", onSubmit: onSubmit, children: [_jsx("input", { value: value, onChange: (event) => onChange(event.target.value), className: "min-w-0 flex-1 rounded-2xl border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground", placeholder: "Ex: Recife, PE" }), _jsx(Button, { className: "rounded-2xl", disabled: loading, children: loading ? "Buscando" : "Usar" })] })] })] }) }));
}
function RoutesPanel({ units, selectedUnitId, userLocation, onSelectUnit, onClose, }) {
    const routeUnits = [...units]
        .sort((a, b) => {
        if (!userLocation)
            return a.waitTime - b.waitTime;
        return distanceKm(userLocation, a) - distanceKm(userLocation, b);
    })
        .slice(0, 20);
    const selectedRouteUnit = selectedUnitId ? units.find((unit) => unit.id === selectedUnitId) : null;
    const visibleRouteUnits = selectedRouteUnit ? [selectedRouteUnit] : routeUnits;
    return (_jsxs(Card, { className: "fixed inset-x-3 bottom-24 z-[9999] max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-3xl border-2 bg-card/95 p-4 shadow-2xl backdrop-blur md:left-6 md:right-auto md:w-[430px]", children: [_jsxs("div", { className: "flex items-start justify-between", children: [_jsxs("div", { children: [_jsx(Badge, { className: "mb-2 bg-accent text-white hover:bg-accent", children: "Rota ativa" }), _jsx("h2", { className: "text-lg leading-tight", children: selectedRouteUnit ? selectedRouteUnit.name : "Unidades próximas" }), _jsx("p", { className: "text-sm text-muted-foreground", children: selectedRouteUnit ? "Rota até a unidade selecionada." : "Compare hospitais, UPAs e UBS carregadas no mapa." })] }), _jsx(Button, { size: "icon", variant: "ghost", className: "rounded-full", onClick: onClose, children: _jsx(X, { className: "size-5" }) })] }), _jsx("div", { className: "mt-4 space-y-2 text-sm", children: visibleRouteUnits.map((unit, index) => (_jsxs("div", { className: `rounded-2xl border p-3 transition ${unit.id === selectedUnitId ? "border-accent bg-accent/10" : "bg-background"}`, children: [_jsx("button", { className: "w-full text-left", onClick: () => onSelectUnit(unit), children: _jsxs("div", { className: "flex items-start gap-3", children: [_jsx("span", { className: "grid size-7 shrink-0 place-items-center rounded-full bg-accent text-xs text-white", children: index + 1 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("span", { className: "font-medium", children: unit.name }), _jsx(Badge, { variant: "secondary", className: "text-xs", children: unit.type })] }), _jsx("p", { className: "text-xs text-muted-foreground", children: unit.address }), _jsxs("p", { className: "mt-1 text-xs text-muted-foreground", children: [userLocation ? `${distanceKm(userLocation, unit).toFixed(1)} km - ` : "", unit.routeTime, " - espera ", unit.waitTime, " min"] }), _jsx("p", { className: "mt-1 text-xs", children: unit.specialties.join(", ") || "Atendimento em saude" })] })] }) }), _jsx("div", { className: "mt-3", children: _jsx(Button, { variant: "secondary", className: "w-full rounded-2xl", onClick: () => window.open(googleMapsUrl(unit, userLocation), "_blank", "noopener,noreferrer"), children: "Google Maps" }) })] }, unit.id))) })] }));
}
export default function App() {
    const [panel, setPanel] = useState(null);
    const [triageMode, setTriageMode] = useState("text");
    const [selectedUnit, setSelectedUnit] = useState(null);
    const [userLocation, setUserLocation] = useState(null);
    const [triageResult, setTriageResult] = useState(null);
    const [triageLoading, setTriageLoading] = useState(false);
    const [gptHealth, setGptHealth] = useState({ status: "checking", message: "verificando" });
    const [unreadAlerts, setUnreadAlerts] = useState(alertItems.length);
    const [recommendedUnitId, setRecommendedUnitId] = useState("cnes-hge");
    const [allUnits, setAllUnits] = useState([]);
    const [locationQuery, setLocationQuery] = useState("");
    const [locationSearchLoading, setLocationSearchLoading] = useState(false);
    const [needsCityPrompt, setNeedsCityPrompt] = useState(false);
    const [chatMessages, setChatMessages] = useState([
        { id: "intro", side: "left", text: "Olá. Sou a IA de triagem do HospMap. Descreva seus sintomas, o que te incomoda ou qualquer informação relevante (ex: 'fui picado por um escorpião', 'febre alta'). Vou analisar e indicar a unidade mais apropriada." },
    ]);
    const recommendedUnit = useMemo(() => allUnits.find((unit) => unit.id === recommendedUnitId) ?? allUnits[0] ?? healthUnits[0], [allUnits, recommendedUnitId]);
    const routeUnit = panel === "route" ? (selectedUnit ?? recommendedUnit) : null;
    const applyUnits = (units) => {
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
            if (!active)
                return;
            const status = data.configured === false ? "missing-key" : data.ok ? "online" : "offline";
            setGptHealth({
                status,
                message: data.configured === false ? "sem chave" : data.ok ? "online" : "offline",
            });
        })
            .catch(() => {
            if (active)
                setGptHealth({ status: "offline", message: "offline" });
        });
        return () => {
            active = false;
        };
    }, []);
    const handleLocationChange = (location) => {
        setUserLocation(location);
        setNeedsCityPrompt(false);
        fetchHealthUnits(location)
            .then((data) => {
            if (!Array.isArray(data.units) || data.units.length === 0)
                return;
            applyUnits(data.units);
        })
            .catch(() => {
            toast.error("Não foi possível atualizar unidades pela localização", {
                description: "Mantivemos unidades públicas próximas cadastradas.",
            });
        });
    };
    const handleCitySubmit = async (event) => {
        event.preventDefault();
        const query = locationQuery.trim();
        if (!query)
            return;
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
            }
            else {
                toast.error("Nenhuma unidade local encontrada", {
                    description: "Tente informar a cidade com UF, por exemplo: Recife, PE.",
                });
            }
        }
        catch {
            toast.error("Não foi possível buscar essa cidade");
        }
        finally {
            setLocationSearchLoading(false);
        }
    };
    const handleStartTriage = (_mode = "auto") => {
        setTriageMode("auto");
        setSelectedUnit(null);
        setPanel("chat");
        toast.success("Triagem iniciada", {
            description: "Texto, áudio, foto e perguntas rápidas disponíveis.",
        });
    };
    const handleAnalyze = async (payload) => {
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
            if (!response.ok)
                throw new Error("Falha na triagem por IA");
            const data = await response.json();
            const nextResult = { ...genericFallbackTriage, ...data };
            const nextUnit = allUnits.find((unit) => unit.id === nextResult.recommendedUnitId);
            if (!nextResult.unitPhone && nextUnit?.phone) {
                nextResult.unitPhone = nextUnit.phone;
            }
            setTriageResult(nextResult);
            setRecommendedUnitId(nextResult.recommendedUnitId || allUnits[0]?.id || genericFallbackTriage.recommendedUnitId);
        }
        catch {
            setTriageResult({ ...genericFallbackTriage, recommendedUnitId: allUnits[0]?.id || genericFallbackTriage.recommendedUnitId });
            setRecommendedUnitId(allUnits[0]?.id || genericFallbackTriage.recommendedUnitId);
            toast.error("Usando recomendação local de segurança", {
                description: "A API de IA não respondeu. Mantivemos o fluxo de urgência.",
            });
        }
        finally {
            setTriageLoading(false);
        }
    };
    return (_jsx(ThemeProvider, { children: _jsxs("div", { className: "size-full min-h-dvh overflow-hidden bg-background text-foreground", children: [_jsx(Header, { onAlertsClick: () => {
                        const opening = panel !== "alerts";
                        setPanel(opening ? "alerts" : null);
                        if (opening)
                            setUnreadAlerts(0);
                    }, alertCount: unreadAlerts }), _jsxs("main", { className: "relative h-[calc(100dvh-4rem)]", children: [_jsx(MapView, { units: allUnits, selectedUnitId: selectedUnit?.id, showRouteToId: routeUnit?.id, onLocationChange: handleLocationChange, onLocationError: () => {
                                setNeedsCityPrompt(true);
                                toast.error("Localização indisponível", {
                                    description: "Informe sua cidade para carregarmos unidades públicas locais.",
                                });
                            }, onSelectUnit: (unit) => {
                                setSelectedUnit(unit);
                                setPanel(null);
                            } }), needsCityPrompt && !userLocation && (_jsx(CityPromptPanel, { value: locationQuery, loading: locationSearchLoading, onChange: setLocationQuery, onSubmit: handleCitySubmit })), panel === "alerts" && _jsx(AlertsPanel, { onClose: () => setPanel(null), onOpenChat: () => handleStartTriage("quick") }), panel === "offline" && _jsx(OfflinePanel, { onClose: () => setPanel(null) }), panel === "chat" && (_jsx(ChatPanel, { onClose: () => setPanel(null), onAnalyze: handleAnalyze, messages: chatMessages, setMessages: setChatMessages, gptHealth: gptHealth })), panel === "analysis" && _jsx(AnalysisPanel, { loading: triageLoading, result: triageResult, onDone: () => setPanel("recommendation") }), panel === "recommendation" && _jsx(RecommendationPanel, { unit: recommendedUnit, result: triageResult, onClose: () => setPanel(null), onRoute: () => setPanel("route") }), panel === "route" && (_jsx(RoutesPanel, { units: allUnits, selectedUnitId: routeUnit?.id, userLocation: userLocation, onSelectUnit: (unit) => {
                                setSelectedUnit(unit);
                                setRecommendedUnitId(unit.id);
                            }, onClose: () => setPanel(null) })), selectedUnit && panel === null && (_jsx(UnitBottomSheet, { unit: selectedUnit, onClose: () => setSelectedUnit(null), onRoute: () => setPanel("route") })), _jsx(FloatingActionButton, { onStartTriage: handleStartTriage, chatOpen: panel === "chat", onFocusChat: () => setPanel("chat") }), (panel !== null || selectedUnit !== null) && (_jsx(Button, { size: "icon", variant: "ghost", className: "fixed right-3 top-3 z-[10000] rounded-full", onClick: () => {
                                setPanel(null);
                                setSelectedUnit(null);
                            }, children: _jsx(X, { className: "size-5" }) }))] }), _jsx(Toaster, {})] }) }));
}
