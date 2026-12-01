# Arquitetura ETL e Análise de Creators com APIs Oficiais

Este documento descreve os contratos de dados, a arquitetura **ETL (Extract, Transform, Load/Enrich)**, as fórmulas determinísticas e os limites éticos/regulatórios do **YouShop Creator Match**.

## Visão geral da arquitetura (ETL + IA Consciente)

```mermaid
flowchart LR
  UI["UI Next.js 16 (Home, /creators/[slug], /analyze)"] --> Search["GET /api/creators/search?q=..."]
  UI --> Analyze["POST /api/analyze/youtube"]
  Search --> YT["YouTube Data API v3 Provider (ETL)"]
  Analyze --> YT
  YT --> HTTP["http-client.ts (Retry + Exponential Backoff + Jitter + TTL Cache)"]
  YT --> ZOD["schemas.ts (Parsing JSON + Normalização Zod)"]
  ZOD --> Metrics["creator-analysis.ts (Métricas Determinísticas + Outliers + Campanha/CONAR)"]
  ZOD --> Gemini["creator-semantic.ts (Gemini 2.5 Flash Multimodal + Fallback Local)"]
  Metrics --> Report["Relatório Unificado com 4 Selos de Governança"]
  Gemini --> Report
  OAuth["oauth-providers.ts (Contratos OAuth 2.0: Instagram Graph API & TikTok Display API)"] --> Report
```

### Camadas de governança exibidas na interface
1. **Observado via API Oficial:** contagens e metadados coletados em tempo real da **YouTube Data API v3** com timestamp `observedAt`. Valores ocultos ou ausentes permanecem `null` (`"Não disponível"`) e nunca viram `0`.
2. **Regra Determinística YouShop:** cálculos auditáveis de medianas, detecção robusta de outliers, ranqueamento por campanha/tipo de produto e checklist CONAR/prevenção de estorno.
3. **Inferência Assistida por IA (`gemini-2.5-flash`):** leitura de tom de voz, valores, nichos, temas de comentários anonimizados e objetos em miniaturas, sempre com evidências citadas, revisão humana obrigatória e **fallback determinístico automático** se `GEMINI_API_KEY` estiver ausente ou sofrer rate-limit.
4. **Indisponível · Requer OAuth 2.0:** transparência explícita sobre **Instagram Graph API** e **TikTok Display API**, com interfaces de fluxo Authorization Code e Refresh Token prontas em `web/lib/etl/providers/oauth-providers.ts` — sem scraping.

---

## Endpoints server-side

### 1. `GET /api/creators/search?q=<termo>`
- Valida `q` (2 a 120 caracteres) com **Zod** (`CreatorSearchQuerySchema`).
- Aceita **nome da pessoa/canal**, **`@handle`**, **URL do YouTube** (`youtube.com/@...`, `youtube.com/channel/UC...`) ou **Channel ID (`UC...`)**.
- Otimização de cota:
  - Quando recebe `@handle` ou `Channel ID`, consulta diretamente `channels.list` (1 unidade de cota).
  - Quando recebe nome livre, consulta `search.list` (`type=channel`) e hidrata todos os canais em lote via `channels.list` (`id,snippet,statistics,contentDetails`).
  - Cache em memória com TTL de 5 minutos e rate-limit de 20 buscas / 10 minutos por IP.
- Cruza automaticamente o `@handle` retornado com o diretório curado local (`catalogSlug`).

### 2. `POST /api/analyze/youtube`
- Valida `{ queryOrHandle?, handle?, channelId?, campaignId?, consentConfirmed }` com **Zod** (`YouTubeAnalyzeRequestSchema`).
- Coleta paginada via **`nextPageToken`**:
  - `playlistItems.list`: até 20 vídeos recentes do canal;
  - `videos.list`: estatísticas e miniaturas públicas;
  - `commentThreads.list`: até 100 comentários por vídeo nos 4 vídeos mais recentes (concorrência controlada, truncados a 800 caracteres, sem qualquer identificador de comentarista e limitados a 80 comentários na amostra semântica).
  - Miniaturas: até 3 imagens oficiais `*.ytimg.com` (HTTPS com validação de redirecionamento e limite de 1 MB cada).
