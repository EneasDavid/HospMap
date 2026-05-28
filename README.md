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

Os valores suportados são `PT`, `EN` e `ES`. Se não definida, o idioma padrão será `PT`. O seletor no chat altera esse idioma global em runtime e envia a escolha como campo separado da mensagem.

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

## CI/CD

Os workflows `.github/workflows/ci.yml` e `.github/workflows/ci-cd.yml` rodam `npm ci`, `npm run typecheck` e `npm run build` em pull requests e pushes. O deploy de produção fica com a integração nativa da Vercel conectada ao repositório, evitando dois deploys concorrentes.
