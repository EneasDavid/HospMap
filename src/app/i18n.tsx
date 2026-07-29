import { useEffect } from "react";

export type AppLanguage = "PT" | "EN" | "ES";

type Translation = { EN: string; ES: string };

const copy: Record<string, Translation> = {
  "Rede SUS verificada": { EN: "Verified SUS network", ES: "Red SUS verificada" },
  "Dados oficiais CNES": { EN: "Official CNES data", ES: "Datos oficiales CNES" },
  "Rede SUS perto de você": { EN: "SUS network near you", ES: "Red SUS cerca de ti" },
  "Onde buscar atendimento?": { EN: "Where can I get care?", ES: "¿Dónde recibir atención?" },
  "Unidades ativas verificadas no cadastro oficial do Ministério da Saúde.": {
    EN: "Active facilities verified in the Ministry of Health official registry.",
    ES: "Unidades activas verificadas en el registro oficial del Ministerio de Salud.",
  },
  "Cidade, UF ou endereço": { EN: "City, state or address", ES: "Ciudad, estado o dirección" },
  "Cidade, endereço ou unidade": { EN: "City, address, or facility", ES: "Ciudad, dirección o unidad" },
  "Todos os níveis": { EN: "All care levels", ES: "Todos los niveles" },
  "Atenção primária": { EN: "Primary care", ES: "Atención primaria" },
  "Atenção secundária": { EN: "Secondary care", ES: "Atención secundaria" },
  "Atenção terciária": { EN: "Tertiary care", ES: "Atención terciaria" },
  "Todos": { EN: "All", ES: "Todos" },
  "Primária": { EN: "Primary", ES: "Primaria" },
  "Secundária": { EN: "Secondary", ES: "Secundaria" },
  "Terciária": { EN: "Tertiary", ES: "Terciaria" },
  "Veja toda a rede SUS encontrada para esta localidade.": {
    EN: "See the entire SUS network found for this location.",
    ES: "Consulta toda la red SUS encontrada en esta localidad.",
  },
  "Primeiro cuidado: consultas básicas, curativos, pressão, pré-natal, vacinação e acompanhamento.": {
    EN: "First care: basic consultations, dressings, blood pressure, prenatal care, vaccination and follow-up.",
    ES: "Primer cuidado: consultas básicas, curaciones, presión arterial, prenatal, vacunación y seguimiento.",
  },
  "Especialistas, exames, policlínicas, CAPS e pronto atendimento. Pode exigir encaminhamento.": {
    EN: "Specialists, tests, polyclinics, CAPS and urgent care. A referral may be required.",
    ES: "Especialistas, exámenes, policlínicas, CAPS y urgencias. Puede requerir derivación.",
  },
  "Hospitais e alta complexidade: cirurgias, internação, UTI e atendimento de casos graves.": {
    EN: "Hospitals and high-complexity care: surgery, hospitalization, ICU and severe cases.",
    ES: "Hospitales y alta complejidad: cirugías, hospitalización, UCI y casos graves.",
  },
  "Identificando sua localidade…": { EN: "Identifying your location…", ES: "Identificando tu ubicación…" },
  "Permita a localização ou busque uma cidade": {
    EN: "Allow location access or search for a city",
    ES: "Permite la ubicación o busca una ciudad",
  },
  "Fonte: CNES / Ministério da Saúde": { EN: "Source: CNES / Ministry of Health", ES: "Fuente: CNES / Ministerio de Salud" },
  "Usar localização real": { EN: "Use current location", ES: "Usar ubicación actual" },
  "Nenhuma unidade carregada": { EN: "No facilities loaded", ES: "No hay unidades cargadas" },
  "Nenhuma unidade em até 500 m": { EN: "No facilities within 500 m", ES: "No hay unidades a menos de 500 m" },
  "Ver unidade mais próxima": { EN: "View nearest facility", ES: "Ver unidad más cercana" },
  "Buscando unidades oficiais…": { EN: "Searching official facilities…", ES: "Buscando unidades oficiales…" },
  "CNES verificado": { EN: "CNES verified", ES: "CNES verificado" },
  "Aberto": { EN: "Open", ES: "Abierto" },
  "Fechado": { EN: "Closed", ES: "Cerrado" },
  "Aberto agora": { EN: "Open now", ES: "Abierto ahora" },
  "Fechado agora": { EN: "Closed now", ES: "Cerrado ahora" },
  "Tipo": { EN: "Type", ES: "Tipo" },
  "Distância": { EN: "Distance", ES: "Distancia" },
  "Unidades neste endereço": { EN: "Facilities at this address", ES: "Unidades en esta dirección" },
  "Blocos internos do complexo": { EN: "Internal blocks in this complex", ES: "Bloques internos del complejo" },
  "Funções exibidas somente quando descritas por fonte oficial.": {
    EN: "Functions are shown only when described by an official source.",
    ES: "Las funciones solo se muestran cuando están descritas por una fuente oficial.",
  },
  "Função não detalhada nas publicações oficiais consultadas.": {
    EN: "Function not detailed in the official publications consulted.",
    ES: "Función no detallada en las publicaciones oficiales consultadas.",
  },
  "Horário": { EN: "Hours", ES: "Horario" },
  "Horário cadastrado no CNES": { EN: "Hours registered with CNES", ES: "Horario registrado en CNES" },
  "Atendimento contínuo (sempre aberto).": { EN: "Continuous service (always open).", ES: "Atención continua (siempre abierto)." },
  "Posição aguardando validação": { EN: "Location awaiting validation", ES: "Ubicación pendiente de validación" },
  "Tipo oficial no CNES:": { EN: "Official CNES type:", ES: "Tipo oficial en CNES:" },
  "Cadastro CNES:": { EN: "CNES record:", ES: "Registro CNES:" },
  "Cadastro atualizado em": { EN: "Record updated on", ES: "Registro actualizado el" },
  "Como acessar": { EN: "How to access", ES: "Cómo acceder" },
  "Antes de ir": { EN: "Before you go", ES: "Antes de ir" },
  "Confirme telefone, horário e forma de acesso antes de sair.": {
    EN: "Confirm the phone number, hours and access requirements before leaving.",
    ES: "Confirma el teléfono, horario y forma de acceso antes de salir.",
  },
  "Confirmações em outros portais oficiais": { EN: "Confirmation in other official portals", ES: "Confirmación en otros portales oficiales" },
  "Resumo da ficha oficial": { EN: "Official record summary", ES: "Resumen de la ficha oficial" },
  "Capacidades cadastradas": { EN: "Registered capabilities", ES: "Capacidades registradas" },
  "Conferir fonte oficial": { EN: "Check official source", ES: "Consultar fuente oficial" },
  "Abrir ficha oficial": { EN: "Open official record", ES: "Abrir ficha oficial" },
  "Navegar até a unidade": { EN: "Navigate to facility", ES: "Navegar hasta la unidad" },
  "Triagem SUS": { EN: "SUS triage", ES: "Triaje SUS" },
  "Idioma da aplicação": { EN: "Application language", ES: "Idioma de la aplicación" },
  "Fechar chat": { EN: "Close chat", ES: "Cerrar chat" },
  "Limpar histórico do chat": { EN: "Clear chat history", ES: "Borrar historial del chat" },
  "Assistente disponível": { EN: "Assistant available", ES: "Asistente disponible" },
  "sem chave": { EN: "no API key", ES: "sin clave API" },
  "verificando": { EN: "checking", ES: "verificando" },
  "online": { EN: "online", ES: "en línea" },
  "offline": { EN: "offline", ES: "sin conexión" },
  "Histórico": { EN: "History", ES: "Historial" },
  "Atendimentos anteriores": { EN: "Previous consultations", ES: "Atenciones anteriores" },
  "Salvos somente neste dispositivo para o seu perfil anônimo.": {
    EN: "Saved only on this device for your anonymous profile.",
    ES: "Guardados solo en este dispositivo para tu perfil anónimo.",
  },
  "Nenhum atendimento salvo": { EN: "No saved consultations", ES: "No hay atenciones guardadas" },
  "Triagem por anexo": { EN: "Triage by attachment", ES: "Triaje por archivo adjunto" },
  "Unidade:": { EN: "Facility:", ES: "Unidad:" },
  "As recomendações aparecerão aqui após uma triagem.": {
    EN: "Recommendations will appear here after triage.",
    ES: "Las recomendaciones aparecerán aquí después del triaje.",
  },
  "Perguntas para completar o relato": { EN: "Questions to complete your report", ES: "Preguntas para completar tu relato" },
  "Quando os sintomas comecaram e o que piora ou melhora?": {
    EN: "When did the symptoms start, and what makes them better or worse?",
    ES: "¿Cuándo comenzaron los síntomas y qué los mejora o empeora?",
  },
  "Ha falta de ar, dor no peito, desmaio, confusao ou sangramento intenso?": {
    EN: "Is there shortness of breath, chest pain, fainting, confusion or heavy bleeding?",
    ES: "¿Hay falta de aire, dolor de pecho, desmayo, confusión o sangrado intenso?",
  },
  "Voce enviou foto, audio ou texto suficiente para a IA avaliar o caso?": {
    EN: "Have you provided enough photos, audio or text for the AI to assess the case?",
    ES: "¿Enviaste suficientes fotos, audio o texto para que la IA evalúe el caso?",
  },
  "Olá. Sou a IA de triagem do HospMap. Descreva seus sintomas, o que te incomoda ou qualquer informação relevante (ex: 'fui picado por um escorpião', 'febre alta'). Vou analisar e indicar a unidade mais apropriada.": {
    EN: "Hello. I am HospMap's triage AI. Describe your symptoms, what is bothering you, or any relevant information (for example, 'I was stung by a scorpion' or 'high fever'). I will assess it and recommend the most appropriate facility.",
    ES: "Hola. Soy la IA de triaje de HospMap. Describe tus síntomas, lo que te molesta o cualquier información relevante (por ejemplo, 'me picó un escorpión' o 'fiebre alta'). Lo analizaré y recomendaré la unidad más adecuada.",
  },
  "Câmera": { EN: "Camera", ES: "Cámara" },
  "Imagem": { EN: "Image", ES: "Imagen" },
  "Gravar": { EN: "Record", ES: "Grabar" },
  "Áudio": { EN: "Audio", ES: "Audio" },
  "Chat aberto": { EN: "Chat open", ES: "Chat abierto" },
  "Chat Auto": { EN: "Auto Chat", ES: "Chat Auto" },
  "Conversar por Texto": { EN: "Chat by text", ES: "Conversar por texto" },
  "Gravar Áudio": { EN: "Record audio", ES: "Grabar audio" },
  "Enviar Foto": { EN: "Send photo", ES: "Enviar foto" },
  "Perguntas Rápidas": { EN: "Quick questions", ES: "Preguntas rápidas" },
  "Tradução Multilíngue": { EN: "Multilingual translation", ES: "Traducción multilingüe" },
  "Histórico por localidade": { EN: "History by location", ES: "Historial por localidad" },
  "Notificações oficiais": { EN: "Official notifications", ES: "Notificaciones oficiales" },
  "Mantidas para todas as localidades consultadas neste dispositivo.": {
    EN: "Kept for every location searched on this device.",
    ES: "Guardadas para todas las localidades consultadas en este dispositivo.",
  },
  "Unidade de suporte": { EN: "Support facility", ES: "Unidad de apoyo" },
  "Fonte oficial": { EN: "Official source", ES: "Fuente oficial" },
  "Nenhuma notificação pública recebida": { EN: "No public notifications received", ES: "No se recibieron notificaciones públicas" },
  "Fontes sem conexão institucional não geram alertas no HospMap.": {
    EN: "Sources without an institutional connection do not generate HospMap alerts.",
    ES: "Las fuentes sin conexión institucional no generan alertas en HospMap.",
  },
  "Anterior": { EN: "Previous", ES: "Anterior" },
  "Próxima": { EN: "Next", ES: "Siguiente" },
  "Unidade que pode dar suporte": { EN: "Facility that can provide support", ES: "Unidad que puede brindar apoyo" },
  "Ver registro na fonte oficial": { EN: "View record at official source", ES: "Ver registro en la fuente oficial" },
  "Este aviso permanecerá aberto até sua confirmação.": {
    EN: "This notice will remain open until you acknowledge it.",
    ES: "Este aviso permanecerá abierto hasta que lo confirmes.",
  },
  "Estou ciente disso": { EN: "I understand", ES: "Entendido" },
  "Modo offline": { EN: "Offline mode", ES: "Modo sin conexión" },
  "Qual cidade você está?": { EN: "Which city are you in?", ES: "¿En qué ciudad estás?" },
  "Rota ativa": { EN: "Active route", ES: "Ruta activa" },
  "Rota até a unidade selecionada.": { EN: "Route to the selected facility.", ES: "Ruta hasta la unidad seleccionada." },
  "Unidades próximas": { EN: "Nearby facilities", ES: "Unidades cercanas" },
  "Hospitais e urgências": { EN: "Hospitals and emergency care", ES: "Hospitales y urgencias" },
  "Unidades mais próximas": { EN: "Nearest facilities", ES: "Unidades más cercanas" },
  "Toque no nome para localizar no mapa": { EN: "Tap a name to locate it on the map", ES: "Toca un nombre para ubicarlo en el mapa" },
  "Veículos oficiais de atendimento": { EN: "Official response vehicles", ES: "Vehículos oficiales de atención" },
  "Veículo de resposta móvel": { EN: "Mobile response vehicle", ES: "Vehículo de respuesta móvil" },
  "Google Maps": { EN: "Google Maps", ES: "Google Maps" },
  "Nenhuma unidade corresponde à busca.": { EN: "No facility matches your search.", ES: "Ninguna unidad coincide con la búsqueda." },
  "Atendimento em saude": { EN: "Health care", ES: "Atención de salud" },
  "Sua localização aproximada": { EN: "Your approximate location", ES: "Tu ubicación aproximada" },
  "Ver toda a rede de atendimento": { EN: "View the entire care network", ES: "Ver toda la red de atención" },
  "Ver toda a rede": { EN: "View entire network", ES: "Ver toda la red" },
  "Solicitando localização...": { EN: "Requesting location...", ES: "Solicitando ubicación..." },
  "Tente atualizar sua localização ou pesquisar novamente pelo endereço, cidade e UF.": {
    EN: "Try updating your location or searching again by address, city and state.",
    ES: "Intenta actualizar tu ubicación o buscar nuevamente por dirección, ciudad y estado.",
  },
  "Especializada": { EN: "Specialized", ES: "Especializada" },
  "Hospital": { EN: "Hospital", ES: "Hospital" },
  "Farmácia": { EN: "Pharmacy", ES: "Farmacia" },
  "Segunda-Feira": { EN: "Monday", ES: "Lunes" },
  "Terça-Feira": { EN: "Tuesday", ES: "Martes" },
  "Quarta-Feira": { EN: "Wednesday", ES: "Miércoles" },
  "Quinta-Feira": { EN: "Thursday", ES: "Jueves" },
  "Sexta-Feira": { EN: "Friday", ES: "Viernes" },
  "Sábado": { EN: "Saturday", ES: "Sábado" },
  "Domingo": { EN: "Sunday", ES: "Domingo" },
  "Hoje": { EN: "Today", ES: "Hoy" },
  "24 horas": { EN: "24 hours", ES: "24 horas" },
  "não informado": { EN: "not available", ES: "no informado" },
  "posição pendente": { EN: "location pending", ES: "ubicación pendiente" },
  "Não foi possível analisar a ficha completa": { EN: "Could not analyze the full record", ES: "No fue posible analizar la ficha completa" },
  "Provedor de IA não configurado": { EN: "AI provider not configured", ES: "Proveedor de IA no configurado" },
  "Não foi possível analisar a ficha completa do CNES": { EN: "Could not analyze the full CNES record", ES: "No fue posible analizar la ficha completa del CNES" },
  "Confira se o provedor de IA está configurado e tente novamente.": {
    EN: "Check whether the AI provider is configured and try again.",
    ES: "Verifica si el proveedor de IA está configurado e intenta de nuevo.",
  },
  "Microfone indisponível neste dispositivo": { EN: "Microphone unavailable on this device", ES: "Micrófono no disponible en este dispositivo" },
  "Não foi possível acessar o microfone": { EN: "Could not access the microphone", ES: "No fue posible acceder al micrófono" },
  "Ainda não temos cobertura nesta área": { EN: "We don't have coverage in this area yet", ES: "Todavía no tenemos cobertura en esta área" },
  "No momento, o HospMap está disponível somente para localidades no Brasil.": {
    EN: "Right now, HospMap is only available for locations in Brazil.",
    ES: "Por ahora, HospMap solo está disponible para localidades en Brasil.",
  },
  "A fonte oficial não respondeu": { EN: "The official source did not respond", ES: "La fuente oficial no respondió" },
  "Nenhum dado estimado ou simulado será exibido.": {
    EN: "No estimated or simulated data will be shown.",
    ES: "No se mostrará ningún dato estimado o simulado.",
  },
  "Unidade oficial localizada": { EN: "Official facility found", ES: "Unidad oficial localizada" },
  "Localidade nao encontrada": { EN: "Location not found", ES: "Localidad no encontrada" },
  "Unidades locais carregadas": { EN: "Local facilities loaded", ES: "Unidades locales cargadas" },
  "Nenhuma unidade local encontrada": { EN: "No local facility found", ES: "No se encontró ninguna unidad local" },
  "Tente informar a cidade com UF, por exemplo: Recife, PE.": {
    EN: "Try including the state, for example: Recife, PE.",
    ES: "Intenta indicar la ciudad con el estado, por ejemplo: Recife, PE.",
  },
  "Não foi possível buscar essa cidade": { EN: "Could not search for that city", ES: "No fue posible buscar esa ciudad" },
  "Usando recomendação local de segurança": { EN: "Using local safety recommendation", ES: "Usando recomendación local de seguridad" },
  "A API de IA não respondeu. Mantivemos o fluxo de urgência.": {
    EN: "The AI API did not respond. We kept the urgent-care flow.",
    ES: "La API de IA no respondió. Mantuvimos el flujo de urgencia.",
  },
  "Localização indisponível": { EN: "Location unavailable", ES: "Ubicación no disponible" },
  "Informe sua cidade para carregarmos unidades públicas locais.": {
    EN: "Tell us your city so we can load local public facilities.",
    ES: "Indica tu ciudad para que carguemos las unidades públicas locales.",
  },
};

