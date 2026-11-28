# Contributing to YouShop Creator Match

Issues and pull requests should focus on the YouShop demo: creator profiles, synthetic campaign matching, transparent simulated metrics, or the Next.js experience.

Before submitting a website change, run:

```bash
cd web
npm test
npm run lint
npm run build
```

If changing `pipeline/generate_creators.py`, run it and confirm its generated JSON is consistent with the source. Do not put credentials in the repository. Public profile data must include a source URL and check date; do not infer commercial metrics or imply endorsement.
