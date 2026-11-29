"""Generate YouShop Creator Match campaign reference data and validate public-creators.json.

Standard library only. Writes:
- web/public/data/campaigns.json (6 reference campaigns)

Validates:
- web/public/data/public-creators.json (schema, HTTPS URLs, handle/URL consistency, checkedAt)
"""

from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web" / "public" / "data"

VALID_NICHES = {
    "cosmeticos",
    "cuidados-pessoais",
    "suplementos",
    "fitness",
    "cursos",
    "produtividade",
    "softwares",
    "tech",
    "moda",
    "acessorios",
}

VALID_CHANNELS = {
    "instagram",
    "tiktok",
    "youtube",
    "blog",
    "comunidades",
    "trafego-pago",
}

VALID_MATURITIES = {"iniciante", "em-crescimento", "recorrente"}
VALID_PUBLIC_PLATFORMS = {"instagram", "tiktok", "youtube"}
PLATFORM_HOSTS = {
    "instagram": {"instagram.com", "www.instagram.com"},
    "tiktok": {"tiktok.com", "www.tiktok.com"},
    "youtube": {"youtube.com", "www.youtube.com"},
}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

CAMPAIGNS = [
    {
        "id": "serum-vitamina-c-glowlab",
        "name": "Sérum Facial Vitamina C 15%",
        "brand": "GlowLab Dermocosméticos",
        "productType": "fisico",
        "niches": ["cosmeticos", "cuidados-pessoais"],
        "preferredChannels": ["instagram", "tiktok", "youtube"],
        "recommendedMaturities": ["em-crescimento", "recorrente"],
        "ticketBrl": 119,
        "commissionRate": 18,
        "goal": "Gerar demonstrações de textura, rotina diurna e prova de uso contínuo com cupom rastreável.",
        "complianceAlert": "Proibido prometer clareamento clínico ou cura de melasma; exigir identificação #publi e uso cosmético.",
        "description": "Produto físico de recompra rápida com foco em rotina de skincare acessível e demonstração visual.",
    },
    {
        "id": "creatina-ultrafit-300g",
        "name": "Creatina Monohidratada Pura 300g",
        "brand": "UltraFit Nutrição",
        "productType": "fisico",
        "niches": ["suplementos", "fitness"],
        "preferredChannels": ["tiktok", "instagram", "youtube"],
        "recommendedMaturities": ["iniciante", "em-crescimento", "recorrente"],
        "ticketBrl": 98,
        "commissionRate": 15,
        "goal": "Escalar vendas recorrentes entre praticantes de treino com conteúdo educativo sobre dosagem e pureza.",
        "complianceAlert": "Não fazer alegações terapêuticas ou prometer ganho muscular garantido; respeitar limites da ANVISA.",
        "description": "Suplemento de alta recorrência com laudo técnico e forte apelo em comparativos de custo por dose.",
    },
    {
        "id": "formacao-produtividade-ia",
        "name": "Formação Produtividade & IA na Prática",
        "brand": "Escola Fluxo Digital",
        "productType": "digital",
        "niches": ["cursos", "produtividade", "tech"],
        "preferredChannels": ["youtube", "blog", "comunidades", "instagram"],
        "recommendedMaturities": ["em-crescimento", "recorrente"],
        "ticketBrl": 297,
        "commissionRate": 35,
        "goal": "Converter profissionais buscando automação de rotina com aulas demonstrativas e estudos de caso reais.",
        "complianceAlert": "Vedado prometer renda extra garantida ou enriquecimento rápido; alto cuidado para evitar estornos.",
        "description": "Curso digital com 7 dias de garantia incondicional e alta sensibilidade à expectativa gerada no pré-venda.",
    },
    {
        "id": "flowdesk-crm-autonomos",
        "name": "FlowDesk CRM para Autônomos e PMEs",
        "brand": "FlowDesk SaaS",
        "productType": "digital",
        "niches": ["softwares", "produtividade", "tech"],
        "preferredChannels": ["youtube", "blog", "comunidades", "trafego-pago"],
        "recommendedMaturities": ["em-crescimento", "recorrente"],
        "ticketBrl": 89,
        "commissionRate": 25,
        "goal": "Atrair assinantes em teste gratuito por meio de tutoriais práticos, templates e comparativos de ferramentas.",
        "complianceAlert": "Deixar claro planos gratuitos vs. pagos e regras de cancelamento para reduzir chargeback na renovação.",
        "description": "Software B2B/prosumer com comissão recorrente por assinatura ativa via link rastreável.",
    },
    {
        "id": "capsula-essential-wear",
        "name": "Coleção Cápsula Essential Wear",
        "brand": "Ateliê Urbano",
        "productType": "fisico",
        "niches": ["moda", "acessorios"],
        "preferredChannels": ["instagram", "tiktok", "comunidades"],
        "recommendedMaturities": ["iniciante", "em-crescimento", "recorrente"],
        "ticketBrl": 189,
        "commissionRate": 14,
        "goal": "Impulsionar combinações de guarda-roupa versátil com provador real, tabela de medidas e caimento.",
        "complianceAlert": "Informar corretamente tecido, modelagem e política de troca para evitar devoluções por tamanho.",
        "description": "Moda básica premium com foco em versatilidade, vídeo curto de provador e baixa taxa de devolução.",
    },
    {
        "id": "kit-cronograma-capilar-pro",
        "name": "Kit Cronograma Capilar Botânico",
        "brand": "Raiz Viva",
        "productType": "fisico",
        "niches": ["cuidados-pessoais", "cosmeticos"],
        "preferredChannels": ["tiktok", "instagram", "comunidades"],
        "recommendedMaturities": ["iniciante", "em-crescimento"],
        "ticketBrl": 149,
        "commissionRate": 20,
        "goal": "Ativar micro-creators com alta proximidade de comunidade para demonstrar etapas de hidratação e nutrição.",
        "complianceAlert": "Sinalizar parceria paga (#publi) e diferenciar resultado estético de tratamento dermatológico.",
        "description": "Kit de cuidados pessoais com margem atrativa para creators em crescimento e comunidades de autocuidado.",
    },
]


