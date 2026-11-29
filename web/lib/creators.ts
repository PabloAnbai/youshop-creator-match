// Server-side catalog lookup and cross-platform identity matching.
import campaignsData from "@/public/data/campaigns.json";
import publicCreatorsData from "@/public/data/public-creators.json";
import {
  resolveCatalogMatchForYouTubeChannel,
  type LiveYouTubeChannelCandidate,
} from "./identity-resolution";
import { buildCreatorsFromPublicProfiles, createCreatorLookup } from "./public-creator-adapter";
import type { Campaign, CatalogIdentityMatch, Creator, PublicCreator } from "./types";

const catalogCreators = buildCreatorsFromPublicProfiles(publicCreatorsData as PublicCreator[]);
const findCreator = createCreatorLookup(catalogCreators);
const campaigns = campaignsData as Campaign[];

const campaignById = new Map(campaigns.map((c) => [c.id.toLowerCase(), c]));

const creatorByYouTubeHandle = new Map<string, Creator>();
for (const creator of catalogCreators) {
  for (const profile of creator.profiles) {
    if (profile.platform === "youtube") {
      creatorByYouTubeHandle.set(profile.handle.trim().toLowerCase(), creator);
    }
  }
}

export function getCreator(slug: string): Creator | undefined {
  return findCreator(slug);
}

export function getAllCatalogCreators(): Creator[] {
  return catalogCreators;
}

export function findCatalogCreatorByYouTubeHandle(handle: string | null): Creator | undefined {
  if (!handle) return undefined;
  const normalized = handle.trim().toLowerCase();
  const withAt = normalized.startsWith("@") ? normalized : `@${normalized}`;
  return creatorByYouTubeHandle.get(withAt);
}

export function resolveYouTubeIdentityInCatalog(
  candidate: LiveYouTubeChannelCandidate,
): CatalogIdentityMatch | null {
  return resolveCatalogMatchForYouTubeChannel(candidate, catalogCreators);
}

export function getCampaign(id: string | null | undefined): Campaign | undefined {
  if (typeof id !== "string" || !id) return undefined;
  return campaignById.get(id.toLowerCase());
}

export function getAllCampaigns(): Campaign[] {
  return campaigns;
}
