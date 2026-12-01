# YouShop Creator Match (MVP)

Protótipo desenvolvido para o **Desafio de Inovação – Programa de Estágio YouShop 2027**, combinando curadoria determinística de campanhas, pipeline **ETL** sobre a **YouTube Data API v3** e análise multimodal consciente com **Gemini (`gemini-2.5-flash`)**.

## Posicionamento no ecossistema YouShop

Na jornada de vendas comissionadas da YouShop (cadastro do produto → definição de comissão → inscrição de creators → link exclusivo rastreável → divulgação → distribuição de comissão), escolher creators apenas por volume de seguidores gera dois gargalos:
1. **Baixa conversão de links afiliados** por falta de aderência real entre audiência e produto (*Crescimento / Comercial / Produtores*);
2. **Promessas agressivas ou fora das boas práticas CONAR (`#publi`)** em categorias sensíveis (cosméticos, suplementos, cursos), elevando **estornos, chargebacks e tickets** (*Operações / Atendimento ao Comprador e ao Creator*).

O **YouShop Creator Match** resolve esse atrito em 4 camadas transparentes:
1. **Observado via API Oficial (`web/lib/etl/`)**: pipeline ETL assíncrono em TypeScript com validação **Zod**, paginação via `nextPageToken`, cache TTL em memória e retry com **Exponential Backoff + Jitter** sobre a **YouTube Data API v3**.
2. **Regra Determinística YouShop (`web/lib/match.ts` + `web/lib/creator-analysis.ts`)**: filtros determinísticos reais (campanha, produto físico/digital, nicho, plataforma), cálculo de medianas/outliers e checklist CONAR / prevenção de estorno.
3. **Inferência Assistida por IA (`web/lib/gemini.ts` + `web/lib/creator-semantic.ts`)**: Gemini `2.5-flash` server-only para leitura multimodal (títulos, comentários anonimizados e miniaturas) e briefings contextualizados, sempre com evidências e **fallback determinístico automático**.
4. **Indisponível · Requer OAuth 2.0 (`web/lib/etl/providers/oauth-providers.ts`)**: contratos OAuth 2.0 + Refresh Token estruturados para **Instagram Graph API** e **TikTok Display API**, sem scraping e sem métricas inventadas (`null` nunca vira `0`).

---

## Como o creator é avaliado (Catálogo vs. Busca YouTube)

O sistema separa estritamente a curadoria sobre links públicos catalogados da análise quantitativa/semântica em tempo real via API oficial:

### 1. Perfis guardados no catálogo (`/` e `/creators/[slug]`)
O diretório público (`web/public/data/public-creators.json`) não inventa nem estima seguidores, cliques ou vendas. O ranqueamento em `web/lib/match.ts` calcula um **Score de Match determinístico (`0–100 pts`)**:

| Critério | Peso máx. | Regra determinística |
|---|---|---|
| **Aderência de Nicho / Tipo de Produto** | **50 pts** | Exige compatibilidade com o filtro `fisico`/`digital` e nichos da campanha: `round((nichosCompatíveis / min(nichosAlvo, 2)) × 44) + 6` (`34 pts` em exploração livre). |
| **Alinhamento de Plataformas Públicas** | **35 pts** | Cruza redes catalogadas (`instagram`, `tiktok`, `youtube`) com os canais desejados: `round((canaisCompatíveis / min(canaisAlvo, 2)) × 35)` (`24 pts` sem filtro). |
| **Categoria Pública Verificada** | **15 pts** | `+15 pts` quando o perfil possui categoria pública catalogada com data de checagem. |

- **Desempate determinístico:** maior `score` → maior nº de nichos → maior nº de redes públicas → ordem alfabética (`pt-BR`).
- **Confiança de Identidade Multi-Rede (`0–100%`):** unifica contas de plataformas distintas da mesma pessoa apenas quando há âncora pública verificada sem conflito (`auto_link` ≥ 80%; `suggest_review` 55–79%; bloqueio em `0%` se houver conflito na mesma rede).
- **Explicação sob demanda (`POST /api/explain`):** gera ângulo criativo, ideias de briefing e alertas CONAR/`#publi` via Gemini (ou fallback local) sem fabricar dados comerciais.

