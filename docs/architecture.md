# Arquitetura do YouShop Creator Match

Este documento resume o fluxo de ponta a ponta do MVP. Para detalhes das fórmulas estatísticas, schemas Zod, matriz de confiança de identidade e LGPD, consulte [`analysis.md`](./analysis.md); para os limites conhecidos e evolução rumo à produção, consulte [`technical-debt.md`](./technical-debt.md).

## Fluxo da aplicação

1. **Catálogo público e campanhas (`web/public/data/`):** `public-creators.json` mantém 45 links públicos verificados manualmente (sem métricas estimadas); `campaigns.json` mantém as campanhas de referência da YouShop geradas e validadas por `pipeline/validate_catalog.py`.
2. **Adaptação e Resolução de Identidade (`web/lib/public-creator-adapter.ts` + `web/lib/identity-resolution.ts`):** agrupa apenas registros com âncora pública verificada em comum, aplica trava anti-homônimo (coincidência de `nome + @handle` sem cross-link verificado é limitada a `75 pts` / `suggest_review`) e deriva nichos determinísticos.
3. **Curadoria na Home (`web/app/page.tsx` + `web/lib/match.ts`):** ranqueia creators deterministicamente por campanha, tipo de produto (físico/digital), nicho e plataforma, sincronizando filtros entre `searchParams` da URL e `sessionStorage` (`web/lib/profile-store.ts`).
4. **Busca oficial e economia de cota (`GET /api/creators/search`):** valida consultas com Zod, aplica rate-limit via `RateLimitStore` (`web/lib/rate-limit.ts`) e prioriza `channels.list` (1 unidade de cota) para creators já mapeados no catálogo antes de recorrer a `search.list` (100 unidades).
5. **Diagnóstico multimodal (`POST /api/analyze/youtube`):** `web/lib/youtube-data.ts` coleta dados observados da YouTube Data API v3 (canal, até 20 vídeos paginados via `nextPageToken`, até 80 comentários anonimizados e até 3 miniaturas); `web/lib/creator-analysis.ts` calcula medianas, outliers e checklist CONAR/prevenção de estorno; `web/lib/creator-semantic.ts` executa leitura multimodal no Gemini `2.5-flash` com fallback determinístico automático.
6. **Briefing rápido e explicação (`POST /api/explain`):** combina ficha do catálogo + campanha da YouShop no servidor via Gemini, mantendo fallback determinístico local.
7. **Contratos OAuth 2.0 server-only (`GET /api/oauth/[platform]/start` e `callback`):** estruturam validação de `state` de uso único e `TokenStore` server-only para Instagram Graph API e TikTok Display API, falhando fechado (`503 requires_creator_oauth`) quando credenciais oficiais não estão configuradas.

## Dados, governança e limites

- Campanhas são referências configuradas localmente; o diretório de creators não é fonte de métricas comerciais.
- Dados do YouTube são observações públicas coletadas no momento da solicitação (`observedAt`). Inscritos ocultos e contagens ausentes permanecem `null` (`"Não disponível"`).
- Métricas públicas não representam vendas nem GMV. Outliers estatísticos entre vídeos não comprovam tráfego artificial.
- Comentários são anonimizados na origem (sem identificadores de autor) e não são persistidos pelo app. A rota `/analyze` exige confirmação explícita de autorização/base legal.
- Coincidências públicas nunca comprovam titularidade jurídica (`ownershipVerified: false`); ativação de links comissionados e repasses financeiros na YouShop exigem OAuth 2.0 + KYC (CPF/CNPJ).
- O adapter padrão de rate-limit é em memória por processo (`InMemoryRateLimitStore`); deploys multi-instância devem injetar store distribuído via `RateLimitStore`.

## Validação local

```bash
python3 pipeline/validate_catalog.py
cd web
npm test
npm run lint
npm run build
```

Detalhes do validador Python estão em [`../pipeline/README.md`](../pipeline/README.md).
