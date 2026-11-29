// Contract types for YouShop Creator Match.

export type Niche =
  | "cosmeticos"
  | "cuidados-pessoais"
  | "suplementos"
  | "fitness"
  | "cursos"
  | "educacao"
  | "produtividade"
  | "softwares"
  | "tech"
  | "moda"
  | "acessorios"
  | "entretenimento";

export type Channel =
  | "instagram"
  | "tiktok"
  | "youtube"
  | "blog"
  | "comunidades"
  | "trafego-pago";

export type ProductTypeFilter = "all" | "fisico" | "digital";

export type Campaign = {
  id: string;
  name: string;
  brand: string;
  productType: "fisico" | "digital";
  niches: Niche[];
  preferredChannels: Channel[];
  recommendedMaturities?: string[];
  ticketBrl: number;
  commissionRate: number;
  goal: string;
  complianceAlert: string;
  description: string;
};

export type PublicInstagramProfile = {
  handle: string;
  url: string;
};

export type PublicCreatorPlatform = "instagram" | "tiktok" | "youtube";

export type CreatorSocialProfile = {
  platform: PublicCreatorPlatform;
  handle: string;
  url: string;
};

export type IdentitySignalCode =
  | "tax_id_exact"
  | "oauth_account_exact"
  | "email_exact"
  | "phone_exact"
  | "same_platform_exact"
  | "declared_cross_link"
  | "curated_anchor_exact"
  | "handle_exact_cross_platform"
  | "handle_similar"
  | "name_high_similarity"
  | "name_medium_similarity"
  | "category_aligned"
  | "platform_conflict"
  | "homonym_guard";

export type IdentitySignal = {
  code: IdentitySignalCode;
  weight: number;
  label: string;
  evidence: string;
};

export type IdentityDecision =
  | "verified_exact"
  | "auto_link"
  | "suggest_review"
  | "keep_separate";

export type IdentityResolutionSummary = {
  confidenceScore: number;
  decision: IdentityDecision;
  ownershipVerified: boolean;
  signals: IdentitySignal[];
  guardrailNote: string;
};

export type CatalogIdentityMatch = {
  catalogSlug: string;
  catalogName: string;
  category: string;
  matchedPlatforms: PublicCreatorPlatform[];
  confidenceScore: number;
  decision: "auto_link" | "suggest_review";
  ownershipVerified: false;
  signals: IdentitySignal[];
  guardrailNote: string;
};

export type Creator = {
  id: string;
  slug: string;
  name: string;
  handle: string;
  profiles: CreatorSocialProfile[];
  city: string;
  niches: Niche[];
  channels: Channel[];
  bestFormats: string[];
  summary: string;
  briefingChecklist: string[];
  category: string;
  sourceUrl: string;
  checkedAt: string;
  identityResolution?: IdentityResolutionSummary;
};

export type PublicCreator = {
  slug: string;
  name: string;
  category: string;
  instagramProfile?: PublicInstagramProfile;
  profiles: CreatorSocialProfile[];
  sourceUrl: string;
  checkedAt: string;
};

export type CampaignFilterProfile = {
  campaignId: string | null;
  productType: ProductTypeFilter;
  niches: Niche[];
  channels: Channel[];
};

export type RankedCreator = {
  creator: Creator;
  score: number;
  reasons: string[];
  matchedNiches: Niche[];
  matchedChannels: Channel[];
};

export type ExplainRequest = {
  slug: string;
  campaignId?: string | null;
  profile: CampaignFilterProfile;
};

export type ExplainAnalysis = {
  whyMatch: string;
  suggestedAngle: string;
  briefingIdeas: string[];
  attentionAndEthics: string[];
};

export type ExplainResponse =
  | ({
      ok: true;
      source: "gemini" | "fallback";
      model: string;
      fallbackReason?: "missing_api_key" | "rate_limited" | "api_error" | "invalid_format";
    } & ExplainAnalysis)
  | {
      ok: false;
      error: "not_found" | "bad_request" | "rate_limited";
      message: string;
    };

export const NICHES: Niche[] = [
  "cosmeticos",
  "cuidados-pessoais",
  "suplementos",
  "fitness",
  "cursos",
  "educacao",
  "produtividade",
  "softwares",
  "tech",
  "moda",
  "acessorios",
  "entretenimento",
];

export const PHYSICAL_PRODUCT_NICHES: readonly Niche[] = [
  "cosmeticos",
  "cuidados-pessoais",
  "suplementos",
  "fitness",
  "moda",
  "acessorios",
];

export const DIGITAL_PRODUCT_NICHES: readonly Niche[] = [
  "cursos",
  "educacao",
  "produtividade",
  "softwares",
  "tech",
];

export const CHANNELS: Channel[] = [
  "instagram",
  "tiktok",
  "youtube",
  "blog",
  "comunidades",
  "trafego-pago",
];

export const PUBLIC_DIRECTORY_CHANNELS: readonly PublicCreatorPlatform[] = [
  "instagram",
  "tiktok",
  "youtube",
];
