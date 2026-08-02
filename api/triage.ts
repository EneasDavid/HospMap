/// <reference types="node" />
import process from "process";
import { Buffer } from "buffer";
import OpenAI, { toFile } from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import {
  enqueueOutbox,
  executeIdempotent,
  fingerprint,
  IdempotencyConflictError,
} from "./_lib/resilience.js";
import {
  PAM_SALGADINHO_ADDRESS,
  PAM_SALGADINHO_LAT,
  PAM_SALGADINHO_LNG,
  PAM_SALGADINHO_NAME,
  PAM_SALGADINHO_PHONE,
} from "./_lib/pamSalgadinho.js";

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
  lat?: number;
  lng?: number;
  capacity: number;
  currentOccupancy: number;
  specialties: string[];
  vaccines: string[];
  medicines: string[];
  address: string;
  routeTime: string;
  phone?: string;
};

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
const transcriptionModel = cleanEnv(process.env.OPENAI_TRANSCRIPTION_MODEL) || "gpt-4o-mini-transcribe";
const geminiModel = cleanEnv(process.env.GEMINI_TRIAGE_MODEL) || "gemini-1.5-flash";
const aiProvider = (cleanEnv(process.env.AI_PROVIDER) || (process.env.GEMINI_API_KEY ? "gemini" : "openai")).toLowerCase();
const openAICompatibleKey = isGroq
  ? cleanEnv(process.env.GROQ_API_KEY) || cleanEnv(process.env.OPENAI_API_KEY)
  : cleanEnv(process.env.OPENAI_API_KEY) || cleanEnv(process.env.GROQ_API_KEY);
const keyFormatError = isGroq && openAICompatibleKey && !openAICompatibleKey.startsWith("gsk_");
const shouldLogAiError = (error: any) =>
  ![401, 404, 429].includes(Number(error?.status)) &&
  !["invalid_api_key", "model_not_found"].includes(String(error?.code || ""));

type TriageResult = {
  summary: string;
  possibleProblem: string;
  riskLevel: "baixo" | "moderado" | "alto" | "emergencia";
  woundSeverity: "nenhuma" | "leve" | "moderada" | "profunda" | "grave";
  careLevel: "primario" | "secundario" | "terciario";
  redFlags: string[];
  recommendedAction: string;
  recommendedUnitId: string;
  shouldCallSamu: boolean;
  ambulancePhone: string;
  unitPhone?: string;
  routeInstruction: string;
  confidence: number;
  transcription?: string;
};

type UnitKind = "ubs" | "upa" | "hospital" | "helvio" | "pam";

const helvioAutoUnit: HealthUnitInput = {
  id: "helvio-auto",
  name: "Hospital Escola Dr. Hélvio Auto (HEHA/HDT)",
  type: "Hospital",
  status: "normal",
  waitTime: 54,
  lat: -9.6743469,
  lng: -35.7586668,
  capacity: 110,
  currentOccupancy: 68,
  specialties: ["Infectologia", "HDT", "HEHA", "Acidentes por animais peçonhentos", "Emergência"],
  vaccines: [],
  medicines: ["Soro antiofídico", "Antibióticos EV", "Analgesia"],
  address: "R. Dr. Milton Ramires, Trapiche da Barra, Maceió - AL",
  routeTime: "15 min",
  phone: "(82) 3315-6828",
};

const pamSalgadinhoUnit: HealthUnitInput = {
  id: "pam-salgadinho-bloco-i",
  name: `${PAM_SALGADINHO_NAME} - Bloco I`,
  type: "UBS",
  status: "normal",
  waitTime: 28,
  lat: PAM_SALGADINHO_LAT,
  lng: PAM_SALGADINHO_LNG,
  capacity: 90,
  currentOccupancy: 42,
  specialties: ["SAE", "IST", "HIV", "PEP", "PrEP", "Saúde sexual"],
  vaccines: ["Hepatite B", "HPV"],
  medicines: ["PEP", "PrEP", "Testes rápidos"],
  address: PAM_SALGADINHO_ADDRESS,
  routeTime: "14 min",
  phone: PAM_SALGADINHO_PHONE,
};

const normalize = (value = "") =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const isMaceioAlagoas = (municipality?: string, municipalityCode?: string) => {
  if (municipalityCode && normalize(municipalityCode).startsWith("27")) return true;
  return normalize(municipality || "") === "maceio";
};

const ensureReferralUnits = (units: HealthUnitInput[] = [], municipality?: string, municipalityCode?: string) => {
  if (!isMaceioAlagoas(municipality, municipalityCode)) return [...units];
  const hasHelvio = units.some((unit) => normalize(`${unit.id} ${unit.name}`).includes("helvio"));
  const hasPam = units.some((unit) => /pam|salgadinho|bloco i|bloco-i/.test(normalize(`${unit.id} ${unit.name} ${unit.specialties?.join(" ") || ""}`)));
  return [...units, ...(hasHelvio ? [] : [helvioAutoUnit]), ...(hasPam ? [] : [pamSalgadinhoUnit])];
};

const attachRecommendedUnit = (result: TriageResult, units: HealthUnitInput[]) => {
  const recommendedUnit = units.find((unit) => unit.id === result.recommendedUnitId);
  return {
    ...result,
    recommendedUnit,
  };
};

