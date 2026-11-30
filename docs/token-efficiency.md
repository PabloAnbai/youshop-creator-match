# Eficiência de Tokens e Navegação do Repositório

Este documento orienta desenvolvedores e agentes de IA que forem analisar ou trabalhar no **YouShop Creator Match** a reduzir o consumo desnecessário de contexto/tokens durante leitura de código, buscas e validações.

As regras operacionais equivalentes para agentes já estão registradas na seção **Token efficiency** de [`AGENTS.md`](../AGENTS.md).

---

## 1. Mapa do código

Comece pelo mapa abaixo em vez de varrer o repositório inteiro quando a tarefa já indicar uma área ou funcionalidade:

| Área | Arquivos principais |
|---|---|
| Ranking e contratos compartilhados | `web/lib/match.ts`, `web/lib/types.ts`, `web/lib/labels.ts` |
| Explicações com Gemini e rate limit | `web/lib/gemini.ts`, `web/lib/guide.ts`, `web/lib/rate-limit.ts`, `web/app/api/explain/` |
| Análise do YouTube | `web/lib/youtube-data.ts`, `web/lib/creator-analysis.ts`, `web/lib/creator-semantic.ts`, `web/app/api/analyze/youtube/` |
| Resolução de identidade e busca | `web/lib/identity-resolution.ts`, `web/app/api/creators/search/` |
| ETL e OAuth | `web/lib/etl/providers/`, `web/lib/etl/schemas.ts`, `web/lib/etl/http-client.ts`, `web/app/api/oauth/[platform]/` |
| Dados e catálogo de creators | `web/lib/creators.ts`, `web/lib/public-creator-adapter.ts`, `web/lib/profile-store.ts`, `web/lib/client-data.ts`, `web/public/data/` |
| Páginas e UI | `web/app/page.tsx`, `web/app/analyze/`, `web/components/analyze/`, `web/app/directory/`, `web/app/creators/[slug]/`, `web/components/` |
| Pipeline de catálogo | `pipeline/validate_catalog.py` |
| Documentação | `docs/architecture.md`, `docs/data.md`, `docs/analysis.md`, `docs/technical-debt.md`, `docs/vision.md` |

---

## 2. Arquivos e diretórios que não devem ser lidos

Evite abrir ou incluir no contexto de LLMs arquivos gerados, dependências ou caches:

- `web/package-lock.json` (~250 KB, ~60k tokens por leitura). Quando precisar consultar a versão de uma dependência, extraia apenas o campo necessário via script curto em vez de ler o arquivo.
- `web/node_modules/` — exceto os guias específicos em `web/node_modules/next/dist/docs/` quando houver alteração em APIs ou configuração do Next.js 16 (conforme `web/AGENTS.md`).
- `web/.next/` — artefatos de build.
- `.venv/`, `.cache/`, `.pytest_cache/`, `__pycache__/` — ambientes e caches locais do pipeline Python.
- `kaiky/` — pasta local ignorada pelo Git.

---

## 3. Arquivos grandes do código-fonte

Os arquivos abaixo concentram mais volume de código/dados no repositório:

- `web/lib/creator-analysis.ts` (~29 KB)
- `web/lib/identity-resolution.ts` (~29 KB)
- `web/lib/etl/providers/youtube-provider.ts` (~23 KB)
- `web/public/data/public-creators.json` (~18 KB)

**Recomendação:** busque primeiro o símbolo, função ou chave desejada (por exemplo, via busca textual) e leia apenas o intervalo de linhas relevante em vez de carregar o arquivo inteiro.

---

## 4. Verificação incremental e controle de saída

- **Durante a iteração**, execute apenas os testes do módulo alterado:
  ```bash
  cd web && node --import ./test/ts-hooks.mjs --test lib/<modulo>.test.ts
  ```
- **Antes de finalizar**, execute a validação completa uma única vez:
  ```bash
  cd web && npm test && npm run lint && npm run build
  ```
- **Saídas longas:** limite a saída de comandos extensos (por exemplo, `| tail -40`) e exiba o log completo apenas em caso de falha.

---

## 5. Boas práticas ao trabalhar com agentes de código

- **Defina escopo explícito:** indique o arquivo ou módulo, o objetivo da mudança e o critério de conclusão.
- **Evite exploração especulativa:** quando o escopo estiver ambíguo, esclareça com uma pergunta objetiva antes de inspecionar múltiplos diretórios.
- **Forneça erros diretamente:** ao depurar, cole o stack trace ou a linha da falha no pedido para ir direto à causa.
- **Mantenha o mapa atualizado:** se mover ou criar módulos relevantes, atualize o mapa de código aqui e em [`AGENTS.md`](../AGENTS.md).
