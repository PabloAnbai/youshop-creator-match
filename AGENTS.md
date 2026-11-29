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