### 2. Busca e análise em tempo real no YouTube (`/analyze`)
Ao buscar qualquer canal por nome, `@handle`, URL ou `Channel ID` (`POST /api/analyze/youtube`), o pipeline coleta até **20 vídeos recentes**, até **80 comentários públicos anonimizados** (de até 4 vídeos) e até **3 miniaturas** (`*.ytimg.com`):

- **Métricas quantitativas observadas (`calculatePublicMetrics`):**
  - Inscritos públicos (`null` / *"Não disponível"* se ocultos), views totais e total de vídeos do canal;
  - **Views medianas por vídeo** e **views medianas por dia** (`views / max(1, idadeEmDias)`);
  - **Engajamento público mediano (%):** mediana de `(likes + comentários) / views × 100` nos vídeos com dados completos;
  - **Views / inscritos medianos (%):** `viewsMedianas / inscritosPúblicos × 100`;
  - **Detecção de desempenho atípico (outliers):** sinaliza vídeos com `views/dia ≥ 3×` a mediana do canal **e** `Modified Z-Score (MAD) ≥ 3,5` (mínimo de 10 vídeos; tratado como possível viralização, nunca prova de fraude).
- **Leitura multimodal e audiência (`analyzePublicContent`):** tom de voz, valores com evidência, vocabulário, nichos, temas sensíveis (brand safety), sentimento agregado (`Positivo`, `Neutro`, `Negativo`, `Misto`), temas/interesses recorrentes nos comentários (sem inferência demográfica) e objetos visíveis nas miniaturas via Gemini `2.5-flash` com `responseSchema` (ou heurística lexical determinística se `GEMINI_API_KEY` estiver ausente/indisponível).
- **Contexto de campanha YouShop & Identidade:** quando uma campanha é selecionada, gera checklist CONAR/prevenção de chargeback (`buildCampaignFitAssessment`) e cruza o canal com o diretório local (`resolveYouTubeIdentityInCatalog`).

Detalhes completos das fórmulas e matrizes estão em [`docs/analysis.md`](./docs/analysis.md).

---

## Estrutura principal

| Caminho | Função |
|---|---|
| `web/lib/etl/http-client.ts` | Cliente HTTP assíncrono com timeout, Exponential Backoff + Jitter, concorrência controlada e cache TTL |
| `web/lib/etl/schemas.ts` | Schemas canônicos normalizados e validação runtime com **Zod** |
| `web/lib/etl/providers/youtube-provider.ts` | Conector ETL ativo da **YouTube Data API v3** (busca por nome/`@handle`/URL/Channel ID + paginação `nextPageToken`) |
| `web/lib/etl/providers/oauth-providers.ts` | Contratos OAuth 2.0 e Refresh Token para **Instagram Graph API** e **TikTok Display API** |
| `web/lib/identity-resolution.ts` | Motor determinístico de **Resolução de Identidade + Confidence Score (0–100)** com Jaro-Winkler, extração de cross-links, normalização KYC (CPF/CNPJ/e-mail/telefone) e trava anti-homônimo |
| `web/app/api/creators/search/route.ts` | `GET /api/creators/search?q=...` — busca real de canais no YouTube com validação Zod, rate-limit e cruzamento com o diretório |
| `web/app/api/analyze/youtube/route.ts` | `POST /api/analyze/youtube` — ETL completo, métricas observadas, contexto de campanha YouShop/CONAR e IA multimodal (com fallback) |
| `web/app/api/explain/route.ts` | `POST /api/explain` — explicação de match e briefing server-only com Gemini e fallback determinístico |
| `web/app/api/oauth/[platform]/start/route.ts` | `GET /api/oauth/[platform]/start` — preparação OAuth 2.0 server-only (Instagram/TikTok) com bloqueio seguro quando sem credenciais |
| `web/app/api/oauth/[platform]/callback/route.ts` | `GET /api/oauth/[platform]/callback` — validação de `state` de uso único e troca server-only via `TokenStore` |
| `web/app/page.tsx` | Home unificada com filtros determinísticos sincronizados na URL, busca rápida de qualquer creator real e atalho direto para `/analyze` |
| `web/app/analyze/page.tsx` | Busca interativa de canais reais, diagnóstico vinculado a campanhas da YouShop, revisão humana (`suggest_review`) e exportação JSON/PDF |
| `web/app/creators/[slug]/CreatorView.tsx` | Ficha detalhada do catálogo com contextualização de campanha e salto direto para análise real |
| `web/app/directory/page.tsx` | Diretório público com 45 links externos verificados (Instagram, YouTube e TikTok) |
| `pipeline/validate_catalog.py` | Geração determinística de `campaigns.json` e validação estrutural de `public-creators.json` (stdlib Python) |
| `web/public/data/public-creators.json` | Catálogo público de referência (links, fonte e data de checagem; sem métricas comerciais) |
| `web/public/data/campaigns.json` | Campanhas/produtos de referência da YouShop (físicos e digitais, comissão e alertas regulatórios) |
| `docs/analysis.md` | Arquitetura ETL, endpoints, fórmulas determinísticas, LGPD e limites OAuth 2.0 |
| `docs/technical-debt.md` | Matriz formal de dívida técnica, limites arquiteturais do MVP e plano de evolução para produção |
| `docs/token-efficiency.md` | Guia de navegação do repositório e eficiência de tokens para análise e trabalho com agentes de IA |
| `docs/creator-data-onboarding.md` | Guia em inglês de opt-in seguro (OAuth 2.0 / LGPD) para micro e pequenos creators compartilharem métricas somente leitura |

