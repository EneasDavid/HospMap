/// <reference types="node" />
import process from "process";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";

const cleanEnv = (value?: string) => value?.trim().replace(/^["']|["']$/g, "");
const openAIBaseUrl = cleanEnv(process.env.OPENAI_BASE_URL);
const isGroq = openAIBaseUrl?.includes("api.groq.com");
const groqTextModel = "llama-3.3-70b-versatile";
const groqVisionModel = "llama-4-scout-17b-16e-instruct";
const requestedTriageModel = cleanEnv(process.env.OPENAI_TRIAGE_MODEL);
const requestedVisionModel = cleanEnv(process.env.OPENAI_VISION_MODEL);
const triageModel = isGroq && (!requestedTriageModel || requestedTriageModel.startsWith("gpt-"))
  ? groqTextModel
  : requestedTriageModel || "gpt-4o-mini";
const visionModel = isGroq && (!requestedVisionModel || requestedVisionModel.startsWith("gpt-"))
  ? groqVisionModel
  : requestedVisionModel || groqVisionModel;
const geminiModel = cleanEnv(process.env.GEMINI_TRIAGE_MODEL) || "gemini-1.5-flash";
const aiProvider = (cleanEnv(process.env.AI_PROVIDER) || (process.env.GEMINI_API_KEY ? "gemini" : "openai")).toLowerCase();
const openAICompatibleKey = isGroq
  ? cleanEnv(process.env.GROQ_API_KEY) || cleanEnv(process.env.OPENAI_API_KEY)
  : cleanEnv(process.env.OPENAI_API_KEY) || cleanEnv(process.env.GROQ_API_KEY);
const keyFormatError = isGroq && openAICompatibleKey && !openAICompatibleKey.startsWith("gsk_");

const errorMessage = (error: any) => {
  if (error?.status === 401 || error?.code === "invalid_api_key") return "chave inválida";
  if (error?.status === 404 || error?.code === "model_not_found") return "modelo inválido para o provedor";
  if (error?.status === 429) return "limite da IA atingido";
  if (error?.status >= 500) return "provedor de IA indisponível";
  return "falha na conexão da IA";
};

const shouldLogError = (error: any) =>
  ![401, 404, 429].includes(Number(error?.status)) &&
  !["invalid_api_key", "model_not_found"].includes(String(error?.code || ""));

export default async function handler(request: any, response: any) {
  response.setHeader("Cache-Control", "no-store, max-age=0");

  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed" });
  }

  if (keyFormatError) {
    return response.status(200).json({
      ok: false,
      configured: true,
      model: triageModel,
      visionModel,
      provider: "groq",
      message: "chave Groq deve começar com gsk_",
    });
  }

  if (!openAICompatibleKey && !(aiProvider === "gemini" && process.env.GEMINI_API_KEY)) {
    return response.status(200).json({
      ok: false,
      configured: false,
      model: aiProvider === "gemini" ? geminiModel : triageModel,
      provider: aiProvider,
      message: "AI key not configured",
    });
  }

  try {
    if (aiProvider === "gemini") {
      if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

      const gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = gemini.getGenerativeModel({ model: geminiModel });
      const result = await model.generateContent("Responda apenas OK.");
      const text = result.response.text();

      return response.status(200).json({
        ok: Boolean(text),
        configured: true,
        provider: "gemini",
        model: geminiModel,
        message: text || "No response text",
      });
    }

    const client = new OpenAI({
      apiKey: openAICompatibleKey,
      baseURL: openAIBaseUrl || undefined,
    });
    const result = await client.chat.completions.create({
      model: triageModel,
      messages: [{ role: "user", content: "Responda apenas OK." }],
      max_tokens: 20,
    });
    const text = result.choices[0]?.message?.content || "";

    return response.status(200).json({
      ok: Boolean(text),
      configured: true,
      provider: isGroq ? "groq" : "openai-compatible",
      model: triageModel,
      visionModel,
      message: text || "No response text",
    });
  } catch (error) {
    if (shouldLogError(error)) console.error("gpt-health-error", error);
    return response.status(200).json({
      ok: false,
      configured: true,
      provider: isGroq ? "groq" : aiProvider,
      model: aiProvider === "gemini" ? geminiModel : triageModel,
      visionModel,
      message: errorMessage(error),
    });
  }
}
