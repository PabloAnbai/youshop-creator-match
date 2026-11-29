# Contributing to YouShop Creator Match

Issues and pull requests should focus on the YouShop MVP: public creator directory curation, deterministic campaign matching, official YouTube Data API v3 ETL, transparent governance/LGPD safeguards, or the Next.js experience.

Before submitting a website change, run:

```bash
cd web
npm test
npm run lint
npm run build
```

If changing `pipeline/validate_catalog.py`, run it and confirm `web/public/data/campaigns.json` and `web/public/data/public-creators.json` pass validation cleanly. Do not put credentials in the repository. Public profile data must include a source URL and check date; do not infer commercial metrics or imply endorsement.
