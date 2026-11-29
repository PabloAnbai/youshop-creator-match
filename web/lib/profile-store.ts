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

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return [];
  const items = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item): item is T => allowed.includes(item as T));
  return [...new Set(items)];
}

export function profileFromSearchParams(params: URLSearchParams): CampaignFilterProfile | null {
  const hasAny =
    params.has("campaignId") ||
    params.has("productType") ||
    params.has("niches") ||
    params.has("channels");
  if (!hasAny) return null;

  const rawCampaignId = params.get("campaignId")?.trim() || null;
  return {
    campaignId: rawCampaignId,
    productType: parseProductType(params.get("productType")),
    niches: parseList(params.get("niches"), NICHES),
    channels: parseList(params.get("channels"), CHANNELS),
  };
}

export function profileToSearchParams(profile: CampaignFilterProfile): URLSearchParams {
  const params = new URLSearchParams();
  if (profile.campaignId) params.set("campaignId", profile.campaignId);
  if (profile.productType !== "all") params.set("productType", profile.productType);
  if (profile.niches.length > 0) params.set("niches", profile.niches.join(","));
  if (profile.channels.length > 0) params.set("channels", profile.channels.join(","));
  return params;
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
