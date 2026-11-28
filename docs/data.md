# Dados do YouShop Creator Match

## Catálogo de perfis públicos

`web/public/data/public-creators.json` contém registros com este contrato:

| Campo | Significado |
|---|---|
| `slug` | Identificador estável do registro |
| `name` | Nome público exibido |
| `category` | Categoria de demonstração usada para gerar filtros sintéticos |
| `instagramProfile` | Link público do Instagram usado pelo nome e pelo @ |
| `profiles` | Conta e URL na plataforma representada por este registro |
| `sourceUrl` | URL da fonte pública consultada |
| `checkedAt` | Data em que o link foi checado, no formato `YYYY-MM-DD` |

O catálogo tem 45 registros, 15 em cada plataforma. Algumas pessoas aparecem em mais de uma rede; o adaptador agrupa os registros pelo nome e a página inicial apresenta 30 creators únicos.

Os testes verificam contagem, formato, correspondência entre @ e URL e data. Isso não comprova que cada conta pertence à pessoa listada. Até uma checagem de identidade baseada em fontes confiáveis, o catálogo não deve ser descrito como totalmente verificado.

## Métricas sintéticas

`web/lib/public-creator-adapter.ts` cria o contrato `Creator` para o ranqueamento. Seguidores, engajamento, conversões, vendas, risco, conformidade, maturidade e categorias são valores determinísticos de demonstração; não são dados reais das pessoas listadas.

`web/public/data/creators.json` é o catálogo sintético legado produzido pelo gerador Python. A página inicial e `/api/explain` não o usam. Campanhas vêm de `web/public/data/campaigns.json` e também são sintéticas.

## Atualização segura

- Para adicionar um perfil, use URL pública, registre a fonte e atualize `checkedAt`.
- Confirme a correspondência entre pessoa, @ e URL antes de descrever a conta como verificada.
- Não estime nem invente métricas comerciais ou de audiência a partir de páginas públicas.
- Depois de alterar contratos, atualize `web/lib/types.ts`, os testes e esta documentação.
