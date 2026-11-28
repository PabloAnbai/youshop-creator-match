# Arquitetura do YouShop Creator Match

Este documento descreve o MVP ativo. Em 2026-11-27, a documentação anterior do OpenDoor foi arquivada em `archive/opendoor/`: ela descrevia descoberta de repositórios open source e contratos incompatíveis com o produto YouShop.

## Fluxo da aplicação

1. `web/public/data/public-creators.json` contém 45 links de perfis públicos, 15 por plataforma.
2. `web/lib/public-creator-adapter.ts` agrupa registros da mesma pessoa e gera campos e métricas sintéticas de forma determinística. A amostra atual produz 30 creators ranqueáveis.
3. `web/app/page.tsx` carrega o catálogo público e as campanhas; `web/lib/match.ts` filtra e ranqueia no navegador.
4. Nome e @ levam ao Instagram em nova aba; o restante do cartão leva à análise interna em `web/app/creators/[slug]/`.
5. `web/lib/creators.ts` resolve no servidor os mesmos slugs públicos usados na página inicial. `POST /api/explain` combina esse creator com uma campanha e usa Gemini no servidor, mantendo fallback determinístico.

## Dados e limites

- Campanhas e métricas de desempenho são sintéticas e servem somente para demonstração.
- Links públicos e datas de checagem não substituem a verificação de titularidade da conta.
- A aplicação não deve inferir alcance comercial, audiência, endosso ou parceria a partir de um perfil público.
- A limitação de requisições da rota de explicação é em memória e vale por processo; deploys com várias instâncias precisam de controle compartilhado ou da plataforma.

## Validação local

```bash
cd web
npm test
npm run lint
npm run build
```

O gerador Python atual é documentado em [`../pipeline/README.md`](../pipeline/README.md).