const reverseCopy = new Map<string, string>();
Object.entries(copy).forEach(([source, translations]) => {
  reverseCopy.set(source, source);
  reverseCopy.set(translations.EN, source);
  reverseCopy.set(translations.ES, source);
});

const translateDynamic = (source: string, language: AppLanguage) => {
  if (language === "PT") return source;
  const replacements: Array<[RegExp, string, string]> = [
    [/^Página (\d+) de (\d+)$/, "Page $1 of $2", "Página $1 de $2"],
    [/^(\d+) cadastros oficiais no mesmo complexo\.$/, "$1 official records in the same complex.", "$1 registros oficiales en el mismo complejo."],
    [/^(\d+) blocos listados\. Funções exibidas somente quando descritas por fonte oficial\.$/, "$1 blocks listed. Functions are shown only when described by an official source.", "$1 bloques listados. Las funciones solo se muestran cuando están descritas por una fuente oficial."],
    [/^(\d+) unidades oficiais encontradas(\.?)$/, "$1 official facilities found$2", "$1 unidades oficiales encontradas$2"],
    [/^(\d+) recursos móveis cadastrados no CNES$/, "$1 mobile resources registered with CNES", "$1 recursos móviles registrados en CNES"],
    [/^(\d+(?:[.,]\d+)?) km da sua localização$/, "$1 km from your location", "$1 km de tu ubicación"],
    [/^A mais próxima é (.+), a (.+)\.$/, "The nearest is $1, $2 away.", "La más cercana es $1, a $2."],
    [/^Fecha às (\d{1,2}:\d{2})$/, "Closes at $1", "Cierra a las $1"],
  ];
  for (const [pattern, english, spanish] of replacements) {
    if (pattern.test(source)) return source.replace(pattern, language === "EN" ? english : spanish);
  }
  return source;
};

export const translateAppText = (value: string, language: AppLanguage) => {
  const source = reverseCopy.get(value) || value;
  if (language === "PT") return source;
  return copy[source]?.[language] || translateDynamic(source, language);
};

export function ApplicationLanguageBridge({ language }: { language: AppLanguage }) {
  useEffect(() => {
    document.documentElement.lang = language === "PT" ? "pt-BR" : language === "EN" ? "en" : "es";

    const localize = (root: ParentNode) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      nodes.forEach((node) => {
        const raw = node.nodeValue || "";
        const trimmed = raw.trim();
        if (!trimmed) return;
        const translated = translateAppText(trimmed, language);
        if (translated !== trimmed) node.nodeValue = raw.replace(trimmed, translated);
      });

      root.querySelectorAll?.("[placeholder], [title], [aria-label]").forEach((element) => {
        ["placeholder", "title", "aria-label"].forEach((attribute) => {
          const value = element.getAttribute(attribute);
          if (value) element.setAttribute(attribute, translateAppText(value, language));
        });
      });
    };

    localize(document.body);
    let frame = 0;
    const observer = new MutationObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => localize(document.body));
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [language]);

  return null;
}
