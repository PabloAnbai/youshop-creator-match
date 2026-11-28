// Server-side catalog lookup: bundled directly so serverless routes never rely on runtime file fetches.
import campaignsData from "@/public/data/campaigns.json";
import publicCreatorsData from "@/public/data/public-creators.json";
import { buildCreatorsFromPublicProfiles, createCreatorLookup } from "./public-creator-adapter";
import type { Campaign, Creator, PublicCreator } from "./types";

const findCreator = createCreatorLookup(
  buildCreatorsFromPublicProfiles(publicCreatorsData as PublicCreator[]),
);
const campaigns = campaignsData as Campaign[];

const campaignById = new Map(campaigns.map((c) => [c.id.toLowerCase(), c]));

export function getCreator(slug: string): Creator | undefined {
  return findCreator(slug);
}

export function getCampaign(id: string | null | undefined): Campaign | undefined {
  if (typeof id !== "string" || !id) return undefined;
  return campaignById.get(id.toLowerCase());
}
