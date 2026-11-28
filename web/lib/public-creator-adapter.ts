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

function createPublicProfileCreator(records: PublicCreator[]): Creator {
  const first = records[0];
  const profiles = new Map(
    records.flatMap((record) => record.profiles.map((profile) => [profile.platform, profile] as const)),
  );
  const socialProfiles = [...profiles.values()];
  const channels = [...new Set(socialProfiles.map((profile) => profile.platform))];
  const niches = CATEGORY_NICHES[first.category] ?? [];

  return {
    id: `public-${first.slug}`,
    slug: first.slug,
    name: first.name,
    handle: socialProfiles[0].handle,
    profiles: socialProfiles,
    city: "Não informada",
    niches,
    channels,
    bestFormats: channels.map((channel) => {
      if (channel === "instagram") return "Stories e Reels";
      if (channel === "tiktok") return "Vídeo curto";
      return "Vídeo explicativo";
    }),
    summary: `Perfil público catalogado na categoria ${first.category}.`,
    briefingChecklist: [
      "Validar dados e audiência diretamente com a pessoa antes de qualquer campanha.",
      "Confirmar requisitos de divulgação publicitária e uso de #publi.",
      "Definir métricas contratuais e rastreamento antes da ativação.",
    ],
    category: first.category,
    sourceUrl: first.sourceUrl,
    checkedAt: first.checkedAt,
  };
}

function canonicalInstagramIdentity(record: PublicCreator): string {
  return record.instagramProfile.url.replace(/\/+$/, "").toLowerCase();
}

export function buildCreatorsFromPublicProfiles(records: PublicCreator[]): Creator[] {
  const grouped = new Map<string, PublicCreator[]>();
  for (const record of records) {
    const identity = canonicalInstagramIdentity(record);
    const group = grouped.get(identity) ?? [];
    group.push(record);
    grouped.set(identity, group);
  }

  return [...grouped.values()].flatMap((group) => {
    const profileUrlsByPlatform = new Map<string, Set<string>>();
    for (const record of group) {
      for (const profile of record.profiles) {
        const urls = profileUrlsByPlatform.get(profile.platform) ?? new Set<string>();
        urls.add(profile.url.replace(/\/+$/, "").toLowerCase());
        profileUrlsByPlatform.set(profile.platform, urls);
      }
    }

    const hasConflictingProfiles = [...profileUrlsByPlatform.values()].some((urls) => urls.size > 1);
    return hasConflictingProfiles
      ? group.map((record) => createPublicProfileCreator([record]))
      : [createPublicProfileCreator(group)];
  });
}

export function createCreatorLookup(creators: Creator[]): (slug: string) => Creator | undefined {
  const creatorsBySlug = new Map(creators.map((creator) => [creator.slug.toLowerCase(), creator]));
  return (slug) => creatorsBySlug.get(slug.toLowerCase());
}
