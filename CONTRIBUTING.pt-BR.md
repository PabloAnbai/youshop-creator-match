# Como contribuir com o YouShop Creator Match

Issues e pull requests devem focar o MVP YouShop: curadoria do diretório público de creators, match determinístico de campanhas, pipeline ETL oficial da YouTube Data API v3, governança/LGPD ou experiência Next.js.

Antes de enviar uma alteração no site, rode:

```bash
cd web
npm test
npm run lint
npm run build
```

Se alterar `pipeline/validate_catalog.py`, execute o validador e confira se `web/public/data/campaigns.json` e `web/public/data/public-creators.json` passam na validação. Não inclua credenciais no repositório. Dados de perfis públicos precisam de URL de fonte e data de checagem; não infira métricas comerciais nem sugira endosso.
