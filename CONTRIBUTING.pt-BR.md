# Como contribuir com o YouShop Creator Match

Issues e pull requests devem focar o MVP YouShop: perfis públicos, match com campanhas sintéticas, transparência dos indicadores simulados ou experiência Next.js.

Antes de enviar uma alteração no site, rode:

```bash
cd web
npm test
npm run lint
npm run build
```

Se alterar `pipeline/generate_creators.py`, execute o gerador e confira se os JSONs continuam consistentes com a fonte. Não inclua credenciais no repositório. Dados de perfis públicos precisam de URL de fonte e data de checagem; não infira métricas comerciais nem sugira endosso.
