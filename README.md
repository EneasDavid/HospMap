# HospMap

Site mobile-first de triagem inteligente em saúde com mapa de unidades públicas, alertas regionais e recomendação de atendimento.

## Rodar localmente

```bash
npm install
npm run dev
```

Para testar a função serverless `/api/triage` localmente, use:

```bash
npx vercel dev
```

## Build de produção

```bash
npm run build
npm run preview
```

## Variáveis de ambiente

Configure na Vercel e no GitHub Actions:

```bash
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TRIAGE_MODEL=gpt-4o-mini
OPENAI_TRANSCRIPTION_MODEL=gpt-4o-mini-transcribe
AI_PROVIDER=openai
```

Para Groq, mantenha `AI_PROVIDER=openai` e use a URL compativel:

```bash
OPENAI_API_KEY=gsk_...
# ou GROQ_API_KEY=gsk_...
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_TRIAGE_MODEL=llama-3.3-70b-versatile
OPENAI_VISION_MODEL=llama-4-scout-17b-16e-instruct
OPENAI_TRANSCRIPTION_MODEL=whisper-large-v3
```

Para Gemini:

```bash
AI_PROVIDER=gemini
GEMINI_API_KEY=...
GEMINI_TRIAGE_MODEL=gemini-1.5-flash
```

Para definir o idioma de resposta do chat globalmente, use a variável de ambiente do Vite:

```bash
VITE_CHAT_LANGUAGE=PT
```

Para refinar nomes e coordenadas do CNES com o Google Places, configure uma chave exclusivamente no servidor:

```bash
GOOGLE_MAPS_API_KEY=...
```

A chave deve ter acesso somente à Places API (New) e restrições adequadas. Ela nunca deve usar o prefixo `VITE_`. Sem a chave, o sistema continua usando as coordenadas oficiais do CNES.

Os valores suportados são `PT`, `EN` e `ES`. Se não definida, o idioma padrão será `PT`. O seletor no chat altera esse idioma global em runtime e envia a escolha como campo separado da mensagem.

### Fontes de notificações epidemiológicas

O HospMap não acessa notificações individuais nem dados pessoais. Os conectores abaixo devem apontar para endpoints públicos, agregados ou institucionalmente autorizados que retornem JSON:

```bash
ESUS_SINAN_PUBLIC_ALERTS_URL=https://endpoint-autorizado/alertas
SISSGEO_PUBLIC_ALERTS_URL=https://endpoint-autorizado/alertas
ESUS_NOTIFICA_PUBLIC_ALERTS_URL=https://endpoint-autorizado/alertas
# Opcional, caso os endpoints usem o mesmo bearer token:
HEALTH_ALERTS_API_TOKEN=...
```

O backend acrescenta à consulta `codigo_municipio`, `municipio`, `lat` e `lng`. Cada registro precisa conter um identificador estável, título, resumo e data de publicação. Sem um conector autorizado, a fonte aparece como “não configurada” e nenhum alerta artificial é criado.

O SISS-Geo possui ainda uma integração pública nativa: quando `SISSGEO_PUBLIC_ALERTS_URL` não é definida, o backend consulta o mapa aberto oficial e transforma observações públicas do município em avisos informativos. Esses itens são identificados explicitamente como registros de fauna e não como surtos ou doenças confirmadas.

As APIs operacionais do e-SUS Notifica exigem habilitação do gestor e cadastramento de IP. Não coloque credenciais ou dados identificáveis em variáveis expostas ao Vite (`VITE_*`).

## Documentação de triagem e dados

Veja [docs/triagem-e-dados.md](docs/triagem-e-dados.md) para entender de onde vêm os dados do mapa, as unidades de saúde, quais modelos de IA são usados e quais travas reduzem alucinação.

## Deploy na Vercel

1. Importe este repositório/projeto na Vercel.
2. Use as configurações automáticas do Vite ou mantenha:
   - Build Command: `npm run ci`
   - Output Directory: `dist`
3. Adicione as variáveis de ambiente na Vercel para Production, Preview e Development.
4. Publique.

Para Groq online na Vercel, use uma chave real que começa com `gsk_`:

```bash
OPENAI_API_KEY=gsk_...
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_TRIAGE_MODEL=llama-3.3-70b-versatile
OPENAI_VISION_MODEL=llama-4-scout-17b-16e-instruct
OPENAI_TRANSCRIPTION_MODEL=whisper-large-v3
AI_PROVIDER=openai
```

Depois de alterar variáveis na Vercel, faça novo deploy. O `.env` local não é usado automaticamente em produção.

O arquivo `vercel.json` já define o framework Vite, o diretório de saída e fallback para `index.html`.

## Ficha completa do CNES

A rota abaixo consulta sob demanda os serviços públicos usados pela ficha oficial do CNES e agrega identificação, horários, caracterização, atendimentos, infraestrutura, serviços, equipamentos, profissionais, equipes, habilitações e módulos especializados:

```text
/api/cnes-details?cnes=9899294
```

O formato padrão é XML. Para diagnóstico ou integração em JSON:

```text
/api/cnes-details?cnes=9899294&format=json
```

Os resultados são armazenados em cache por uma hora. A consulta detalhada não é executada durante a movimentação do mapa, evitando dezenas de requisições desnecessárias ao portal oficial.

### Payload informativo gerado por IA

A rota abaixo consulta a ficha completa, remove campos vazios, limita listas excessivamente grandes e usa o provedor de IA configurado para criar um resumo estruturado com evidências e limitações:

```text
/api/cnes-insights?cnes=9899294
```

O payload inclui identificação, acesso, horários, perfil assistencial, estrutura, equipes, capacidades cadastradas, orientações antes de ir, inconsistências, módulos indisponíveis e confiança. A IA é instruída a não inferir disponibilidade atual nem expor identificadores pessoais de profissionais.

Opcionalmente, use um modelo diferente do modelo de triagem:

```bash
CNES_ANALYSIS_MODEL=gpt-4o-mini
```

## CI/CD

Os workflows `.github/workflows/ci.yml` e `.github/workflows/ci-cd.yml` rodam `npm ci`, `npm run typecheck` e `npm run build` em pull requests e pushes. O deploy de produção fica com a integração nativa da Vercel conectada ao repositório, evitando dois deploys concorrentes.

## Concorrência e resiliência

O backend separa queries e commands, usa idempotência na triagem, single-flight para impedir cache stampede, stale-while-revalidate e filas internas de outbox/DLQ. A implementação e seus limites em ambiente serverless estão descritos em [docs/arquitetura-resiliencia.md](docs/arquitetura-resiliencia.md).


## Escopo técnico e limites de utilização

O HospMap demonstra integração de fontes de dados públicos, funções serverless, processamento de respostas estruturadas e uma interface mobile-first. É um projeto técnico de apoio informativo: a triagem automatizada não constitui diagnóstico médico, não garante disponibilidade de atendimento e não substitui avaliação de profissionais de saúde. Toda demonstração deve usar exemplos fictícios ou dados não identificáveis, respeitando a finalidade das fontes e a privacidade do usuário.
