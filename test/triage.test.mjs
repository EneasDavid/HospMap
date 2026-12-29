// A triagem local responde quando a IA falha. Estes casos já saíram errados uma vez.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

for (const key of ["OPENAI_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY", "OPENAI_BASE_URL"]) delete process.env[key];

const load = async (file) => {
  const outfile = join(mkdtempSync(join(tmpdir(), "hospmap-")), "out.mjs");
  await build({
    entryPoints: [file], outfile, bundle: true, platform: "node", format: "esm", logLevel: "error",
    banner: { js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);' },
  });
  return import(pathToFileURL(outfile).href);
};

const { default: handler } = await load("api/triage.ts");
const { groqModel, groqTextModel } = await load("api/_lib/models.ts");

const triage = async (text) => {
  let body;
  const response = { setHeader: () => response, status: () => response, json: (value) => { body = value; return response; }, end: () => response };
  await handler({ method: "POST", headers: {}, body: { text, units: [] } }, response);
  return body;
};

for (const [text, riskLevel, woundSeverity, shouldCallSamu] of [
  ["dor de cabeça leve", "moderado", "nenhuma", false],
  ["resfriado e nariz escorrendo", "moderado", "nenhuma", false],
  ["arranhão no joelho", "baixo", "leve", false],
  ["corte profundo precisa de pontos", "moderado", "profunda", false],
  ["febre persistente e manchas", "alto", "grave", false],
  ["fui mordido por cachorro", "alto", "grave", false],
  ["dor no peito e falta de ar", "alto", "nenhuma", true],
  ["pior dor de cabeça da minha vida", "emergencia", "nenhuma", true],
]) {
  test(text, async () => {
    const result = await triage(text);
    assert.deepEqual([result.riskLevel, result.woundSeverity, result.shouldCallSamu], [riskLevel, woundSeverity, shouldCallSamu]);
  });
}

test("modelo desligado pelo Groq cai no padrão atual", () => {
  assert.equal(groqModel("llama-3.3-70b-versatile", groqTextModel), groqTextModel);
  assert.equal(groqModel("meta-llama/llama-4-scout-17b-16e-instruct", groqTextModel), groqTextModel);
  assert.equal(groqModel("openai/gpt-oss-20b", groqTextModel), "openai/gpt-oss-20b");
});
