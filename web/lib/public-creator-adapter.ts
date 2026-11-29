import {
  evaluateCuratedGroupIdentity,
  normalizeProfileUrl,
} from "./identity-resolution";
import type { Creator, IdentityResolutionSummary, Niche, PublicCreator } from "./types";

const CATEGORY_NICHES: Record<string, Niche[]> = {
  Beleza: ["cosmeticos", "cuidados-pessoais"],
  "Cinema e entretenimento": ["entretenimento"],
  "Ciência e cultura pop": ["educacao", "entretenimento"],
  "Ciência e educação": ["educacao", "cursos"],
  Comédia: ["entretenimento"],
  "Cultura pop": ["entretenimento", "tech"],
  Entretenimento: ["entretenimento"],
  Finanças: ["produtividade", "cursos"],
  Games: ["tech", "entretenimento"],
  Lifestyle: ["moda", "acessorios"],
  Música: ["entretenimento"],
  Tecnologia: ["tech", "softwares"],
  "Tecnologia e entretenimento": ["tech", "entretenimento"],
};

function createPublicProfileCreator(
  records: PublicCreator[],
  identityResolution: IdentityResolutionSummary,
): Creator {
  const first = records[0];
  const profiles = new Map(
    records.flatMap((record) =>
      record.profiles.map((profile) => [profile.platform, profile] as const),
    ),
  );
  const socialProfiles = [...profiles.values()];
  const channels = [...new Set(socialProfiles.map((profile) => profile.platform))];
  const niches = CATEGORY_NICHES[first.category] ?? ["entretenimento"];

  return {
    id: `public-${first.slug}`,
    slug: first.slug,
    name: first.name,
    handle: socialProfiles[0]?.handle ?? `@${first.slug}`,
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
      "Confirmar requisitos de divulgação publicitária e uso de #publi (CONAR).",
      "Definir link exclusivo rastreável YouShop e regras de comissão antes da ativação.",
    ],
    category: first.category,
    sourceUrl: first.sourceUrl,
    checkedAt: first.checkedAt,
    identityResolution,
  };
}

function canonicalCreatorIdentity(record: PublicCreator): string {
  const instagramUrl = record.instagramProfile?.url?.trim();
  if (instagramUrl) {
    return `ig:${normalizeProfileUrl(instagramUrl)}`;
  }
  const firstProfile = record.profiles[0];
  if (firstProfile?.url) {
    return `${firstProfile.platform}:${normalizeProfileUrl(firstProfile.url)}`;
  }
  return `slug:${record.slug.trim().toLowerCase()}`;
}

export function buildCreatorsFromPublicProfiles(records: PublicCreator[]): Creator[] {
  const grouped = new Map<string, PublicCreator[]>();
  for (const record of records) {
    const identity = canonicalCreatorIdentity(record);
    const group = grouped.get(identity) ?? [];
    group.push(record);
    grouped.set(identity, group);
  }

  return [...grouped.values()].flatMap((group) => {
    const evaluation = evaluateCuratedGroupIdentity(group);
    if (group.length > 1 && evaluation.decision !== "auto_link") {
      return group.map((record) =>
        createPublicProfileCreator([record], evaluateCuratedGroupIdentity([record])),
      );
    }
    return [createPublicProfileCreator(group, evaluation)];
  });
}

export function createCreatorLookup(creators: Creator[]): (slug: string) => Creator | undefined {
  const creatorsBySlug = new Map(creators.map((creator) => [creator.slug.toLowerCase(), creator]));
  return (slug) => creatorsBySlug.get(slug.toLowerCase());
}
