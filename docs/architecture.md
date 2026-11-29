# Arquitetura do YouShop Creator Match

Este documento descreve o MVP ativo. Em 2026-11-27, a documentação anterior do OpenDoor foi arquivada em `archive/opendoor/`: ela descrevia descoberta de repositórios open source e contratos incompatíveis com o produto YouShop.

## Fluxo da aplicação

1. `web/public/data/public-creators.json` mantém links e metadados cadastrados manualmente; não há sincronização automática nem métricas comerciais.
2. `web/lib/public-creator-adapter.ts` agrupa registros e deriva nichos da categoria cadastrada; esses nichos são aproximações, não classificações verificadas.
3. `web/app/page.tsx` carrega o catálogo e as campanhas; `web/lib/match.ts` faz o match determinístico por nicho e canal.
4. `/analyze` envia o handle do YouTube a `POST /api/analyze/youtube`.
5. `web/lib/youtube-data.ts` consulta a YouTube Data API v3 para informações públicas do canal, até 20 vídeos, comentários de até 4 vídeos e miniaturas.
6. `web/lib/creator-analysis.ts` calcula métricas reproduzíveis e sinaliza outliers relativos; `web/lib/creator-semantic.ts` envia uma amostra anonimizada de comentários e miniaturas ao Gemini para análise de linguagem/visão.
7. `web/app/api/explain/route.ts` continua oferecendo explicações e briefing para o catálogo, com fallback local.

## Dados e limites

- Campanhas são referências configuradas localmente; o diretório de creators não é fonte de métricas.
- Dados do YouTube são observações públicas coletadas no momento da solicitação. Inscritos ocultos e contagens ausentes permanecem indisponíveis.
- Métricas não representam vendas. Outliers entre vídeos não comprovam tráfego artificial; histórico temporal real exige dados/snapshots autorizados.
- Interesses são inferências agregadas sobre a amostra e não descrições demográficas ou representativas de toda a audiência.
- Comentários e miniaturas são encaminhados ao Gemini, sem persistência no app. A rota exige confirmação de autorização/base legal.
- A análise por API de Instagram/TikTok ainda não está implementada; ambas exigem fluxos autorizados e limites diferentes.
- Rate limit é em memória por processo; deploys com várias instâncias precisam de controle compartilhado ou da plataforma.

## Validação local

```bash
cd web
npm test
npm run lint
npm run build
```

O gerador Python atual é documentado em [`../pipeline/README.md`](../pipeline/README.md).