const chooseUnit = (units: HealthUnitInput[], kind: UnitKind) => {
  const normalizedUnitText = (unit: HealthUnitInput) =>
    normalize(`${unit.name} ${unit.type} ${unit.specialties.join(" ")} ${unit.medicines.join(" ")} ${unit.vaccines.join(" ")}`);

  const ordered = [...units].sort((a, b) => {
    const load = (unit: HealthUnitInput) => unit.waitTime + (unit.currentOccupancy / Math.max(unit.capacity, 1)) * 60;
    return load(a) - load(b);
  });

  if (kind === "helvio") {
    return (
      ordered.find((unit) => /helvio|heha|hdt/.test(normalizedUnitText(unit))) ||
      ordered.find((unit) => /antiofidico|peconhento|infectologia/.test(normalizedUnitText(unit))) ||
      ordered.find((unit) => normalize(unit.type).includes("hospital")) ||
      ordered.find((unit) => normalize(unit.type).includes("upa")) ||
      ordered[0]
    );
  }

  if (kind === "pam") {
    return (
      ordered.find((unit) => /pam|salgadinho|bloco i|bloco-i/.test(normalizedUnitText(unit))) ||
      ordered.find((unit) => /ist|hiv|pep|prep|saude sexual|sae/.test(normalizedUnitText(unit))) ||
      ordered.find((unit) => normalize(unit.type).includes("ubs")) ||
      ordered[0]
    );
  }

  if (kind === "ubs") {
    return ordered.find((unit) => normalize(unit.type).includes("ubs")) || ordered[0];
  }

  if (kind === "upa") {
    return (
      ordered.find((unit) => normalize(unit.type).includes("upa")) ||
      ordered.find((unit) => normalize(unit.type).includes("emergencia")) ||
      ordered.find((unit) => normalize(unit.type).includes("hospital")) ||
      ordered[0]
    );
  }

  return ordered.find((unit) => normalize(unit.type).includes("hospital")) || ordered.find((unit) => normalize(unit.type).includes("upa")) || ordered[0];
};

const visualCareKind = (result: TriageResult, evidence = ""): UnitKind | null => {
  const text = normalize(`${evidence} ${result.summary} ${result.possibleProblem} ${result.redFlags.join(" ")}`);

  if (/sexo|sexual|camisinha|preservativo|sem protecao|transei|transa|relacao|relacao sexual|\bist\b|\bdst\b|\bhiv\b|\baids\b|\bpep\b|\bprep\b|gonorreia|sifilis|clamidia|corrimento genital|ferida genital/.test(text)) {
    return "pam";
  }

  if (/picad|mordid|ferroada|cobra|escorpiao|aranha|lacraia|dengue|zika|chikungunya|malaria|leptospirose|leishmaniose|raiva.*mordid|mordid.*raiva|infectologia|doenca tropical|doenca infecciosa/.test(text)) {
    return "helvio";
  }

  if (result.woundSeverity === "grave" || result.careLevel === "terciario") return "hospital";
  if (result.woundSeverity === "profunda" || result.careLevel === "secundario") return "upa";
  if (result.woundSeverity === "moderada" && result.riskLevel !== "baixo") return "upa";
  if (result.woundSeverity === "leve" || result.careLevel === "primario") return "ubs";

  return null;
};

const alignUnitWithClinicalLevel = (result: TriageResult, units: HealthUnitInput[], evidence = ""): TriageResult => {
  const kind = visualCareKind(result, evidence);
  if (!kind) return result;

  const unit = chooseUnit(units, kind);
  if (!unit || unit.id === result.recommendedUnitId) return result;

  const routeInstructionByKind: Record<UnitKind, string> = {
    ubs: `Siga para ${unit.name} para limpeza, curativo, orientacao e acompanhamento.`,
    upa: `Siga para ${unit.name}; cubra a ferida com pano limpo e evite manipular o local.`,
    hospital: `Siga para ${unit.name} para avaliacao hospitalar e tratamento especializado.`,
    helvio: `Siga para ${unit.name} para avaliacao especializada em infectologia, doencas tropicais ou acidentes com animais.`,
    pam: `Siga para ${unit.name} para orientacao, testes e avaliacao de PEP/PrEP ou IST.`,
  };

  return {
    ...result,
    recommendedUnitId: unit.id,
    unitPhone: unit.phone || result.unitPhone,
    routeInstruction: routeInstructionByKind[kind],
    confidence: Math.max(result.confidence || 0, 0.78),
  };
};

