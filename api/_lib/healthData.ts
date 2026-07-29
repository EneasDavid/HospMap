// Fonte única para complexos de saúde (PAM Salgadinho etc.) usada por triage.ts e health-units.ts.
// Estrutura genérica pronta para adicionar UNCISAL, HUPAA, etc. sem novos arquivos.

export type CampusSection = {
  code: string;
  name: string;
  services: string[];
  status: "confirmed" | "not-detailed";
  sourceUrl: string;
};

export type ComplexSite = {
  id: string;
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  sections: CampusSection[];
  matchPattern: (name: string) => boolean;
};

const stripDiacritics = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase();

// PAM Salgadinho — complexo com 16 blocos em Maceió/AL
const PAM_BLOCKS_SOURCE =
  "https://maceio.al.gov.br/noticias/sms/reformas-e-implantacao-de-programas-marcam-gestao-do-pam-salgadinho";
const PAM_CURRENT_SOURCE =
  "https://maceio.al.gov.br/noticias/sms/secretario-de-saude-visita-pam-salgadinho-e-destaca-avancos-da-unidade";

export const PAM_SALGADINHO: ComplexSite = {
  id: "pam-salgadinho",
  name: "PAM Salgadinho",
  address: "Av. do Ferroviário / R. Mizael Domingues, 241, Centro, Maceió - AL",
  phone: "(82) 3312-5290",
  lat: -9.6658,
  lng: -35.7357,
  matchPattern: (name: string) => {
    const normalized = stripDiacritics(name || "");
    return /\bPAM SALGADINHO\b/.test(normalized) || /\bPOLICLINICA SALGADINHO\b/.test(normalized);
  },
  sections: [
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
  ],
};

// Array de complexos registrados — fácil adicionar UNCISAL, HUPAA, etc. sem novos arquivos.
export const COMPLEX_SITES: ComplexSite[] = [PAM_SALGADINHO];

// Buscar um complexo por nome
export const findComplexByName = (name: string): ComplexSite | undefined =>
  COMPLEX_SITES.find((site) => site.matchPattern(name));
