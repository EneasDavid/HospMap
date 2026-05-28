# MapHosp SUS

Site mobile-first de triagem inteligente em saúde para Maceió - AL, inspirado no Meu SUS Digital.

## Rodar localmente

```bash
npm install
npm run dev
```

## Build de produção

```bash
npm run build
npm run preview
```

## Deploy na Vercel

1. Importe este repositório/projeto na Vercel.
2. Use as configurações automáticas do Vite ou mantenha:
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. Publique.

O arquivo `vercel.json` já define o framework Vite, o diretório de saída e fallback para `index.html`.
