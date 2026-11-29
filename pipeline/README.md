# Pipeline de dados do YouShop

O script ativo é `validate_catalog.py`, escrito somente com a biblioteca padrão do Python. Ele:

- gera e valida `web/public/data/campaigns.json`, usado pela aplicação como referência de campanhas da YouShop;
- valida consistência de schema, URLs HTTPS, correspondência entre `@handle` e URL, `sourceUrl` e `checkedAt` (`YYYY-MM-DD`) em `web/public/data/public-creators.json` (sem inventar nem gerar perfis simulados de creators).

A lista atual de perfis públicos fica em `web/public/data/public-creators.json` e é mantida manualmente. Cada conta precisa de URL pública, URL de fonte e data de checagem, e métricas comerciais nunca devem ser inferidas ou fabricadas como fatos.

Para validar a geração de campanhas e o diretório público:

```bash
python3 pipeline/validate_catalog.py
git diff --exit-code -- web/public/data/campaigns.json
cd web
npm test
npm run lint
npm run build
```
