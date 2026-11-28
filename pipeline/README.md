# Pipeline de dados do YouShop

O pipeline ativo é `generate_creators.py`, escrito somente com a biblioteca padrão do Python. Ele valida e gera:

- `web/public/data/campaigns.json`, usado pela aplicação;
- `web/public/data/creators.json`, catálogo sintético legado mantido para compatibilidade e demonstração.

A lista atual de perfis públicos fica em `web/public/data/public-creators.json` e é mantida separadamente. Ela não é criada pelo gerador sintético: cada conta precisa de uma URL pública e de uma data de checagem, e métricas comerciais não podem ser inferidas ou fabricadas como fatos.

Os coletores e o `build.py` que antes ocupavam esta pasta analisavam repositórios open source para o OpenDoor e geravam `projects.json`. Eles foram arquivados em `archive/opendoor/pipeline/` porque não produzem dados de creators ou campanhas do YouShop.

Para validar a geração:

```bash
python3 pipeline/generate_creators.py
git diff --exit-code -- web/public/data/creators.json web/public/data/campaigns.json
cd web
npm test
npm run lint
npm run build
```
