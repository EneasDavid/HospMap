/// <reference types="node" />
import process from "process";
import { Buffer } from "buffer";
import OpenAI, { toFile } from "openai";

type Attachment = {
  kind: "image" | "audio";
  name: string;
  mimeType: string;
  dataUrl: string;
};

type HealthUnitInput = {
  id: string;
  name: string;
  type: string;
  status: string;
  waitTime: number;
  capacity: number;
  currentOccupancy: number;
  specialties: string[];
  vaccines: string[];
  medicines: string[];
  address: string;
  routeTime: string;
  phone?: string;
};

const triageModel = process.env.OPENAI_TRIAGE_MODEL || "gpt-4o-mini";
const transcriptionModel = process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe";

const fallback = {
  summary: "Sintomas com potencial gravidade em área de risco epidemiológico.",
  possibleProblem: "Suspeita de síndrome infecciosa com sinais de alerta para meningite.",
  riskLevel: "alto",
  redFlags: ["Febre alta", "Rigidez na nuca", "Dor de cabeça forte", "Área com alerta ativo"],
  recommendedAction:
    "Procure atendimento de urgência imediatamente. Se houver piora rápida, confusão mental, manchas roxas ou desmaio, acione o SAMU 192.",
  recommendedUnitId: "hge",
  shouldCallSamu: true,
  ambulancePhone: "192",
  unitPhone: "(82) 3315-3200",
  routeInstruction:
    "Se for por conta própria, siga pela rota mais rápida até a emergência indicada e evite dirigir se houver tontura, confusão mental ou piora rápida.",
  confidence: 0.72,
};

const parseDataUrl = (dataUrl: string) => {
  const [meta, base64] = dataUrl.split(",");
  const mimeType = meta?.match(/data:(.*?);base64/)?.[1] || "application/octet-stream";
  return {
    mimeType,
    buffer: Buffer.from(base64 || "", "base64"),
  };
};

const safeJson = (value: string) => {
  const cleaned = value.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  return JSON.parse(cleaned);
};

export default async function handler(request: any, response: any) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.OPENAI_API_KEY) {
    return response.status(200).json({
      ...fallback,
      summary: "OPENAI_API_KEY não configurada. Resultado local de segurança retornado.",
    });
  }

  try {
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const {
      text,
      mode,
      attachments = [],
      location,
      units = [],
    }: {
      text?: string;
      mode?: string;
      attachments?: Attachment[];
      location?: { lat: number; lng: number; accuracy?: number } | null;
      units?: HealthUnitInput[];
    } = request.body || {};

    const images = attachments.filter((item) => item.kind === "image").slice(0, 2);
    const audios = attachments.filter((item) => item.kind === "audio").slice(0, 1);
    const audioTranscripts: string[] = [];

    for (const audio of audios) {
      const parsed = parseDataUrl(audio.dataUrl);
      const file = await toFile(parsed.buffer, audio.name || "audio.webm", {
        type: audio.mimeType || parsed.mimeType,
      });
      const transcription = await client.audio.transcriptions.create({
        model: transcriptionModel,
        file,
      });
      audioTranscripts.push(transcription.text || "");
    }

    const content: any[] = [
      {
        type: "input_text",
        text: [
          `Mensagem do paciente: ${text || "Sem texto informado."}`,
          `Modo escolhido: ${mode || "texto"}.`,
          `Transcrição de áudio: ${audioTranscripts.join("\n") || "Nenhum áudio anexado."}`,
          `Localização aproximada: ${location ? `${location.lat}, ${location.lng}, precisão ${location.accuracy || "desconhecida"}m` : "não informada"}.`,
          `Unidades disponíveis: ${JSON.stringify(units)}`,
        ].join("\n\n"),
      },
    ];

    for (const image of images) {
      content.push({
        type: "input_image",
        image_url: image.dataUrl,
        detail: "auto",
      });
    }

    const aiResponse = await client.responses.create({
      model: triageModel,
      instructions:
        "Você é um assistente de triagem em saúde pública no Brasil, integrado ao HospMap. Não faça diagnóstico definitivo. Analise texto, transcrição de áudio e imagens anexadas para estimar risco, sinais de alerta e unidade de atendimento mais adequada entre as unidades fornecidas, inclusive fora da cidade atual quando for mais adequado. Em sinais graves, recomende SAMU 192. Inclua também telefone para ambulância, telefone da unidade quando existir e orientação de rota caso a pessoa vá por conta própria. Responda somente JSON válido com os campos: summary, possibleProblem, riskLevel (baixo|moderado|alto|emergencia), redFlags array, recommendedAction, recommendedUnitId, shouldCallSamu boolean, ambulancePhone, unitPhone, routeInstruction, confidence number entre 0 e 1.",
      input: [
        {
          role: "user",
          content,
        },
      ],
    });

    const parsed = safeJson(aiResponse.output_text || "{}");
    return response.status(200).json({
      ...fallback,
      ...parsed,
      recommendedUnitId: units.some((unit) => unit.id === parsed.recommendedUnitId)
        ? parsed.recommendedUnitId
        : fallback.recommendedUnitId,
    });
  } catch (error) {
    console.error("triage-api-error", error);
    return response.status(200).json({
      ...fallback,
      summary: "Não foi possível concluir a análise externa. Resultado local de segurança retornado.",
    });
  }
}
