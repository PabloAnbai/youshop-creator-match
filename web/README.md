# YouShop Creator Match (`web/`)

Aplicação Next.js 16 (App Router + TypeScript + Tailwind CSS v4) do MVP **YouShop Creator Match**.

## Scripts disponíveis

```bash
npm install      # instala dependências (@google/genai, next, react, eslint, etc.)
npm test         # executa os testes unitários em lib/*.test.ts via node:test
npm run lint     # valida regras de ESLint e TypeScript do Next.js
npm run build    # gera o build de produção
npm run dev      # inicia servidor local em http://localhost:3000
```

## Variáveis de ambiente (`web/.env.local`)

- `YOUTUBE_API_KEY`: chave server-only de um projeto Google Cloud com YouTube Data API v3 habilitada; necessária para busca real (`/api/creators/search`) e coleta em `/analyze`.
- `GEMINI_API_KEY`: chave server-only da Gemini API (nunca exposta ao navegador). Se ausente ou em rate-limit, `/api/explain` e `/api/analyze/youtube` mantêm os dados reais e ativam automaticamente o fallback determinístico local.
- `GEMINI_MODEL`: modelo padrão `gemini-2.5-flash`.

Copie `web/.env.example` para `.env.local` e preencha as chaves no servidor. Quando `GEMINI_API_KEY` está ativa, a rota de análise envia uma amostra limitada de comentários públicos anonimizados (sem identificadores de autor) e até 3 miniaturas ao Gemini, sem persistir esses dados. Veja [`../docs/analysis.md`](../docs/analysis.md).
