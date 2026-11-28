import type { Creator, Niche, PublicCreator } from "./types";

const CATEGORY_NICHES: Record<string, Niche[]> = {
  Beleza: ["cosmeticos", "cuidados-pessoais"],
  "Cinema e entretenimento": ["cursos"],
  "Ciência e cultura pop": ["tech", "cursos"],
  "Ciência e educação": ["tech", "cursos"],
  Comédia: ["cursos"],
  "Cultura pop": ["tech", "cursos"],
  Entretenimento: ["cursos"],
  Finanças: ["produtividade", "cursos"],
  Games: ["tech"],
  Lifestyle: ["moda", "acessorios"],
  Música: ["cursos"],
  Tecnologia: ["tech", "softwares"],
  "Tecnologia e entretenimento": ["tech", "cursos"],
};

function stableSeed(value: string): number {
  let seed = 0;
  for (const character of value) {
    seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
  }
  return seed;
}

function createSimulatedCreator(records: PublicCreator[]): Creator {
  const first = records[0];
  const seed = stableSeed(first.slug);
  const profiles = new Map(
    records.flatMap((record) => record.profiles.map((profile) => [profile.platform, profile] as const)),
  );
  const channels = [...profiles.keys()];
  const niches = CATEGORY_NICHES[first.category] ?? [];
  const tiers = ["baixo", "medio", "alto"] as const;
  const maturityLevels = ["iniciante", "em-crescimento", "recorrente"] as const;
  const clicks = 1000 + (seed % 9000);
  const conversions = Math.max(1, Math.round(clicks * (2 + (seed % 4)) / 100));

  return {
    id: `public-${first.slug}`,
    slug: first.slug,
    name: first.name,
    handle: first.instagramProfile.handle,
    instagramProfile: first.instagramProfile,
    city: "Não informada",
    followers: 50000 + (seed % 900000),
    niches,
    channels,
    maturity: maturityLevels[seed % maturityLevels.length],
    engagementRate: 2 + (seed % 71) / 10,
    estimatedConversionTier: tiers[seed % tiers.length],
    avgConversionNote:
      "Conversões e vendas são simuladas para demonstração e não representam dados deste perfil.",
    avgMonthlySales: 10 + (seed % 240),
    refundOrChargebackRisk: tiers[(seed >>> 2) % tiers.length],
    adComplianceScore: 65 + (seed % 36),
    disclosureNotes:
      "A conformidade publicitária não foi auditada; este indicador é apenas uma simulação.",
    bestFormats: channels.map((channel) => {
      if (channel === "instagram") return "Stories e Reels (formato de exemplo)";
      if (channel === "tiktok") return "Vídeo curto (formato de exemplo)";
      return "Vídeo explicativo (formato de exemplo)";
    }),
    summary: `Perfil público de ${first.category}. Classificação e indicadores de desempenho são simulados para demonstração.`,
    audienceProfile:
      "Não verificado; a segmentação de público é simulada e não descreve a audiência real deste perfil.",
    commissionModel: "Modelo de comissão simulado; não representa uma proposta ou contrato real.",
    recentPerformance: {
      period: "Dados simulados para demonstração",
      clicks,
      conversions,
      approvalRate: 60 + (seed % 41),
      avgTicketBrl: 50 + (seed % 350),
    },
    briefingChecklist: [
      "Validar dados e audiência diretamente com a pessoa antes de qualquer campanha.",
      "Confirmar requisitos de divulgação publicitária e uso de #publi.",
      "Não apresentar métricas simuladas como resultados reais.",
    ],
    simulated: true,
  };
}

export function buildCreatorsFromPublicProfiles(records: PublicCreator[]): Creator[] {
  const grouped = new Map<string, PublicCreator[]>();
  for (const record of records) {
    const group = grouped.get(record.name) ?? [];
    group.push(record);
    grouped.set(record.name, group);
  }

  return [...grouped.values()].map(createSimulatedCreator);
}

export function createCreatorLookup(creators: Creator[]): (slug: string) => Creator | undefined {
  const creatorsBySlug = new Map(creators.map((creator) => [creator.slug.toLowerCase(), creator]));
  return (slug) => creatorsBySlug.get(slug.toLowerCase());
}
