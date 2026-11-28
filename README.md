# YouShop Creator Match (MVP)

Protótipo desenvolvido para o **Desafio de Inovação – Programa de Estágio YouShop 2027**, com filtragem determinística e explicações assistidas por IA.

## Contexto da migração

Parte dos arquivos encontrados no workspace ainda descrevia o OpenDoor, um produto diferente para descoberta de projetos open source. Esse material foi preservado em [`archive/opendoor/`](./archive/opendoor/), pois seus dados, pipeline e contratos não correspondem ao YouShop Creator Match. A documentação e o pipeline ativos na raiz agora descrevem apenas este MVP.

O **YouShop Creator Match** combina uma curadoria de referência local com análise de canais do YouTube por APIs oficiais:

1. **Curadoria local (`web/lib/match.ts`)**: match transparente por categoria/nicho e canais públicos cadastrados. O catálogo não contém métricas comerciais verificadas.
2. **Explicação e briefing assistidos por IA no servidor (`web/lib/gemini.ts` + `web/app/api/explain/route.ts`)**: integração com a API gratuita do Gemini (`@google/genai`, modelo padrão `gemini-2.5-flash`), mantendo `GEMINI_API_KEY` exclusivamente no servidor.
3. **Fallback determinístico local (`web/lib/guide.ts`)**: caso `GEMINI_API_KEY` não esteja configurada, ocorra limite de requisições (`429`) ou erro temporário da API gratuita, o endpoint `/api/explain` responde automaticamente com uma análise determinística contextualizada sem interromper o fluxo de demonstração.
4. **Análise de conteúdo do YouTube (`web/app/analyze` + `web/app/api/analyze/youtube`)**: consulta dados públicos via YouTube Data API, calcula métricas a partir de contagens observadas e usa Gemini para análise de voz, valores, temas, sentimento agregado, nichos e miniaturas.

---

## Estrutura principal

| Caminho | Função |
|---|---|
| `pipeline/generate_creators.py` | Gerador legado de fixtures e campanhas de referência |
| `web/public/data/creators.json` | Fixture legado; não é fonte da análise de creators |
| `web/public/data/public-creators.json` | Catálogo atual com 45 links de perfis: 15 por plataforma (Instagram, YouTube e TikTok), fonte e data de checagem |
| `web/app/analyze/page.tsx` | Interface de relatório por handle público do YouTube |
| `web/app/api/analyze/youtube/route.ts` | Endpoint server-side para coleta e análise |
| `web/lib/youtube-data.ts` | Integração com a YouTube Data API e minimização de comentários |
| `web/lib/creator-analysis.ts` | Métricas públicas, sinalização de outliers e contratos do relatório |
| `web/lib/creator-semantic.ts` | Análise semântica multimodal server-side com Gemini |
| `web/app/directory/page.tsx` | Diretório público com os perfis agrupados por plataforma e links externos clicáveis |
| `web/public/data/campaigns.json` | Campanhas/produtos de referência da YouShop |
| `web/lib/types.ts` | Contratos TypeScript de creators, campanhas, filtros e `/api/explain` |
| `web/lib/creators.ts` | Lookup server-side dos mesmos creators públicos usados no ranqueamento |
| `web/lib/match.ts` | Motor determinístico de filtragem e ranqueamento |
| `web/lib/guide.ts` | Gerador determinístico de briefing rápido, alertas e fallback local |
| `web/lib/gemini.ts` | Cliente server-only do Gemini (`gemini-2.5-flash`) com fallback automático |
| `web/app/api/explain/route.ts` | Rota `POST /api/explain` com validação estrita e lookup server-side |
| `docs/` e `pipeline/README.md` | Arquitetura, contratos de dados e fluxo ativo de geração do YouShop |
| `web/components/` | `FilterPanel.tsx`, `ResultsBar.tsx`, `DoorCard.tsx`, `StartBox.tsx`, `ProjectBits.tsx` |
| `web/app/creators/[slug]/` | Página detalhada dos perfis do catálogo |

---

## Como rodar localmente

### Rodar o front-end e APIs Next.js (`web/`)
Requisitos: Node.js 20+ e npm.

```bash
cd web
cp .env.example .env.local
# Configure YOUTUBE_API_KEY e GEMINI_API_KEY no .env.local para a análise oficial
npm install
npm test
npm run lint
npm run build
npm run dev
```

Acesse `http://localhost:3000`.

Na página inicial, os resultados usam perfis cadastrados no diretório. A página **Amostra de perfis públicos** lista links de Instagram, YouTube e TikTok. Esse catálogo não é atualizado automaticamente nem representa métricas comerciais verificadas.

A página **Analisar canal do YouTube** consulta dados atuais da API oficial e calcula métricas sobre uma amostra de vídeos/comentários. Ela exige consentimento/base legal e as chaves `YOUTUBE_API_KEY` e `GEMINI_API_KEY`. Consulte [`docs/analysis.md`](./docs/analysis.md) para fórmulas, limites e configuração.

---

## Como subir para o GitHub e publicar na Vercel

### Subir para o GitHub

```bash
git init
git add .
git commit -m "feat: MVP YouShop Creator Match"
git branch -M main
git remote add origin https://github.com/<seu-usuario>/youshop-creator-match.git
git push -u origin main
```

> Verifique que nenhum arquivo `.env` ou `.env.local` foi versionado (ambos estão protegidos pelo `.gitignore`).

### Publicar na Vercel

1. Acesse [vercel.com/new](https://vercel.com/new) e importe o repositório do GitHub.
2. Em **Configure Project**:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `web` (importante manter `web`, pois o `package.json` do Next.js está dentro dessa pasta).
3. Em **Environment Variables**, adicione:
   - `YOUTUBE_API_KEY` = chave do projeto Google Cloud com YouTube Data API v3 habilitada
   - `GEMINI_API_KEY` = sua chave gratuita do Google AI Studio (`https://aistudio.google.com/apikey`)
   - `GEMINI_MODEL` = `gemini-2.5-flash` *(opcional; já é o padrão)*
4. Clique em **Deploy**.

---

## Limites, governança e cuidados éticos

- **Dados de creators:** O diretório contém links e categorias cadastradas manualmente; a presença de um link não confirma identidade, titularidade nem parceria. A rota de análise do YouTube coleta contagens públicas atuais, não vendas nem conversões.
- **Cotas e limites:** A análise limita a amostra a 20 vídeos, 80 comentários e 3 miniaturas por solicitação e limita solicitações por processo. Valores atípicos não comprovam picos artificiais. Veja [`docs/analysis.md`](./docs/analysis.md).
- **Privacidade:** Comentários amostrados e miniaturas são encaminhados ao projeto Gemini configurado; o app não os persiste. Só processe dados quando houver autorização/base legal adequada.
- **Disponibilidade por plataforma:** A implementação analítica atual é para YouTube. Instagram e TikTok dependem de OAuth, escopos e aprovação próprios; não há scraping alternativo.
- **Transparência publicitária (CONAR):** O sistema destaca o score de aderência a boas práticas de divulgação (`#publi`, parceria paga, clareza sobre planos e limitações) e exibe alertas específicos por categoria (cosméticos, suplementos e cursos digitais).
- **Prevenção de estornos e promessas irreais:** Campanhas sensíveis (como suplementos e cursos) bloqueiam ou sinalizam criadores com histórico simulado de linguagem agressiva ou alto risco de chargeback.
- **Revisão humana obrigatória:** A pontuação determinística e as recomendações do Gemini funcionam como apoio à decisão. A contratação, aprovação de roteiros e definição de metas comissionadas devem passar sempre por validação humana da equipe YouShop e da marca anunciante.