const withRuleOverrides = (result: TriageResult, units: HealthUnitInput[], evidence = ""): TriageResult => {
  const text = normalize(
    `${evidence} ${result.summary} ${result.possibleProblem} ${result.woundSeverity} ${result.careLevel} ${result.redFlags.join(" ")}`,
  );
  const strokeLike =
    /pior dor de cabeca da minha vida|pior dor da minha vida|dor de cabeca explosiva|dor de cabeca subita|cefaleia subita|cefaleia explosiva|avc|derrame|boca torta|fala enrolada|fraqueza em um lado|perda de forca/.test(text);
  const biteLike =
    /picad|mordid|ferroada|cobra|serpente|ofidic|jararaca|cascavel|surucucu|coral|animal peconhento|animal venenoso|escorpiao|escorpião|aranha|lacraia|centopeia|abelha|marimbondo|vespa|mosquito|carrapato/.test(
      text,
    );
  const tropicalLike =
    /doenca tropical|doenca infecciosa|infectologia|dengue|zika|chikungunya|chicungunha|malaria|febre amarela|leptospirose|calazar|leishmaniose|hanseniase|tuberculose|meningite|hepatite|febre alta com manchas|febre persistente|febre e dor no corpo|febre com sangramento/.test(
      text,
    );
  const bittenByAnimalLike = /mordid|mordeu|me morde|cachorr.*mordeu|mordeu.*cachorr|arranhou.*animal|animal.*arranhou/.test(text);
  const dogRabiesLike =
    /mordid.*cachorr|cachorr.*mordid|cao.*mordid|mordid.*cao/.test(text) || (bittenByAnimalLike && /raiva/.test(text));
  // Pergunta informativa (ex.: "qual o ponto de vacina contra a raiva?") nao e uma exposicao em curso:
  // so deve cair aqui quando nao ha relato de mordida/contato com animal.
  const rabiesVaccineInfoLike = /raiva|antirrabic/.test(text) && /vacin|imuniz/.test(text) && !bittenByAnimalLike;
  const tetanusLike =
    /tetano|tétano|pisei.*prego|prego.*pe|prego enferrujado|ferro enferrujado|metal enferrujado|ferida suja|corte sujo|perfurei.*pe|perfuracao.*pe|perfuração.*pe/.test(
      text,
    );
  const sexualExposureLike =
    /sexo|sexual|camisinha|preservativo|sem protecao|transei|transa|relacao sexual|\bist\b|\bdst\b|\bhiv\b|\baids\b|\bpep\b|\bprep\b|gonorreia|sifilis|clamidia|corrimento genital|ferida genital/.test(
      text,
    );
  const deepWoundLike =
    /ferida aberta profunda|ferida profunda|ferimento profundo|corte profundo|corte fundo|laceracao|laceração|ponto|pontos|sutura|sangramento intenso|muito sangue|exposicao de tecido|exposição de tecido|aberta e profunda|aberto profundo/.test(text);
  const lightWoundLike = /arranhao|ferida leve|escoriacao|ralado|curativo simples/.test(text) && !deepWoundLike;

  if (strokeLike) {
    const unit = chooseUnit(units, "upa");
    return {
      ...result,
      summary: "Com base no relato, ha sinal de alerta para AVC ou outra emergencia neurologica.",
      possibleProblem: "O quadro pode sugerir AVC ou outra urgencia neurologica. Isto e triagem, nao diagnostico definitivo.",
      riskLevel: "emergencia",
      woundSeverity: "nenhuma",
      careLevel: "secundario",
      redFlags: ["Pior dor de cabeca da vida", "Risco neurologico", "Piora rapida"],
      recommendedAction: unit
        ? `E recomendado ir imediatamente para ${unit.name}. Pelo risco de AVC, chame o SAMU 192 se houver fraqueza, fala enrolada, confusao, desmaio ou piora rapida.`
        : "E recomendado procurar uma UPA imediatamente. Pelo risco de AVC, chame o SAMU 192 se houver fraqueza, fala enrolada, confusao, desmaio ou piora rapida.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: true,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Va para ${unit.name} apenas se for seguro ir por conta propria; em sinais neurologicos, priorize SAMU 192.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.9),
    };
  }

  if (sexualExposureLike) {
    const unit = chooseUnit(units, "pam");
    return {
      ...result,
      summary: "Com base no relato, ha necessidade de avaliacao para exposicao sexual ou IST.",
      possibleProblem: "Pode haver risco de IST/HIV, e pode ser necessario avaliar PEP, PrEP, testes rapidos e orientacoes de saude sexual.",
      riskLevel: "moderado",
      woundSeverity: "nenhuma",
      careLevel: "primario",
      redFlags: ["Exposicao sexual", "Risco de IST", "Avaliacao de PEP se recente"],
      recommendedAction: unit
        ? `E recomendado procurar ${unit.name} para testes, orientacao e avaliacao de PEP/PrEP ou IST. Se a exposicao foi recente, procure atendimento o quanto antes.`
        : "E recomendado procurar um servico de referencia em IST/testagem (CTA, SAE ou UBS de referencia) para testes, orientacao e avaliacao de PEP/PrEP. Nao localizamos, na base oficial disponivel agora, uma unidade de referencia cadastrada nesta area.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Siga para ${unit.name}; informe quando ocorreu a exposicao e se houve sintomas.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.9),
    };
  }

  if (rabiesVaccineInfoLike) {
    const vaccineCandidates = [...units]
      .filter(
        (unit) =>
          (unit.vaccines && unit.vaccines.length > 0) || /imuniz/.test(normalize(unit.specialties?.join(" ") || "")),
      )
      .sort((a, b) => {
        const load = (unit: HealthUnitInput) => unit.waitTime + (unit.currentOccupancy / Math.max(unit.capacity, 1)) * 60;
        return load(a) - load(b);
      });
    const unit = vaccineCandidates[0];
    return {
      ...result,
      summary: unit
        ? "Busca por ponto de vacinacao, sem relato de mordida ou contato com animal."
        : "Busca por ponto de vacinacao contra raiva, mas nao ha unidade com sala de imunizacao cadastrada na base oficial disponivel agora.",
      possibleProblem:
        "Nao ha relato de exposicao (mordida, arranhao ou contato com animal), entao isto e uma busca informativa, nao uma triagem de emergencia.",
      riskLevel: "baixo",
      woundSeverity: "nenhuma",
      careLevel: "primario",
      redFlags: [],
      recommendedAction: unit
        ? `Na base oficial (CNES), ${unit.name} tem sala de imunizacao cadastrada. O cadastro nao informa qual imunobiologico esta em estoque no momento: ligue antes para confirmar se a vacina antirrabica esta disponivel.`
        : "Nao localizamos, na base oficial disponivel agora, uma unidade com sala de imunizacao cadastrada nesta area. Ligue para a secretaria de saude do seu municipio para confirmar o posto de vacinacao antirrabica mais proximo.",
      recommendedUnitId: unit?.id || "",
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone,
      routeInstruction: unit
        ? `Siga para ${unit.name} e confirme por telefone a disponibilidade da vacina antirrabica antes de sair.`
        : "Nenhuma unidade com sala de imunizacao cadastrada foi encontrada perto de voce na base oficial.",
      confidence: unit ? 0.7 : 0.5,
    };
  }

  if (dogRabiesLike) {
    const unit = chooseUnit(units, "helvio");
    return {
      ...result,
      summary: "Com base no relato, ha mordida de cachorro com risco de raiva e infeccao.",
      possibleProblem: "Mordida de cachorro pode exigir avaliacao para raiva, limpeza adequada, antibiotico e verificacao de vacinas.",
      riskLevel: "alto",
      woundSeverity: "grave",
      careLevel: "terciario",
      redFlags: ["Mordida de cachorro", "Risco de raiva", "Risco de infeccao"],
      recommendedAction: unit
        ? `E recomendado que va para ${unit.name} para avaliacao de risco de raiva e conduta adequada. Se houver sangramento intenso, falta de ar, desmaio ou piora rapida, chame o SAMU 192.`
        : "E recomendado procurar HDT/infectologia para avaliacao de risco de raiva e conduta adequada.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: result.shouldCallSamu,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Siga para ${unit.name}; lave a mordida com agua e sabao se possivel e leve informacoes sobre o animal.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.9),
    };
  }

  if (tetanusLike) {
    const unit = chooseUnit(units, "ubs");
    return {
      ...result,
      summary: "Com base no relato, ha ferimento com risco de tetano que precisa de avaliacao vacinal.",
      possibleProblem: "Ferimento por prego, metal enferrujado ou material sujo pode exigir limpeza, curativo e verificacao da vacina contra tetano.",
      riskLevel: "moderado",
      woundSeverity: result.woundSeverity === "profunda" ? "profunda" : "moderada",
      careLevel: "primario",
      redFlags: ["Risco de tetano", "Ferida perfurante ou suja", "Verificar vacina"],
      recommendedAction: unit
        ? `E recomendado procurar ${unit.name} para limpeza, curativo e avaliacao da vacina contra tetano.`
        : "E recomendado procurar uma UBS/postinho para limpeza, curativo e avaliacao da vacina contra tetano.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Siga para ${unit.name}; lave o local com agua corrente se possivel e nao feche a ferida por conta propria.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.86),
    };
  }

  if (biteLike || tropicalLike) {
    const unit = chooseUnit(units, "helvio");
    const isTropical = tropicalLike && !biteLike;
    return {
      ...result,
      summary: isTropical
        ? "Com base no relato, ha suspeita de doenca tropical ou infecciosa que precisa de avaliacao especializada."
        : "Com base no relato, ha suspeita de picada, mordida ou acidente com animal que precisa de avaliacao especializada.",
      possibleProblem: isTropical
        ? "O quadro pode envolver doenca tropical ou infecciosa, especialmente se houver febre, manchas, sangramento, dor intensa ou piora rapida."
        : "O quadro pode envolver picada, mordida, ferroada ou acidente com animal, com risco de reacao, infeccao ou envenenamento.",
      riskLevel: "alto",
      woundSeverity: "grave",
      careLevel: "terciario",
      redFlags: isTropical
        ? ["Doenca tropical ou infecciosa", "Febre persistente", "Piora rapida"]
        : ["Picada ou mordida", "Dor ou inchaco progressivo", "Risco de infeccao ou envenenamento"],
      recommendedAction: unit
        ? `E recomendado que va para ${unit.name} para avaliacao especializada em infectologia, doencas tropicais ou acidentes com animais. Se houver falta de ar, desmaio, sangramento, sonolencia ou piora rapida, chame o SAMU 192.`
        : "E recomendado procurar atendimento hospitalar com infectologia ou doencas tropicais. Se houver falta de ar, desmaio, sangramento, sonolencia ou piora rapida, chame o SAMU 192.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: result.shouldCallSamu,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit
        ? isTropical
          ? `Siga para ${unit.name}; leve informacoes sobre inicio da febre, manchas, sangramentos, viagens e exposicoes recentes.`
          : `Siga para ${unit.name}; nao tente cortar, sugar ou amarrar o local da picada.`
        : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.88),
    };
  }

  if (deepWoundLike) {
    const unit = chooseUnit(units, "upa");
    return {
      ...result,
      summary: "Com base no relato ou imagem, a ferida pode precisar de fechamento e avaliacao de urgencia.",
      possibleProblem: "O quadro sugere ferida aberta profunda com possivel necessidade de pontos, limpeza adequada e avaliacao de vacina.",
      riskLevel: "moderado",
      woundSeverity: "profunda",
      careLevel: "secundario",
      redFlags: ["Ferida profunda", "Possivel necessidade de pontos", "Risco de infeccao"],
      recommendedAction: unit
        ? `E recomendado que va para ${unit.name} para avaliar necessidade de ponto, limpeza e curativo.`
        : "E recomendado procurar uma UPA para avaliar necessidade de ponto, limpeza e curativo.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Siga para ${unit.name}; cubra a ferida com pano limpo e evite manipular o local.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.82),
    };
  }

  if (lightWoundLike) {
    const unit = chooseUnit(units, "ubs");
    return {
      ...result,
      summary: "Com base no relato ou imagem, parece uma ferida leve compatível com curativo simples.",
      possibleProblem: "O quadro sugere arranhao ou escoriacao leve, mas precisa de avaliacao se houver sujeira, dor, vermelhidao ou risco de tetano.",
      riskLevel: "baixo",
      woundSeverity: "leve",
      careLevel: "primario",
      redFlags: ["Vermelhidao crescente", "Pus", "Febre", "Dor piorando"],
      recommendedAction: unit
        ? `E recomendado ir para ${unit.name} para limpeza, curativo e orientacao de vacina se necessario.`
        : "E recomendado procurar uma UBS ou postinho para limpeza, curativo e orientacao de vacina se necessario.",
      recommendedUnitId: unit?.id || result.recommendedUnitId,
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone || result.unitPhone,
      routeInstruction: unit ? `Siga para ${unit.name}; lave com agua corrente se possivel e mantenha coberto.` : result.routeInstruction,
      confidence: Math.max(result.confidence || 0, 0.8),
    };
  }

  return result;
};

