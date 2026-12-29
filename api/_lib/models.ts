// O Groq desligou estes modelos em julho e agosto de 2026. A variável de ambiente pode ainda apontar
// para um deles; nesse caso, usamos o substituto em vez de falhar em toda pergunta.
const RETIRED = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "llama-4-scout-17b-16e-instruct", "qwen3-32b"];

export const groqTextModel = "openai/gpt-oss-120b";
export const groqVisionModel = "qwen/qwen3.8-27b";

/** Modelo pedido na configuração, ou o padrão do Groq quando ele não existe mais nesse provedor. */
export const groqModel = (requested: string | undefined, fallback: string) =>
  !requested || requested.startsWith("gpt-") || RETIRED.some((name) => requested.endsWith(name)) ? fallback : requested;
