# AGENTS.md — YouShop Creator Match

YouShop Creator Match is an MVP that curates public creator links and analyzes authorized YouTube public data. Read `README.md` and `docs/analysis.md` for product context and data boundaries.

## Language and data
- Keep identifiers, comments, logs, and code contracts in English.
- Keep website copy and LLM prompt prose in Brazilian Portuguese.
- Public creator names, links, and categories are manually catalogued; they do not prove account ownership or endorsement.
- Do not invent creator metrics. Calculate reported metrics only from platform/API observations, preserve unavailable values as unavailable, and label model inferences with evidence and uncertainty.
- Generated campaign references (`web/public/data/campaigns.json`) are local reference data and are not sources of live creator metrics.
- The public creator directory uses public profile links only. Include a source URL and check date; never infer commercial metrics or imply endorsement.
- Keep `GEMINI_API_KEY` server-only; never expose or print secrets.
- Keep `YOUTUBE_API_KEY` server-only. Minimize comments sent for semantic analysis and never send commenter identifiers.
- Do not infer sensitive traits or demographics of creators or commenters. Audience insights must be aggregate topic interests only.

## Website (`web/`)
- The app uses Next.js 16. Read `web/AGENTS.md` and the relevant guides in `web/node_modules/next/dist/docs/` before changing Next.js APIs or configuration.
- Keep shared contracts in `web/lib/types.ts`; update the relevant documentation when a contract changes.
- Keep ranking deterministic in `web/lib/match.ts`. Gemini explanations are server-side and must retain a deterministic fallback.
- The `/api/explain` in-memory rate limit is per process. Production deployments with multiple instances need a shared rate-limit service or platform-level control.
- Run `cd web && npm test && npm run lint && npm run build` after website changes.

## Creator catalog
- `pipeline/validate_catalog.py` uses only the Python standard library.
- If changing its source data or generation logic, regenerate `web/public/data/campaigns.json` and validate `web/public/data/public-creators.json`, then verify IDs and schema consistency.

## Token efficiency
- Start from the code map below; do not scan the whole repository when the task names files or an area.
- Never read `web/package-lock.json`, `web/node_modules/` (except the Next.js docs above), `web/.next/`, `.venv/`, `.cache/`, or `kaiky/`. Query lockfile facts with a short script instead.
- Large files (`web/lib/creator-analysis.ts`, `identity-resolution.ts`, `etl/providers/youtube-provider.ts`, `public/data/*.json`): search first, then read only the relevant line ranges.
- While iterating, run only affected tests: `cd web && node --import ./test/ts-hooks.mjs --test lib/<name>.test.ts`. Run the full check once before finishing.
- Trim long command output (e.g. `| tail -40`); show full logs only on failure.
- Ask one clarifying question instead of exploring when scope is ambiguous.

### Code map
- Ranking: `web/lib/match.ts`; shared types: `web/lib/types.ts`; labels: `web/lib/labels.ts`.
- Gemini explain: `web/lib/gemini.ts`, `web/lib/guide.ts`, route `web/app/api/explain/`; rate limit: `web/lib/rate-limit.ts`.
- YouTube analysis: `web/lib/youtube-data.ts`, `creator-analysis.ts`, `creator-semantic.ts`, route `web/app/api/analyze/youtube/`.
- Identity resolution: `web/lib/identity-resolution.ts`; creator search route `web/app/api/creators/search/`.
- ETL and OAuth: `web/lib/etl/` (`providers/`, `schemas.ts`, `http-client.ts`), routes `web/app/api/oauth/[platform]/`.
- Creator data: `web/lib/creators.ts`, `public-creator-adapter.ts`, `profile-store.ts`, `client-data.ts`; data in `web/public/data/`.
- Pages: home `web/app/page.tsx`, `web/app/analyze/` (UI in `web/components/analyze/`), `web/app/directory/`, `web/app/creators/[slug]/`; shared UI in `web/components/`.
- Docs: `docs/architecture.md`, `docs/data.md`, `docs/analysis.md`, `docs/technical-debt.md`, `docs/vision.md`, `docs/token-efficiency.md`, `docs/creator-data-onboarding.md`.