const buildLocalFallback = (units: HealthUnitInput[] = [], text = "", attachments: Attachment[] = [], evidence = ""): TriageResult => {
  const normalized = normalize(`${text}\n${evidence}`);
  const hasImage = attachments.some((item) => item.kind === "image");
  const hasAudio = attachments.some((item) => item.kind === "audio");
  const emergencyWords = ["falta de ar", "desmaio", "convuls", "sangramento", "dor no peito", "acidente", "queimadura", "avc", "infarto"];
  const primaryWords = ["vacina", "receita", "consulta", "pressao", "diabetes", "curativo", "exame"];
  const isEmergency = emergencyWords.some((word) => normalized.includes(word));
  const wantsPrimary = primaryWords.some((word) => normalized.includes(word));
  const hasOnlyImageEvidence = hasImage && !normalized.trim();

  if (hasOnlyImageEvidence) {
    const unit = chooseUnit(units, "ubs");
    return {
      summary: "Imagem recebida para triagem. Se a analise visual externa nao responder, usamos uma recomendacao conservadora.",
      possibleProblem: "A foto sugere uma ferida que precisa de avaliacao presencial para confirmar se e leve ou profunda. Isto e triagem, nao diagnostico definitivo.",
      riskLevel: "baixo",
      woundSeverity: "moderada",
      careLevel: "primario",
      redFlags: ["Ferida profunda", "Sangramento intenso", "Pus", "Febre", "Dor piorando"],
      recommendedAction: unit
        ? `E recomendado ir para ${unit.name} para limpeza, curativo e avaliacao. Se a ferida for profunda, aberta, com sangramento intenso ou precisar de ponto, procure uma UPA.`
        : "E recomendado procurar uma UBS ou postinho para limpeza, curativo e avaliacao. Se a ferida for profunda, aberta, com sangramento intenso ou precisar de ponto, procure uma UPA.",
      recommendedUnitId: unit?.id || "",
      shouldCallSamu: false,
      ambulancePhone: "192",
      unitPhone: unit?.phone,
      routeInstruction: unit ? `Siga para ${unit.name}; se houver profundidade, sangramento importante ou piora, troque para uma UPA.` : "Compare unidades proximas e procure UBS/postinho para curativo.",
      confidence: 0.45,
    };
  }

  const rankedUnits = [...units].sort((a, b) => {
    const score = (unit: HealthUnitInput) => {
      let value = unit.waitTime + (unit.currentOccupancy / Math.max(unit.capacity, 1)) * 60;
      const type = unit.type.toLowerCase();
      const services = `${unit.specialties.join(" ")} ${unit.medicines.join(" ")} ${unit.vaccines.join(" ")}`.toLowerCase();
      if (isEmergency && (type.includes("hospital") || type.includes("upa") || services.includes("urg"))) value -= 90;
      if (hasImage && wantsPrimary && (type.includes("ubs") || services.includes("vacin") || services.includes("enferm"))) value -= 35;
      if (hasAudio && (type.includes("hospital") || type.includes("upa"))) value -= 12;
      if (wantsPrimary && (type.includes("ubs") || services.includes("vacin"))) value -= 70;
      return value;
    };
    return score(a) - score(b);
  });

  const unit = rankedUnits[0];
  const result: TriageResult = {
    summary: `Com base no ${hasImage ? "texto/imagem" : hasAudio ? "texto/audio" : "texto"} enviado, ha uma queixa que precisa de avaliacao presencial.`,
    possibleProblem: isEmergency
      ? "O quadro pode envolver sinais de urgencia, como falta de ar, dor no peito, desmaio ou sangramento."
      : "O quadro informado nao permite diagnostico definitivo, mas sugere necessidade de avaliacao clinica.",
    riskLevel: isEmergency ? "alto" : "moderado",
    woundSeverity: hasImage ? "moderada" : "nenhuma",
    careLevel: isEmergency ? "secundario" : wantsPrimary ? "primario" : "secundario",
    redFlags: isEmergency ? ["Falta de ar", "Dor no peito", "Desmaio", "Sangramento intenso"] : ["Piora rapida", "Dor intensa", "Febre persistente"],
    recommendedAction: isEmergency
      ? "Procure urgencia imediatamente. Se houver risco imediato, acione o SAMU 192."
      : unit
        ? `E recomendado ir para ${unit.name}, pois ela atende ${unit.specialties.join(", ") || unit.type}. Se houver piora rapida ou sintomas graves, acione o SAMU 192.`
        : "Procure a unidade indicada para avaliacao. Se houver piora rapida ou sintomas graves, acione o SAMU 192.",
    recommendedUnitId: unit?.id || "",
    shouldCallSamu: isEmergency,
    ambulancePhone: "192",
    unitPhone: unit?.phone,
    routeInstruction: unit ? `Compare a rota ate ${unit.name} e outras unidades proximas no painel de rotas.` : "Libere sua localizacao para comparar rotas das unidades proximas.",
    confidence: 0.58,
  };

  return withRuleOverrides(result, units, `${text}\n${evidence}`);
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

const createOpenAIClient = () =>
  new OpenAI({
    apiKey: openAICompatibleKey,
    baseURL: openAIBaseUrl || undefined,
  });

const buildSystemInstruction = (responseLanguageName: string) =>
  `Você é um assistente de triagem em saúde pública no Brasil, integrado ao HospMap. Não faça diagnóstico definitivo. Use a IA para reconhecer padrões no texto, áudio e imagem: sintomas, gravidade provável, sinais de alerta, evidências visuais e grau de ferida. Quando houver imagem, analise obrigatoriamente a imagem enviada e descreva no JSON o que é visualmente provável: arranhão/escoriação, ferida superficial, ferida aberta, corte profundo, sangramento, secreção/pus, vermelhidão ao redor, inchaço, queimadura, mordida/picada ou sinais de infecção. Não responda que falta modelo de visão se uma imagem foi anexada; classifique com incerteza quando necessário e ajuste confidence. Classifique feridas em woundSeverity: nenhuma para ausência de ferida; leve para arranhão, ralado, escoriação ou ferida superficial sem abertura profunda; moderada para ferida aberta pequena, vermelhidão importante, secreção leve ou queimadura limitada; profunda para corte aberto/fundo, bordas separadas, possível necessidade de ponto ou tecido exposto; grave para sangramento intenso, necrose, grande área, queimadura extensa, mordida/picada relevante ou sinais sistêmicos. Classifique o nível de atendimento em careLevel: primario para UBS/postinho/curativo simples; secundario para UPA/urgência/pontos/sutura/observação; terciario para hospital especializado/alta complexidade/acidente ofídico/soro/infectologia/doenças tropicais/UTI. Regra de unidade por imagem: woundSeverity leve + careLevel primario deve indicar UBS/postinho; woundSeverity moderada com sinais de infecção, profunda ou careLevel secundario deve indicar UPA; woundSeverity grave ou careLevel terciario deve indicar hospital especializado. A decisão de unidade deve respeitar as unidades fornecidas e o nível de cuidado. Casos de pior dor de cabeça da vida, dor de cabeça súbita/explosiva, AVC, fraqueza em um lado, fala enrolada, confusão, dor no peito, falta de ar, desmaio ou piora rápida devem indicar UPA/emergência e recomendar SAMU 192. Mordida de cachorro/cão com relato de exposição em curso deve preferir Hospital Escola Dr. Hélvio Auto/HDT para avaliação de raiva e infecção, com riskLevel alto. Se a mensagem apenas pergunta onde tomar a vacina/imunização contra raiva, sem relato de mordida, arranhão ou contato recente com animal, isso é uma busca informativa: use riskLevel baixo e careLevel primario, e recomende apenas uma unidade que conste explicitamente nas unidades fornecidas com sala de imunização cadastrada; nunca afirme que uma vacina específica está disponível no momento, pois essa informação não está na base fornecida — instrua o usuário a confirmar por telefone. Ferimento com risco de tétano, como pisar em prego, prego/ferro/metal enferrujado, corte sujo ou ferida perfurante suja, deve indicar UBS/postinho para limpeza, curativo e avaliação vacinal. Sexo sem camisinha, rompimento de preservativo, exposição sexual, risco de IST/HIV, PEP, PrEP, sífilis, gonorreia ou sintomas genitais devem indicar PAM Salgadinho - Bloco I. Qualquer outra picada, mordida ou ferroada, incluindo cobra, escorpião, aranha, lacraia, abelha, marimbondo, mosquito ou carrapato, deve preferir o Hospital Escola Dr. Hélvio Auto. Doenças tropicais ou infecciosas no geral, incluindo dengue, zika, chikungunya, malária, febre amarela, leptospirose, leishmaniose, meningite, hepatite, raiva, febre persistente com manchas ou sangramento, também devem preferir o Hospital Escola Dr. Hélvio Auto. Ferida leve/arranhão/escoriação deve ir para UBS/postinho; ferida profunda/corte fundo/precisa de ponto/sutura/sangramento intenso deve ir para UPA. Responda em ${responseLanguageName}. Responda somente JSON válido com os campos: summary, possibleProblem, riskLevel (baixo|moderado|alto|emergencia), woundSeverity (nenhuma|leve|moderada|profunda|grave), careLevel (primario|secundario|terciario), redFlags array, recommendedAction, recommendedUnitId, shouldCallSamu boolean, ambulancePhone, unitPhone, routeInstruction, confidence number entre 0 e 1.`;

async function executeTriageCommand(request: any, response: any) {
  response.setHeader("Cache-Control", "no-store, max-age=0");

  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed" });
  }

  if (keyFormatError) {
    const triageUnits = ensureReferralUnits(request.body?.units, request.body?.municipality, request.body?.municipalityCode);
    const fallback = buildLocalFallback(triageUnits, request.body?.text, request.body?.attachments);
    return response.status(200).json({
      ...attachRecommendedUnit(fallback, triageUnits),
      summary: "A chave configurada para Groq tem formato inválido. Use uma chave que comece com gsk_. Resultado local de segurança retornado.",
    });
  }

  if (!openAICompatibleKey && !process.env.GEMINI_API_KEY) {
    const triageUnits = ensureReferralUnits(request.body?.units, request.body?.municipality, request.body?.municipalityCode);
    const fallback = buildLocalFallback(triageUnits, request.body?.text, request.body?.attachments);
    return response.status(200).json({
      ...attachRecommendedUnit(fallback, triageUnits),
      summary: "Chave de IA nao configurada. Resultado local de seguranca retornado.",
    });
  }

  try {
    const client = openAICompatibleKey ? createOpenAIClient() : null;

    const {
      text,
      mode,
      attachments = [],
      location,
      units = [],
      language,
      municipality,
      municipalityCode,
    }: {
      text?: string;
      mode?: string;
      attachments?: Attachment[];
      location?: { lat: number; lng: number; accuracy?: number } | null;
      units?: HealthUnitInput[];
      language?: string;
      municipality?: string;
      municipalityCode?: string;
    } = request.body || {};

    const triageUnits = ensureReferralUnits(units, municipality, municipalityCode);

    const supportedLanguages: Record<string, string> = {
      PT: "português",
      EN: "inglês",
      ES: "espanhol",
    };

    const responseLanguage = (language || process.env.OPENAI_CHAT_LANGUAGE || "PT").toString().toUpperCase();
    const responseLanguageName = supportedLanguages[responseLanguage] || supportedLanguages.PT;

    const images = attachments.filter((item) => item.kind === "image").slice(0, 2);
    const audios = attachments.filter((item) => item.kind === "audio").slice(0, 1);
    const audioTranscripts: string[] = [];
    const shouldUseGemini = Boolean(process.env.GEMINI_API_KEY && (aiProvider === "gemini" || images.length > 0 || !openAICompatibleKey));

    for (const audio of audios) {
      if (!client) break;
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

    const evidenceText = [
      `Mensagem do paciente: ${text || "Sem texto informado."}`,
      `Modo escolhido: ${mode || "texto"}.`,
      `Transcrição de áudio: ${audioTranscripts.join("\n") || "Nenhum áudio transcrito."}`,
      `Anexos recebidos: ${images.length} imagem(ns) e ${audios.length} audio(s). Considere obrigatoriamente todos os anexos enviados.`,
      images.length > 0
        ? "Tarefa visual obrigatoria: classifique a imagem em ferida leve, moderada, profunda ou grave e escolha a unidade por esse grau."
        : "Sem imagem para analise visual.",
      `Localização aproximada: ${location ? `${location.lat}, ${location.lng}, precisão ${location.accuracy || "desconhecida"}m` : "não informada"}.`,
      `Unidades disponíveis: ${JSON.stringify(triageUnits)}`,
    ].join("\n\n");

    const fallback = buildLocalFallback(triageUnits, text, attachments, audioTranscripts.join("\n"));
    const instructions = buildSystemInstruction(responseLanguageName);
    let parsed: Partial<TriageResult> = {};

    if (shouldUseGemini) {
      if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

      const gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = gemini.getGenerativeModel({
        model: geminiModel,
        systemInstruction: instructions,
        generationConfig: {
          responseMimeType: "application/json",
        },
      });

      const parts: any[] = [{ text: evidenceText }];
      for (const item of [...images, ...audios]) {
        const parsedAttachment = parseDataUrl(item.dataUrl);
        parts.push({
          inlineData: {
            mimeType: item.mimeType || parsedAttachment.mimeType,
            data: parsedAttachment.buffer.toString("base64"),
          },
        });
      }

      const aiResponse = await model.generateContent(parts);
      parsed = safeJson(aiResponse.response.text() || "{}");
    } else {
      if (!client) throw new Error("OPENAI_API_KEY not configured");

      const content: any[] = [
        {
          type: "text",
          text: evidenceText,
        },
      ];

      for (const image of images) {
        content.push({
          type: "image_url",
          image_url: {
            url: image.dataUrl,
          },
        });
      }

      const aiResponse = await client.chat.completions.create({
        model: images.length > 0 ? visionModel : triageModel,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
      });

      parsed = safeJson(aiResponse.choices[0]?.message?.content || "{}");
    }

    const mergedInput = {
      ...fallback,
      ...parsed,
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : fallback.redFlags,
      woundSeverity: ["nenhuma", "leve", "moderada", "profunda", "grave"].includes(String(parsed.woundSeverity))
        ? parsed.woundSeverity
        : fallback.woundSeverity,
      careLevel: ["primario", "secundario", "terciario"].includes(String(parsed.careLevel)) ? parsed.careLevel : fallback.careLevel,
      ambulancePhone: parsed.ambulancePhone || fallback.ambulancePhone,
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : fallback.confidence,
    } as TriageResult;

    const decisionEvidence = `${text || ""}\n${audioTranscripts.join("\n")}\n${images.length > 0 ? "imagem anexada para triagem visual" : ""}`;
    const merged = alignUnitWithClinicalLevel(withRuleOverrides(mergedInput, triageUnits, decisionEvidence), triageUnits, decisionEvidence);

    const safeUnitId = triageUnits.some((unit) => unit.id === merged.recommendedUnitId) ? merged.recommendedUnitId : fallback.recommendedUnitId;
    const recommendedUnit = triageUnits.find((unit) => unit.id === safeUnitId);
    return response.status(200).json({
      ...merged,
      recommendedUnitId: safeUnitId,
      recommendedUnit,
      transcription: audioTranscripts.filter(Boolean).join("\n").trim() || undefined,
    });
  } catch (error) {
    if (shouldLogAiError(error)) console.error("triage-api-error", error);
    const authFailed = (error as any)?.status === 401 || (error as any)?.code === "invalid_api_key";
    const modelFailed = (error as any)?.status === 404 || (error as any)?.code === "model_not_found";
    const triageUnits = ensureReferralUnits(request.body?.units, request.body?.municipality, request.body?.municipalityCode);
    const fallback = buildLocalFallback(triageUnits, request.body?.text, request.body?.attachments);
    return response.status(200).json({
      ...attachRecommendedUnit(fallback, triageUnits),
      summary: authFailed
        ? "A chave da IA foi rejeitada pelo provedor. Resultado local de segurança retornado."
        : modelFailed
          ? "O modelo configurado nao existe nesse provedor. Resultado local de segurança retornado."
        : "Não foi possível concluir a análise externa. Resultado local de segurança retornado.",
    });
  }
}

export default async function handler(request: any, response: any) {
  if (request.method !== "POST") return executeTriageCommand(request, response);

  const key = String(request.headers?.["idempotency-key"] || request.headers?.["Idempotency-Key"] || "").trim();
  if (!key) {
    response.setHeader("Idempotency-Status", "not-requested");
    return executeTriageCommand(request, response);
  }
  if (key.length < 16 || key.length > 160) {
    return response.status(400).json({ error: "Idempotency-Key deve conter entre 16 e 160 caracteres" });
  }

  const capture = async () => {
    let status = 200;
    const headers: Record<string, string> = {};
    const capturedResponse = {
      setHeader(name: string, value: unknown) {
        headers[name] = String(value);
        return this;
      },
      status(code: number) {
        status = code;
        return this;
      },
      json(body: unknown) {
        return { status, body, headers };
      },
    };
    const result = await executeTriageCommand(request, capturedResponse);
    const envelope = result && typeof result === "object" && "status" in result
      ? result
      : { status, body: result, headers };
    enqueueOutbox("triage.completed", {
      idempotencyKeyHash: fingerprint(key),
      status: envelope.status,
      riskLevel: String((envelope.body as any)?.riskLevel || "indisponivel"),
      careLevel: String((envelope.body as any)?.careLevel || "indisponivel"),
    });
    return envelope;
  };

  try {
    const { result, replayed } = await executeIdempotent(
      `command:triage:${key}`,
      fingerprint(request.body),
      capture,
    );
    Object.entries(result.headers).forEach(([name, value]) => response.setHeader(name, value));
    response.setHeader("Idempotency-Status", replayed ? "replayed" : "created");
    return response.status(result.status).json(result.body);
  } catch (error) {
    if (error instanceof IdempotencyConflictError) {
      return response.status(409).json({ error: error.message });
    }
    throw error;
  }
}