- Quando `campaignId` da YouShop é informado, cruza o resultado com a campanha (produto físico/digital, ticket, comissão, checklist CONAR `#publi` e notas operacionais de prevenção de chargeback/estorno).
- Resiliência HTTP (`web/lib/etl/http-client.ts`): `fetch` assíncrono nativo com `AbortSignal.timeout` e **Exponential Backoff com Jitter** em falhas transitórias (`429` respeitando `Retry-After`, `500`, `502`, `503`, `504`), sem repetir erros `400/401/403/404`.
- **Sem fallback de coleta no YouTube:** se `YOUTUBE_API_KEY` estiver ausente, a cota diária for excedida ou a API falhar, o endpoint retorna erro explícito (`503`, `429`, `502` ou `504`) e não gera estimativas artificiais. O fallback lexical substitui apenas a camada semântica do Gemini quando os dados reais do YouTube já foram coletados.

---

## Configuração de ambiente (`web/.env.local`)

```env
YOUTUBE_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

As chaves são estritamente **server-only** (`GEMINI_API_KEY` também aceita `GOOGLE_API_KEY` como fallback server-only) e nunca são enviadas ao navegador nem impressas em logs.

---

## Score determinístico do catálogo público (`web/lib/match.ts`)

Para os perfis guardados em `web/public/data/public-creators.json` (sem métricas comerciais simuladas), o ranqueamento calcula uma nota de `0` a `100`:

- **Aderência de Nicho e Tipo de Produto (até 50 pts):** filtra perfis incompatíveis com `productType` (`fisico` vs. `digital`) ou sem interseção com os nichos buscados; pontua `round((matchedNiches / min(targetNiches, 2)) × 44) + 6` (ou `34 pts` quando nenhum nicho/campanha está ativo).
- **Alinhamento de Canais Públicos (até 35 pts):** filtra canais selecionados manualmente pelo usuário e pontua `round((matchedChannels / min(targetChannels, 2)) × 35)` (ou `24 pts` sem canais alvo).
- **Categoria Pública Verificada (+15 pts):** atribuído quando o registro possui `category` pública catalogada.
- **Critérios de desempate:** maior `score` → maior quantidade de nichos → maior quantidade de plataformas públicas → ordem alfabética (`pt-BR`).

---

## Métricas derivadas da YouTube Data API v3 (determinísticas)

- **Views medianas por vídeo:** mediana das contagens públicas dos vídeos coletados.
- **Views por dia:** contagem acumulada dividida pela idade do vídeo em dias (idade mínima de 1 dia).
- **Engajamento público mediano:** mediana de `(likes + comentários) / views × 100`, somente em vídeos com views, likes e comentários disponíveis.
- **Views / inscritos:** views medianas divididas por inscritos públicos (`null` quando inscritos estão ocultos).
- **Desempenho atípico:** compara views/dia entre a amostra. Só sinaliza quando há ao menos 10 vídeos e o valor é pelo menos 3× a mediana com limiar robusto adicional (Modified Z-Score ≥ 3,5).

As contagens são observações da API, não previsões de vendas. Um outlier pode ser viralização legítima; a YouTube Data API pública não fornece série histórica diária para provar picos artificiais ou fraude.

---

## Análise semântica, privacidade (LGPD) e cuidados éticos

- O Gemini recebe títulos/descrições dos vídeos, até 80 comentários públicos **sem identificador de autor** e até 3 miniaturas.
- A aplicação calcula contagens e percentuais de sentimento/temas a partir dos índices retornados, nunca a partir de números inventados pelo modelo.
- **Proibição de inferência sensível/demográfica:** a análise não infere idade, gênero, etnia, religião, saúde, orientação sexual ou política. Interesses sugeridos são exclusivamente temáticos e agregados.
- **Consentimento explícito e limites de privacidade:** a tela `/analyze` exige confirmação declaratória de autorização/base legal antes de enviar dados ao servidor. Nenhum comentário ou miniatura é armazenado. A minimização atual omite identificadores de autor, mas ainda não aplica redação automática de PII mencionado no corpo do texto enviado ao Gemini (rastreado em `TD-12` em [`technical-debt.md`](./technical-debt.md)).
- **Limites do modo fallback lexical (`buildDeterministicSemanticFallback`):** quando o Gemini não está disponível, a classificação usa correspondência simples de palavras-chave sobre os dados coletados da YouTube API — não interpreta contexto ou ironia, não reconhece objetos em miniaturas (`thumbnailsAnalyzed: 0`) e não realiza detecção de temas sensíveis. Quando não há comentários públicos coletados ou classificados, a interface sinaliza indisponibilidade em vez de exibir percentuais zerados.

---

## Limites de Instagram e TikTok (OAuth 2.0)

O projeto não realiza scraping nem contorna permissões das plataformas:
- **Instagram Graph API:** voltada a contas profissionais (Business/Creator) autenticadas via OAuth 2.0 (`instagram_basic`, `instagram_manage_insights`, `pages_show_list`) com revisão de app na Meta.
- **TikTok Display API:** exige OAuth 2.0 por creator (`user.info.basic`, `user.info.stats`, `video.list`) com Refresh Token e não fornece corpus público de comentários.

Os contratos server-only (`TokenStore`, `OAuthProviderContract`, `buildAuthorizationUrl` e `refreshAccessToken`) estão estruturados em `web/lib/etl/providers/oauth-providers.ts` com status explícito `requires_creator_oauth`.

---

## Resolução de Identidade Multi-Rede, Confidence Score e LGPD

Para correlacionar perfis de um mesmo creator entre plataformas (Instagram, TikTok e YouTube) sem confundir homônimos, fã-clubes ou contas impostoras, o projeto implementa um motor determinístico auditável em `web/lib/identity-resolution.ts`.

### Matriz de pontuação de confiança (0–100)

| Camada / Critério | Peso | Ação / Regra |
|---|---|---|
| **CPF/CNPJ validado** ou **ID OAuth 2.0 idêntico** *(onboarding autenticado)* | `+100` | `verified_exact` — unificação autenticada (KYC / repasse de comissão) |
| **E-mail** ou **telefone BR (+55) normalizado idêntico** *(onboarding autenticado)* | `+95` | `verified_exact` — unificação autenticada |
| **Cross-link oficial declarado** na descrição da YouTube Data API v3 ou âncora pública verificada | `+85` | `auto_link` na curadoria pública (titularidade jurídica continua exigindo OAuth/KYC) |
| **`@handle` normalizado idêntico** em plataformas diferentes | `+60` | Sem cross-link verificado, fica limitado a `75 pts` (`suggest_review`) para evitar colisão de homônimos (ex.: `@brunatavares` em redes de titulares distintas) |
| **`@handle` similar** (Jaro-Winkler ≥ 0,88 ou raiz comum ≥ 5 chars, ex.: `@virginia` ↔ `@virginiafonseca`) | `+35` | Combinado com nome similar (`65 pts`), gera `suggest_review` para revisão humana |
| **Nome de exibição similar** (Jaro-Winkler ≥ 0,93 / ≥ 0,86) | `+30` / `+15` | **Trava anti-homônimo:** nome parecido isoladamente nunca vincula (`keep_separate`, teto 40 pts) |
| **Conflito na mesma plataforma** (ex.: dois canais distintos no YouTube) | Bloqueio (`0`) | `keep_separate` imediato (`platform_conflict`) |

### Faixas de decisão
- **`verified_exact` (Onboarding autenticado):** exclusivamente via identificador forte oficial (CPF/CNPJ, OAuth, e-mail/telefone validado).
- **`auto_link` (Score ≥ 80 na curadoria pública):** exibe vínculo consolidado com evidências auditáveis, mantendo explícito `ownershipVerified: false`.
- **`suggest_review` (Score 55–79):** nunca funde automaticamente; sinaliza possível correspondência para validação humana.
- **`keep_separate` (Score < 55 ou conflito):** mantém registros separados para evitar falsos positivos por homônimos ou canais de cortes.

### Abordagens descartadas por ética e LGPD
- **Reconhecimento facial / biometria em avatares e miniaturas (AWS Rekognition / Azure Face):** descartado porque dado biométrico é dado pessoal sensível (LGPD Art. 5º, II e Art. 11) e desproporcional para descoberta pública.
- **Scraping OSINT massivo de usernames (ex.: Sherlock):** descartado por violar termos de uso das plataformas e gerar falsos positivos; o sistema consome somente a API oficial e links declarados pelo próprio canal.
- **Device Fingerprinting oculto na curadoria pública:** restrito exclusivamente a fluxos autenticados de prevenção a fraude/auto-afiliação mediante base legal e aviso claro na Política de Privacidade.
