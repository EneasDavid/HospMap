// Fonte única de verdade para o complexo PAM Salgadinho (Maceió/AL), usada tanto pela
// triagem (api/triage.ts) quanto pela listagem de unidades (api/health-units.ts), para
// evitar dois registros hardcoded divergentes do mesmo endereço/telefone/blocos.

export const PAM_SALGADINHO_NAME = "PAM Salgadinho";
export const PAM_SALGADINHO_ADDRESS = "Av. do Ferroviário / R. Mizael Domingues, 241, Centro, Maceió - AL";
export const PAM_SALGADINHO_PHONE = "(82) 3312-5290";
export const PAM_SALGADINHO_LAT = -9.6658;
export const PAM_SALGADINHO_LNG = -35.7357;

export const PAM_BLOCKS_SOURCE =
  "https://maceio.al.gov.br/noticias/sms/reformas-e-implantacao-de-programas-marcam-gestao-do-pam-salgadinho";
export const PAM_CURRENT_SOURCE =
  "https://maceio.al.gov.br/noticias/sms/secretario-de-saude-visita-pam-salgadinho-e-destaca-avancos-da-unidade";

export type PamCampusSection = {
  code: string;
  name: string;
  services: string[];
  status: "confirmed" | "not-detailed";
  sourceUrl: string;
};

export const pamSalgadinhoSections: PamCampusSection[] = [
  { code: "A", name: "Especialidades médicas", services: ["Dermatologia", "Angiologia", "Gastroenterologia", "Neurologia", "Eletroneuromiografia"], status: "confirmed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "B", name: "Doenças crônicas — CEDOC", services: ["Diabetes", "Obesidade", "Hipertensão"], status: "confirmed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "C", name: "Saúde da mulher e fisioterapia pélvica", services: ["Ginecologia", "Prevenção e diagnóstico de câncer", "Fisioterapia pélvica", "Apoio em urologia e proctologia"], status: "confirmed", sourceUrl: PAM_CURRENT_SOURCE },
  { code: "D", name: "Oftalmologia", services: ["Glaucoma", "Retina", "Córnea", "Oftalmologia geral e pediátrica"], status: "confirmed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "E", name: "Ambulatório cirúrgico e Centro de Feridas", services: ["Pequenas cirurgias", "Tratamento de feridas crônicas e agudas"], status: "confirmed", sourceUrl: PAM_CURRENT_SOURCE },
  { code: "F", name: "Centro de Especialidades Odontológicas", services: ["Endodontia", "Periodontia", "Prótese", "Odontopediatria", "Estomatologia", "Cirurgia bucomaxilofacial"], status: "confirmed", sourceUrl: "https://maceio.al.gov.br/noticias/sms/pam-salgadinho-oferta-especialidades-odontologicas-e-garante-assistencia-em-saude-bucal-aos-usuarios" },
  { code: "G", name: "Bloco G", services: [], status: "not-detailed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "H", name: "Bloco H", services: [], status: "not-detailed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "I", name: "IST/HIV e Centro de Testagem e Aconselhamento", services: ["HIV e outras IST", "Testes rápidos", "PEP e PrEP", "Odontologia para pacientes acompanhados"], status: "confirmed", sourceUrl: "https://maceio.al.gov.br/noticias/sms/pam-salgadinho-oferta-tratamento-para-infeccoes-sexualmente-transmissiveis" },
  { code: "J", name: "Práticas Integrativas — PICS", services: ["Acupuntura", "Homeopatia", "Reiki", "Quiropraxia", "Psicoterapia", "Ventosaterapia", "Lian gong", "Meditação"], status: "confirmed", sourceUrl: "https://maceio.al.gov.br/noticias/sms/pam-salgadinho-oferta-praticas-integrativas-para-usuarios-do-sus" },
  { code: "K", name: "Bloco K", services: [], status: "not-detailed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "L", name: "Diagnóstico por imagem", services: ["Mamografia", "Tomografia", "Ultrassom", "Ecocardiograma", "MAPA", "Eletrocardiograma"], status: "confirmed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "M", name: "Bloco M", services: [], status: "not-detailed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "N", name: "Bloco N", services: [], status: "not-detailed", sourceUrl: PAM_BLOCKS_SOURCE },
  { code: "O", name: "Programa de Órtese e Prótese", services: ["Cadastro e dispensação de órteses, próteses e meios auxiliares de locomoção"], status: "confirmed", sourceUrl: "https://maceio.al.gov.br/noticias/sms/em-tres-meses-pam-salgadinho-ja-entregou-mais-de-140-cadeiras-de-roda" },
  { code: "P", name: "Especialidades pediátricas", services: ["Alergologia", "Nutrologia", "Endocrinologia", "Gastroenterologia", "Dermatologia", "Nefrologia", "Psicologia", "Ginecologia pediátrica", "Nutrição"], status: "confirmed", sourceUrl: "https://maceio.al.gov.br/noticias/sms/pam-salgadinho-passa-a-contar-com-bloco-exclusivo-para-criancas" },
];

const stripDiacritics = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase();

// Casa "PAM SALGADINHO", "PAM SALGADINHO SEDE", "POLICLINICA SALGADINHO" e variações de
// acentuação/maiúsculas — o CNES já registrou o mesmo complexo sob mais de um nome.
export const matchesPamSalgadinho = (name: string) => {
  const normalized = stripDiacritics(name || "");
  return /\bPAM SALGADINHO\b/.test(normalized) || /\bPOLICLINICA SALGADINHO\b/.test(normalized);
};