---

## Como rodar localmente

Requisitos: Node.js 20+ e npm.

```bash
cd web
cp .env.example .env.local
# Configure YOUTUBE_API_KEY e GEMINI_API_KEY no .env.local
npm install
npm test
npm run lint
npm run build
npm run dev
```

Acesse `http://localhost:3000`.

- **Sem `GEMINI_API_KEY`:** a curadoria, a busca real (`YOUTUBE_API_KEY`), as métricas observadas da YouTube Data API v3 e o checklist de campanha/CONAR continuam funcionando integralmente com fallback determinístico local.
- **Com `YOUTUBE_API_KEY` e `GEMINI_API_KEY`:** habilita busca real por nome/`@handle`/URL/ID e leitura multimodal completa (comentários anonimizados + miniaturas).

---

## Publicação na Vercel

1. Importe o repositório em [vercel.com/new](https://vercel.com/new).
2. Configure **Root Directory** como `web` e **Framework Preset** como `Next.js`.
3. Adicione as variáveis de ambiente (server-only):
   - `YOUTUBE_API_KEY`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (`gemini-2.5-flash`, opcional)
4. Faça o deploy.

---

## Limites, governança e cuidados éticos

### Guardrails intencionais (ética e LGPD)
- **Zero métricas inventadas:** dados ausentes ou ocultos (ex.: inscritos ocultos) são preservados como `null` / `"Não disponível"`; o app não estima vendas, cliques ou GMV.
- **Privacidade (LGPD):** comentários são minimizados no servidor, sem coletar nomes ou IDs de autores, e não são persistidos pelo app.
- **Sem inferência demográfica ou sensível:** insights de público são estritamente temáticos e agregados.
- **Resolução de Identidade responsável (LGPD):** correlação multi-rede baseada em sinais públicos auditáveis (cross-links declarados, `@handle`, Jaro-Winkler e trava anti-homônimo), proibindo biometria facial (LGPD Art. 11), scraping OSINT (Sherlock) e fingerprinting oculto; titularidade jurídica e repasses exigem OAuth 2.0 + KYC.
- **Revisão humana obrigatória:** pontuações determinísticas e saídas de IA apoiam a decisão; contratação, aprovação de roteiro (`#publi` / CONAR) e metas comissionadas exigem validação humana.

### Limitações conhecidas do MVP
- **Plataformas e métricas:** apenas a YouTube Data API v3 possui coleta ativa (Instagram e TikTok dependem de aprovação de app e OAuth 2.0 por creator); não há telemetria de conversão/GMV nem histórico diário de visualizações.
- **Amostra e fallback:** cada análise cobre até 20 vídeos recentes, até 80 comentários públicos e até 3 miniaturas; no modo fallback lexical (sem Gemini), não há leitura visual de miniaturas nem detecção de temas sensíveis.
- **Catálogo e operação:** o diretório tem 45 links públicos estáticos em JSON (31 creators únicos na home), cujo score reflete apenas aderência de categoria/plataforma; não há banco de dados, autenticação de analistas nem rate limit/cache distribuído.

A matriz completa de limitações técnicas, prioridades (`P0`/`P1`/`P2`) e mitigações para produção está em [`docs/technical-debt.md`](./docs/technical-debt.md); os limites de amostragem e contrato de dados estão em [`docs/analysis.md`](./docs/analysis.md) e [`docs/data.md`](./docs/data.md).
