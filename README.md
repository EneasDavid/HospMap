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
OPENAI_TRIAGE_MODEL=gpt-4o-mini
OPENAI_TRANSCRIPTION_MODEL=gpt-4o-mini-transcribe
```

Para definir o idioma de resposta do chat globalmente, use a variável de ambiente do Vite:

```bash
VITE_CHAT_LANGUAGE=PT
```

Os valores suportados são `PT`, `EN` e `ES`. Se não definida, o idioma padrão será `PT`.

## Deploy na Vercel

1. Importe este repositório/projeto na Vercel.
2. Use as configurações automáticas do Vite ou mantenha:
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. Adicione `OPENAI_API_KEY` nas variáveis de ambiente da Vercel.
4. Publique.

O arquivo `vercel.json` já define o framework Vite, o diretório de saída e fallback para `index.html`.

## CI/CD

O workflow `.github/workflows/ci-cd.yml` roda `npm ci` e `npm run build` em pull requests e pushes. O deploy de produção fica com a integração nativa da Vercel conectada ao repositório, evitando dois deploys concorrentes.
