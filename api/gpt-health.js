/// <reference types="node" />
import process from "process";
import OpenAI from "openai";
const triageModel = process.env.OPENAI_TRIAGE_MODEL || "gpt-4o-mini";
export default async function handler(request, response) {
    if (request.method !== "GET") {
        response.setHeader("Allow", "GET");
        return response.status(405).json({ error: "Method not allowed" });
    }
    if (!process.env.OPENAI_API_KEY) {
        return response.status(200).json({
            ok: false,
            configured: false,
            model: triageModel,
            message: "OPENAI_API_KEY not configured",
        });
    }
    try {
        const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const result = await client.responses.create({
            model: triageModel,
            input: "Responda apenas OK.",
            max_output_tokens: 8,
        });
        return response.status(200).json({
            ok: Boolean(result.output_text),
            configured: true,
            model: triageModel,
            message: result.output_text || "No response text",
        });
    }
    catch (error) {
        console.error("gpt-health-error", error);
        return response.status(200).json({
            ok: false,
            configured: true,
            model: triageModel,
            message: "GPT connection failed",
        });
    }
}
