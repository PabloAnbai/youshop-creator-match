import {
  CHANNELS,
  NICHES,
  type CampaignFilterProfile,
  type Channel,
  type Niche,
  type ProductTypeFilter,
} from "./types";

const KEY = "youshop:filter-profile";

export const EMPTY_PROFILE: CampaignFilterProfile = {
  campaignId: null,
  productType: "all",
  niches: [],
  channels: [],
};

function parseProductType(value: unknown): ProductTypeFilter {
  return value === "fisico" || value === "digital" ? value : "all";
}

export function loadProfile(): CampaignFilterProfile {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return EMPTY_PROFILE;
    return {
      campaignId: typeof raw.campaignId === "string" ? raw.campaignId : null,
      productType: parseProductType(raw.productType),
      niches: Array.isArray(raw.niches) ? raw.niches.filter((n: Niche) => NICHES.includes(n)) : [],
      channels: Array.isArray(raw.channels)
        ? raw.channels.filter((c: Channel) => CHANNELS.includes(c))
        : [],
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

export function saveProfile(profile: CampaignFilterProfile) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(profile));
  } catch {}
}
