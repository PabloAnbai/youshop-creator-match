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
const youtubeHandleByLookupKey = new Map<string, string>();

function normalizeLookupText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

for (const creator of catalogCreators) {
  const youtubeProfile = creator.profiles.find((p) => p.platform === "youtube");
  if (youtubeProfile) {
    const ytHandle = youtubeProfile.handle.trim();
    creatorByYouTubeHandle.set(ytHandle.toLowerCase(), creator);

    // Map catalog name, slug, and all known handles to the official YouTube @handle
    // so searches for catalogued creators can use channels.list (1 unit) instead of search.list (100 units).
    const keys = [
      normalizeLookupText(creator.name),
      normalizeLookupText(creator.slug),
      ...creator.profiles.flatMap((p) => {
        const bare = normalizeLookupText(p.handle.replace(/^@/, ""));
        return [bare, `@${bare}`];
      }),
    ];
    for (const key of keys) {
      if (key && !youtubeHandleByLookupKey.has(key)) {
        youtubeHandleByLookupKey.set(key, ytHandle);
      }
    }
  }
}

export function findCatalogYouTubeHandleByQuery(query: string | null | undefined): string | null {
  if (!query) return null;
  const normalized = normalizeLookupText(query);
  if (!normalized) return null;
  return youtubeHandleByLookupKey.get(normalized) ?? null;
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