def _assert_https_url(url: str, label: str) -> urlparse:
    assert isinstance(url, str) and url.startswith("https://"), f"{label} must be an HTTPS URL: {url!r}"
    parsed = urlparse(url)
    assert parsed.netloc, f"{label} missing host: {url!r}"
    return parsed


def _assert_handle_matches_url(platform: str, handle: str, url: str, slug: str) -> None:
    assert isinstance(handle, str) and handle.startswith("@") and len(handle) > 1, (
        f"{slug}: invalid handle {handle!r}"
    )
    parsed = _assert_https_url(url, f"{slug} ({platform}) url")
    assert parsed.netloc.lower() in PLATFORM_HOSTS[platform], (
        f"{slug}: unexpected host {parsed.netloc!r} for {platform}"
    )
    path_segment = parsed.path.strip("/").split("/")[0].lower()
    bare_handle = handle.lstrip("@").lower()
    if platform == "instagram":
        assert path_segment == bare_handle, f"{slug}: handle {handle} does not match {url}"
    else:
        assert path_segment in {f"@{bare_handle}", bare_handle}, (
            f"{slug}: handle {handle} does not match {url}"
        )


def validate_campaigns() -> None:
    assert len(CAMPAIGNS) >= 6
    seen_ids: set[str] = set()
    for campaign in CAMPAIGNS:
        cid = campaign["id"]
        assert cid not in seen_ids, f"Duplicate campaign id: {cid}"
        seen_ids.add(cid)
        assert campaign["productType"] in {"fisico", "digital"}
        assert set(campaign["niches"]).issubset(VALID_NICHES)
        assert set(campaign["preferredChannels"]).issubset(VALID_CHANNELS)
        assert set(campaign["recommendedMaturities"]).issubset(VALID_MATURITIES)


def validate_public_creators() -> int:
    public_path = OUT_DIR / "public-creators.json"
    assert public_path.exists(), f"Missing {public_path}"
    records = json.loads(public_path.read_text(encoding="utf-8"))
    assert isinstance(records, list) and len(records) > 0, "public-creators.json must be a non-empty list"

    seen_slugs: set[str] = set()
    for record in records:
        slug = record.get("slug")
        assert isinstance(slug, str) and slug.strip(), "Record missing slug"
        assert slug not in seen_slugs, f"Duplicate slug in public-creators.json: {slug}"
        seen_slugs.add(slug)

        assert isinstance(record.get("name"), str) and record["name"].strip(), f"{slug}: missing name"
        assert isinstance(record.get("category"), str) and record["category"].strip(), f"{slug}: missing category"

        checked_at = record.get("checkedAt")
        assert isinstance(checked_at, str) and DATE_RE.match(checked_at), f"{slug}: invalid checkedAt {checked_at!r}"
        dt.date.fromisoformat(checked_at)

        _assert_https_url(record.get("sourceUrl", ""), f"{slug} sourceUrl")

        ig = record.get("instagramProfile")
        if ig is not None:
            assert isinstance(ig, dict), f"{slug}: invalid instagramProfile"
            _assert_handle_matches_url("instagram", ig.get("handle", ""), ig.get("url", ""), slug)

        profiles = record.get("profiles")
        assert isinstance(profiles, list) and len(profiles) >= 1, f"{slug}: profiles must be non-empty"
        for profile in profiles:
            platform = profile.get("platform")
            assert platform in VALID_PUBLIC_PLATFORMS, f"{slug}: invalid platform {platform!r}"
            _assert_handle_matches_url(platform, profile.get("handle", ""), profile.get("url", ""), slug)

    return len(records)


def main() -> None:
    validate_campaigns()
    public_count = validate_public_creators()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "campaigns.json").write_text(
        json.dumps(CAMPAIGNS, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Generated {len(CAMPAIGNS)} campaign references in {OUT_DIR} "
        f"and validated {public_count} public creator records."
    )


if __name__ == "__main__":
    main()
