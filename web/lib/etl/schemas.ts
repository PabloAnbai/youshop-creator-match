// Canonical ETL schemas and runtime validation powered by Zod.
// Preserves unavailable counts as null (never coerces missing metrics to 0).
import { z } from "zod";
import { CHANNELS, NICHES } from "../types";

export const PlatformSchema = z.enum(["youtube", "instagram", "tiktok"]);
export type Platform = z.infer<typeof PlatformSchema>;

export const PlatformConnectionStatusSchema = z.enum([
  "active_public_api",
  "requires_creator_oauth",
]);
export type PlatformConnectionStatus = z.infer<typeof PlatformConnectionStatusSchema>;

export const PlatformConnectionStateSchema = z.object({
  platform: PlatformSchema,
  apiName: z.string(),
  status: PlatformConnectionStatusSchema,
  authMethod: z.string(),
  scopes: z.array(z.string()),
  availableCapabilities: z.array(z.string()),
  limitations: z.array(z.string()),
});
export type PlatformConnectionState = z.infer<typeof PlatformConnectionStateSchema>;

export const NormalizedCreatorProfileSchema = z.object({
  platform: PlatformSchema,
  externalId: z.string().min(1),
  handle: z.string().nullable(),
  title: z.string().min(1),
  description: z.string(),
  country: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().url(),
  publishedAt: z.string(),
  subscriberCount: z.number().int().nonnegative().nullable(),
  totalViews: z.number().int().nonnegative().nullable(),
  totalContentItems: z.number().int().nonnegative().nullable(),
  sourceApi: z.literal("YouTube Data API v3"),
  observedAt: z.string(),
  catalogSlug: z.string().nullable().default(null),
});
export type NormalizedCreatorProfile = z.infer<typeof NormalizedCreatorProfileSchema>;

export const NormalizedContentItemSchema = z.object({
  platform: PlatformSchema,
  externalId: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  publishedAt: z.string(),
  views: z.number().int().nonnegative().nullable(),
  likes: z.number().int().nonnegative().nullable(),
  commentsCount: z.number().int().nonnegative().nullable(),
  thumbnailUrl: z.string().nullable(),
});
export type NormalizedContentItem = z.infer<typeof NormalizedContentItemSchema>;

// Strictly minimized audience sample: no commenter identifiers or account metadata.
export const NormalizedAudienceSampleSchema = z.object({
  text: z.string().min(1),
  publishedAt: z.string(),
});
export type NormalizedAudienceSample = z.infer<typeof NormalizedAudienceSampleSchema>;

// Safe parser for numeric strings/numbers returned by external APIs.
// Preserves missing/hidden/invalid values as null instead of 0.
export function parseOptionalNonNegativeInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

const ThumbnailCandidateSchema = z
  .object({
    url: z.string().optional(),
  })
  .passthrough();

const ThumbnailsMapSchema = z
  .object({
    high: ThumbnailCandidateSchema.optional(),
    medium: ThumbnailCandidateSchema.optional(),
    default: ThumbnailCandidateSchema.optional(),
  })
  .passthrough();

export const YouTubeChannelItemSchema = z
  .object({
    id: z.string().min(1),
    snippet: z
      .object({
        title: z.string().min(1),
        description: z.string().optional().default(""),
        customUrl: z.string().optional(),
        publishedAt: z.string().min(1),
        country: z.string().optional(),
        thumbnails: ThumbnailsMapSchema.optional(),
      })
      .passthrough(),
    statistics: z
      .object({
        hiddenSubscriberCount: z.boolean().optional(),
        subscriberCount: z.union([z.string(), z.number()]).optional(),
        viewCount: z.union([z.string(), z.number()]).optional(),
        videoCount: z.union([z.string(), z.number()]).optional(),
      })
      .passthrough(),
    contentDetails: z
      .object({
        relatedPlaylists: z
          .object({
            uploads: z.string().min(1),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough();

export const YouTubeChannelsListSchema = z
  .object({
    items: z.array(z.unknown()).optional().default([]),
    nextPageToken: z.string().optional(),
  })
  .passthrough();

export const YouTubeSearchListSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z
              .object({
                channelId: z.string().min(1).optional(),
              })
              .passthrough()
              .optional(),
          })
          .passthrough(),
      )
      .optional()
      .default([]),
    nextPageToken: z.string().optional(),
  })
  .passthrough();

export const YouTubePlaylistItemsListSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            contentDetails: z
              .object({
                videoId: z.string().min(1).optional(),
              })
              .passthrough()
              .optional(),
          })
          .passthrough(),
      )
      .optional()
      .default([]),
    nextPageToken: z.string().optional(),
  })
  .passthrough();

export const YouTubeVideoItemSchema = z
  .object({
    id: z.string().min(1),
    snippet: z
      .object({
        title: z.string().min(1),
        description: z.string().optional().default(""),
        publishedAt: z.string().min(1),
        thumbnails: ThumbnailsMapSchema.optional(),
      })
      .passthrough(),
    statistics: z
      .object({
        viewCount: z.union([z.string(), z.number()]).optional(),
        likeCount: z.union([z.string(), z.number()]).optional(),
        commentCount: z.union([z.string(), z.number()]).optional(),
      })
      .passthrough()
      .optional()
      .default({}),
  })
  .passthrough();

export const YouTubeVideosListSchema = z
  .object({
    items: z.array(z.unknown()).optional().default([]),
  })
  .passthrough();

export const YouTubeCommentThreadsListSchema = z
  .object({
    items: z.array(z.unknown()).optional().default([]),
    nextPageToken: z.string().optional(),
  })
  .passthrough();

export const CreatorSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Digite pelo menos 2 caracteres para buscar um creator.")
    .max(120, "A busca deve ter no máximo 120 caracteres."),
});

export const YouTubeAnalyzeRequestSchema = z
  .object({
    queryOrHandle: z.string().trim().min(1).max(160).optional(),
    handle: z.string().trim().min(1).max(160).optional(),
    channelId: z
      .string()
      .trim()
      .regex(/^UC[A-Za-z0-9_-]{22}$/, "Channel ID do YouTube inválido.")
      .optional(),
    campaignId: z.string().trim().min(1).max(80).nullable().optional(),
    consentConfirmed: z.boolean().optional(),
    consent: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.channelId || data.queryOrHandle || data.handle), {
    message: "Informe o nome, @handle, URL ou ID do canal do YouTube.",
  })
  .refine((data) => data.consentConfirmed === true || data.consent === true, {
    message: "Confirme a autorização e base legal para prosseguir com a análise.",
  });

const NicheEnumSchema = z.enum(NICHES as [string, ...string[]]);
const ChannelEnumSchema = z.enum(CHANNELS as [string, ...string[]]);

export const CampaignFilterProfileSchema = z.object({
  campaignId: z.string().nullable().optional().default(null),
  productType: z.enum(["all", "fisico", "digital"]).optional().default("all"),
  niches: z.array(NicheEnumSchema).default([]),
  channels: z.array(ChannelEnumSchema).default([]),
});

export const ExplainRequestSchema = z.object({
  slug: z.string().trim().min(1),
  campaignId: z.string().trim().min(1).nullable().optional(),
  profile: CampaignFilterProfileSchema,
});
