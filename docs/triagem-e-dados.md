# Triagem, IA e dados do mapa

## De onde vem o mapa

O mapa visual e interativo fica em `src/app/components/MapView.tsx` e usa Leaflet com os tiles publicos padrao do OpenStreetMap.

As rotas desenhadas no mapa usam OSRM em:

```text
https://router.project-osrm.org/route/v1/driving
```

O botao "Google Maps" abre a rota externa usando coordenadas da unidade e, quando disponivel, a localizacao do usuario.

## De onde vem os dados das unidades de saude

As unidades carregadas no app vêm da API serverless `api/health-units.ts`.

Fluxo:

1. Quando o usuario permite localizacao ou informa cidade, o frontend chama `/api/health-units`.
2. A API consulta o OpenStreetMap via Overpass para buscar hospitais, UBS, postinhos, UPAs e unidades publicas proximas.
3. A API tambem consulta metadados do CNES/DATASUS no Portal de Dados Abertos do SUS para registrar status da fonte governamental.
4. Se a consulta externa falhar ou nao houver resultado, entra uma lista fallback local em `api/health-units.ts`.
5. O mapa tambem tem uma lista local em `src/app/components/MapView.tsx` para manter a interface funcional.

## Qual IA e qual modelo esta usando

A triagem fica em `api/triage.ts`.

Por padrao, o backend usa um provedor compativel com OpenAI:

```env
OPENAI_API_KEY=
OPENAI_BASE_URL=
OPENAI_TRIAGE_MODEL=
OPENAI_TRANSCRIPTION_MODEL=
```

Com Groq, por exemplo:

```env
OPENAI_API_KEY=gsk_...
# ou GROQ_API_KEY=gsk_...
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_TRIAGE_MODEL=llama-3.3-70b-versatile
OPENAI_VISION_MODEL=llama-4-scout-17b-16e-instruct
OPENAI_TRANSCRIPTION_MODEL=whisper-large-v3
AI_PROVIDER=openai
```

Para usar Gemini em texto e imagem, configure:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_TRIAGE_MODEL=gemini-1.5-flash
```

O idioma do chat e uma variavel global do frontend, iniciada por:

```env
VITE_CHAT_LANGUAGE=PT
```

No chat, o seletor de idioma altera essa variavel global em runtime. A mensagem digitada nao recebe texto de idioma; a escolha vai separada no payload da triagem.

## Como audio e foto entram na triagem

Texto, anexos de audio e fotos saem do `ChatPanel` em `src/app/App.tsx` e chegam em `/api/triage`.

Audio:

- Com provedor compativel com OpenAI/Groq, o audio e transcrito usando `OPENAI_TRANSCRIPTION_MODEL`.
- A transcricao entra como evidencia textual para a IA e para as regras locais.

Foto:

- Com Gemini, a imagem e enviada como `inlineData`.
- Com provedor OpenAI-compativel, a imagem e enviada como `image_url` quando o modelo aceitar visao.
- Se o modelo nao aceitar imagem, a API cai no resultado local de seguranca.

## Prevencoes contra alucinacao

A IA nao decide sozinha a unidade final.

O backend aplica estas travas:

1. A IA deve responder JSON com campos fixos.
2. `recommendedUnitId` so e aceito se existir na lista real enviada pelo mapa.
3. Se a IA indicar uma unidade inexistente, o backend troca pela melhor unidade local calculada.
4. Regras deterministicas sobrescrevem casos conhecidos:
   - "pior dor de cabeca da minha vida", AVC, fala enrolada ou fraqueza em um lado: UPA/emergencia e recomendacao de SAMU 192.
   - Picada de cobra: Hospital Escola Dr. Helvio Auto quando presente; caso contrario, hospital/urgencia com capacidade similar.
   - Arranhao ou ferida leve: UBS/postinho para limpeza e curativo.
   - Ferida aberta profunda, corte profundo ou possivel ponto: UPA.
   - Mordida de cachorro/cao com relato de exposicao em curso ("cachorro me mordeu", "fui mordido"): risco alto, Hospital Escola Dr. Helvio Auto/HDT para avaliacao de raiva.
   - Pergunta informativa sobre onde tomar a vacina/imunizacao contra raiva, sem relato de mordida, arranhao ou contato recente com animal: e tratada como busca de ponto de vacinacao, nao como emergencia. O backend filtra as unidades reais recebidas do mapa por `vaccines`/especialidades com sala de imunizacao cadastrada no CNES e recomenda a mais proxima; se nenhuma unidade real atender, a resposta diz explicitamente que a informacao nao foi encontrada na base oficial, em vez de inventar uma unidade. O cadastro do CNES nao informa qual imunobiologico especifico esta em estoque no momento, entao a resposta sempre pede confirmacao por telefone antes de o usuario sair de casa.
5. O texto exibido sempre reforca que e triagem, nao diagnostico definitivo.
6. As unidades fixas de referencia (Hospital Escola Dr. Helvio Auto e PAM Salgadinho - Bloco I) so sao adicionadas automaticamente a lista quando a requisicao informa municipio/codigo IBGE de Maceio-AL (`municipality`/`municipalityCode` no corpo de `/api/triage`, preenchidos pelo frontend a partir do reverse-geocode ja usado nos alertas regionais). Fora de Maceio-AL, a triagem so recomenda unidades reais recebidas no payload.

Assim, a IA serve para reconhecer padroes em texto, audio e imagem; a escolha de atencao primaria, secundaria ou terciaria passa por regras locais e unidades reais do mapa.
