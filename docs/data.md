# Dados do YouShop Creator Match

## Catálogo de perfis públicos

`web/public/data/public-creators.json` contém registros com este contrato:

| Campo | Significado |
|---|---|
| `slug` | Identificador estável do registro |
| `name` | Nome público exibido |
| `category` | Categoria cadastrada no diretório; não é uma classificação verificada |
| `instagramProfile` | Link público do Instagram usado pelo nome e pelo @ |
| `profiles` | Conta e URL na plataforma representada por este registro |
| `sourceUrl` | URL da fonte pública consultada |
| `checkedAt` | Data em que o link foi checado, no formato `YYYY-MM-DD` |

O catálogo tem 45 registros, 15 em cada plataforma. Algumas pessoas aparecem em mais de uma rede; o adaptador agrupa apenas registros com âncora verificada em comum e mantém perfis homônimos distintos separados (31 creators únicos na página inicial).

Os testes verificam contagem, formato, correspondência entre @ e URL e data. Isso não comprova que cada conta pertence à pessoa listada. Até uma checagem de identidade baseada em fontes confiáveis, o catálogo não deve ser descrito como totalmente verificado.

### Limites do catálogo estático
- O diretório é um arquivo JSON estático mantido manualmente (atualizações exigem commit e deploy) e não possui monitoramento automático de links quebrados (`checkedAt` registra apenas a última revisão manual).
- O score determinístico exibido na home (`web/lib/match.ts`) mede exclusivamente aderência cadastral de categoria/nicho e plataformas listadas; não mede alcance, engajamento ou potencial de conversão. Os limites técnicos e evoluções planejadas estão centralizados em [`technical-debt.md`](./technical-debt.md).

## Análise dinâmica do YouTube

`web/app/api/analyze/youtube` consulta a YouTube Data API v3 no momento da solicitação. `web/lib/creator-analysis.ts` calcula medianas de views, engajamento público, views/dia e sinais relativos a inscritos a partir das contagens realmente retornadas pela API.

`web/lib/creator-semantic.ts` usa Gemini no servidor para analisar uma amostra limitada de títulos, descrições, comentários públicos e miniaturas. Comentários são enviados sem identidade do autor e não são armazenados pelo app. Resultados de IA são inferências e exigem revisão humana. Mais detalhes e limites estão em [`analysis.md`](./analysis.md).

Campanhas em `web/public/data/campaigns.json` são dados de referência locais gerados e validados por `pipeline/validate_catalog.py`, que também valida a consistência estrutural de `web/public/data/public-creators.json`.

## Atualização segura

- Para adicionar um perfil, use URL pública, registre a fonte e atualize `checkedAt`.
- Confirme a correspondência entre pessoa, @ e URL antes de descrever a conta como verificada.
- Não estime nem invente métricas comerciais a partir de páginas públicas.
- Preserve campos indisponíveis como `null`; não os converta em zero.
- Não descreva outliers estatísticos como fraude ou prova de tráfego artificial.
- Depois de alterar contratos, atualize `web/lib/types.ts`, os testes e esta documentação.
