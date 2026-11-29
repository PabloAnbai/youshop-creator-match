// Deterministic creator filtering and ranking for YouShop Creator Match.
import { CHANNEL_LABELS, NICHE_LABELS, PRODUCT_TYPE_LABELS } from "./labels";
import {
  DIGITAL_PRODUCT_NICHES,
  PHYSICAL_PRODUCT_NICHES,
  type Campaign,
  type CampaignFilterProfile,
  type Channel,
  type Creator,
  type Niche,
  type RankedCreator,
} from "./types";

function nichesForProductType(productType: CampaignFilterProfile["productType"]): Niche[] {
  if (productType === "fisico") return [...PHYSICAL_PRODUCT_NICHES];
  if (productType === "digital") return [...DIGITAL_PRODUCT_NICHES];
  return [];
}

export function rankCreators(
  creators: Creator[],
  profile: CampaignFilterProfile,
  campaign?: Campaign | null,
): RankedCreator[] {
  const productTypeNiches =
    profile.niches.length === 0 && !campaign ? nichesForProductType(profile.productType) : [];

  const targetNiches: Niche[] =
    profile.niches.length > 0
      ? profile.niches
      : campaign?.niches ?? productTypeNiches;

  const targetChannels: Channel[] =
    profile.channels.length > 0 ? profile.channels : campaign?.preferredChannels ?? [];

  const ranked: RankedCreator[] = [];

  for (const creator of creators) {
    // If productType is explicitly set alongside a campaign or niches, still require alignment with it.
    if (profile.productType !== "all") {
      const allowedByType = nichesForProductType(profile.productType);
      if (!creator.niches.some((n) => allowedByType.includes(n))) {
        continue;
      }
    }

    const matchedNiches = creator.niches.filter((n) => targetNiches.includes(n));
    if (targetNiches.length > 0 && matchedNiches.length === 0) continue;

    const matchedChannels = creator.channels.filter((ch) => targetChannels.includes(ch));
    if (profile.channels.length > 0 && matchedChannels.length === 0) continue;

    // 1. Category/niche alignment (up to 50 pts)
    const nicheScore =
      targetNiches.length > 0
        ? Math.round((matchedNiches.length / Math.min(targetNiches.length, 2)) * 44) + 6
        : 34;
    const clampedNiche = Math.min(50, nicheScore);

    // 2. Public platform alignment (up to 35 pts)
    const channelScore =
      targetChannels.length > 0
        ? Math.round((matchedChannels.length / Math.min(targetChannels.length, 2)) * 35)
        : 24;
    const clampedChannel = Math.min(35, channelScore);

    const score = Math.max(
      0,
      Math.min(100, clampedNiche + clampedChannel + (creator.category ? 15 : 0)),
    );

    const reasons: string[] = [];
    if (matchedNiches.length > 0) {
      reasons.push(`atua em ${matchedNiches.map((n) => NICHE_LABELS[n]).join(" e ")}`);
    }
    if (matchedChannels.length > 0) {
      reasons.push(`presente em ${matchedChannels.map((c) => CHANNEL_LABELS[c]).join(" + ")}`);
    }
    if (profile.productType !== "all") {
      reasons.push(`aderente a ${PRODUCT_TYPE_LABELS[profile.productType].toLowerCase()}`);
    }

    ranked.push({
      creator,
      score,
      reasons,
      matchedNiches,
      matchedChannels,
    });
  }

  return ranked.sort(
    (a, b) =>
      b.score - a.score ||
      b.creator.niches.length - a.creator.niches.length ||
      b.creator.channels.length - a.creator.channels.length ||
      a.creator.name.localeCompare(b.creator.name, "pt-BR"),
  );
}
