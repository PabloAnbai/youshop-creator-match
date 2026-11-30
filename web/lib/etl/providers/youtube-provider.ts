// YouTube Data API v3 ETL provider:
// Extract (resilient HTTP + pagination via nextPageToken + TTL cache),
// Transform (Zod validation + schema normalization + LGPD comment minimization),
// Load (normalized profiles & dataset ready for deterministic metrics + Gemini semantic analysis).
import type { CreatorChannel, PublicComment, PublicVideo } from "../../creator-analysis";
import { fetchWithRetry, mapWithConcurrency, TtlCache, type RetryOptions } from "../http-client";
import {
  parseOptionalNonNegativeInt,
  YouTubeChannelItemSchema,
  YouTubeChannelsListSchema,
  YouTubeCommentThreadsListSchema,
  YouTubePlaylistItemsListSchema,
  YouTubeSearchListSchema,
  YouTubeVideoItemSchema,
  YouTubeVideosListSchema,
  type NormalizedCreatorProfile,
} from "../schemas";

const YOUTUBE_API = "https://www.googleapis.com/youtube/v3";
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_VIDEOS = 20;
const COMMENT_VIDEO_LIMIT = 4;
const MAX_COMMENTS_PER_VIDEO = 100;
const MAX_TOTAL_COMMENTS = 120;
const MAX_COMMENT_LENGTH = 800;
const MAX_THUMBNAIL_BYTES = 1_000_000;
const MAX_THUMBNAIL_REDIRECTS = 2;
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1_000;

export function isAllowedThumbnailUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" && /^(?:i\d*|img)\.ytimg\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
}

const searchCache = new TtlCache<string, NormalizedCreatorProfile[]>(SEARCH_CACHE_TTL_MS, 120);

export function clearYouTubeProviderCache(): void {
  searchCache.clear();
}

type YouTubeErrorPayload = {
  error?: {
    message?: string;
    errors?: { reason?: string }[];
  };
};

type ResolvedYouTubeChannel = CreatorChannel & {
  uploadsPlaylistId: string;
  country: string | null;
  avatarUrl: string | null;
  observedAt: string;
};

export type ThumbnailImage = {
  videoId: string;
  mimeType: string;
  data: string;
};

export type ParsedYouTubeInput =
  | { kind: "channelId"; value: string }
  | { kind: "handle"; value: string }
  | { kind: "query"; value: string };

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string | null = null,
  ) {
    super(message);
    this.name = "YouTubeApiError";
  }
}

export class YouTubeConfigurationError extends Error {
  constructor() {
    super("YOUTUBE_API_KEY is not configured.");
    this.name = "YouTubeConfigurationError";
  }
}

export class CreatorNotFoundError extends Error {
  constructor(target: string) {
    super(`No public YouTube channel was found for ${target}.`);
    this.name = "CreatorNotFoundError";
  }
}

export class InvalidYouTubeHandleError extends Error {
  constructor(
    message = "Informe um nome de canal, @handle, URL do YouTube ou Channel ID (UC...) válido.",
  ) {
    super(message);
    this.name = "InvalidYouTubeHandleError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function apiKey(): string {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  if (!key) throw new YouTubeConfigurationError();
  return key;
}

const CHANNEL_ID_PATTERN = /^UC[A-Za-z0-9_-]{22}$/;
const HANDLE_BODY_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

export function parseYouTubeInput(rawInput: string): ParsedYouTubeInput {
  const trimmed = rawInput.trim();
  if (trimmed.length < 2 || trimmed.length > 160) {
    throw new InvalidYouTubeHandleError();
  }

  if (CHANNEL_ID_PATTERN.test(trimmed)) {
    return { kind: "channelId", value: trimmed };
  }

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) || /^(www\.|m\.)?youtube\.com\//i.test(trimmed);

  if (looksLikeUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    } catch {
      throw new InvalidYouTubeHandleError("URL do YouTube inválida.");
    }

    if (!YOUTUBE_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
      throw new InvalidYouTubeHandleError("Use uma URL oficial do YouTube (youtube.com/@... ou youtube.com/channel/UC...).");
    }

    const segments = parsedUrl.pathname.split("/").filter(Boolean);
    if (segments[0] === "channel" && segments[1] && CHANNEL_ID_PATTERN.test(segments[1])) {
      return { kind: "channelId", value: segments[1] };
    }
    if (segments[0]?.startsWith("@")) {
      const handleBody = decodeURIComponent(segments[0]).slice(1);
      if (HANDLE_BODY_PATTERN.test(handleBody)) {
        return { kind: "handle", value: `@${handleBody}` };
      }
      throw new InvalidYouTubeHandleError("Handle inválido na URL do YouTube.");
    }
    throw new InvalidYouTubeHandleError(
      "URL do YouTube não reconhecida. Use youtube.com/@handle ou youtube.com/channel/UC....",
    );
  }

  if (trimmed.startsWith("@")) {
    const body = trimmed.slice(1);
    if (!HANDLE_BODY_PATTERN.test(body)) {
      throw new InvalidYouTubeHandleError("Handle inválido. Exemplo: @GoogleDevelopers.");
    }
    return { kind: "handle", value: `@${body}` };
  }

  return { kind: "query", value: trimmed };
}

async function requestYouTube(
  resource: string,
  params: Record<string, string>,
  retryOptions?: RetryOptions,
): Promise<unknown> {
  const url = new URL(`${YOUTUBE_API}/${resource}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("key", apiKey());

  let response: Response;
  try {
    response = await fetchWithRetry(
      url,
      {
        cache: "no-store",
        headers: { Accept: "application/json" },
      },
      {
        maxAttempts: 3,
        baseDelayMs: 250,
        maxDelayMs: 3_000,
        timeoutMs: REQUEST_TIMEOUT_MS,
        ...retryOptions,
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") throw error;
    throw new YouTubeApiError("Could not reach the YouTube Data API.", 502, "network_error");
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorPayload = isRecord(payload) ? (payload as YouTubeErrorPayload) : null;
    const reason = errorPayload?.error?.errors?.[0]?.reason ?? null;
    const message = errorPayload?.error?.message ?? "The YouTube Data API request failed.";
    throw new YouTubeApiError(message, response.status, reason);
  }

  if (payload === null) {
    throw new YouTubeApiError("YouTube returned an invalid JSON response.", 502);
  }
  return payload;
}

function selectThumbnailUrl(
  thumbnails?: {
    high?: { url?: string };
    medium?: { url?: string };
    default?: { url?: string };
  },
): string | null {
  if (!thumbnails) return null;
  for (const candidate of [thumbnails.high?.url, thumbnails.medium?.url, thumbnails.default?.url]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

function normalizeHandle(customUrl: string | undefined, fallbackHandle?: string): string | null {
  const candidate = customUrl?.trim() || fallbackHandle?.trim();
  if (!candidate) return null;
  return candidate.startsWith("@") ? candidate : `@${candidate}`;
}

function parseChannelItem(raw: unknown, observedAt: string, fallbackHandle?: string): ResolvedYouTubeChannel {
  const parsed = YouTubeChannelItemSchema.safeParse(raw);
  if (!parsed.success) {
    throw new YouTubeApiError("YouTube returned an invalid channel payload.", 502);
  }

  const item = parsed.data;
  const handle = normalizeHandle(item.snippet.customUrl, fallbackHandle);
  const subscriberCount =
    item.statistics.hiddenSubscriberCount === true
      ? null
      : parseOptionalNonNegativeInt(item.statistics.subscriberCount);

  return {
    id: item.id,
    title: item.snippet.title,
    handle: handle ?? `channel/${item.id}`,
    description: item.snippet.description.slice(0, 2_000),
    url: handle
      ? `https://www.youtube.com/${encodeURIComponent(handle)}`
      : `https://www.youtube.com/channel/${encodeURIComponent(item.id)}`,
    publishedAt: item.snippet.publishedAt,
    subscriberCount,
    totalViews: parseOptionalNonNegativeInt(item.statistics.viewCount),
    totalVideos: parseOptionalNonNegativeInt(item.statistics.videoCount),
    uploadsPlaylistId: item.contentDetails.relatedPlaylists.uploads,
    country: item.snippet.country?.trim() || null,
    avatarUrl: selectThumbnailUrl(item.snippet.thumbnails),
    observedAt,
  };
}

function toNormalizedProfile(channel: ResolvedYouTubeChannel): NormalizedCreatorProfile {
  return {
    platform: "youtube",
    externalId: channel.id,
    handle: channel.handle.startsWith("@") ? channel.handle : null,
    title: channel.title,
    description: channel.description.slice(0, 400),
    country: channel.country,
    avatarUrl: channel.avatarUrl,
    profileUrl: channel.url,
    publishedAt: channel.publishedAt,
    subscriberCount: channel.subscriberCount,
    totalViews: channel.totalViews,
    totalContentItems: channel.totalVideos,
    sourceApi: "YouTube Data API v3",
    observedAt: channel.observedAt,
    catalogSlug: null,
  };
}

function parseVideoItem(raw: unknown): PublicVideo {
  const parsed = YouTubeVideoItemSchema.safeParse(raw);
  if (!parsed.success) {
    throw new YouTubeApiError("YouTube returned an invalid video payload.", 502);
  }
  const item = parsed.data;
  return {
    id: item.id,
    title: item.snippet.title.slice(0, 300),
    description: item.snippet.description.slice(0, 1_000),
    publishedAt: item.snippet.publishedAt,
    views: parseOptionalNonNegativeInt(item.statistics.viewCount),
    likes: parseOptionalNonNegativeInt(item.statistics.likeCount),
    comments: parseOptionalNonNegativeInt(item.statistics.commentCount),
    thumbnailUrl: selectThumbnailUrl(item.snippet.thumbnails),
  };
}

function parseAnonymizedComment(value: unknown): PublicComment | null {
  if (!isRecord(value) || !isRecord(value.snippet) || !isRecord(value.snippet.topLevelComment)) {
    return null;
  }
  const commentSnippet = value.snippet.topLevelComment.snippet;
  if (!isRecord(commentSnippet) || typeof commentSnippet.textDisplay !== "string") return null;
  const text = commentSnippet.textDisplay
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_COMMENT_LENGTH);
  if (!text) return null;
  // Strictly omit authorDisplayName, authorChannelId, and any personal identifier.
  return {
    text,
    publishedAt: typeof commentSnippet.publishedAt === "string" ? commentSnippet.publishedAt : "",
  };
}

async function fetchChannelsByParams(
  params: Record<string, string>,
  fallbackHandle?: string,
  retryOptions?: RetryOptions,
): Promise<ResolvedYouTubeChannel[]> {
  const payload = await requestYouTube(
    "channels",
    {
      part: "id,snippet,statistics,contentDetails",
      ...params,
    },
    retryOptions,
  );
  const parsedList = YouTubeChannelsListSchema.safeParse(payload);
  if (!parsedList.success) {
    throw new YouTubeApiError("YouTube returned an invalid channel list.", 502);
  }
  const observedAt = new Date().toISOString();
  return parsedList.data.items.map((item) => parseChannelItem(item, observedAt, fallbackHandle));
}

async function searchAndHydrateChannels(
  query: string,
  maxResults: number,
  retryOptions?: RetryOptions,
): Promise<ResolvedYouTubeChannel[]> {
  const searchPayload = await requestYouTube(
    "search",
    {
      part: "snippet",
      type: "channel",
      q: query,
      maxResults: String(Math.min(Math.max(1, maxResults), 10)),
    },
    retryOptions,
  );
  const parsedSearch = YouTubeSearchListSchema.safeParse(searchPayload);
  if (!parsedSearch.success) {
    throw new YouTubeApiError("YouTube returned an invalid channel search response.", 502);
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const item of parsedSearch.data.items) {
    const channelId = item.id?.channelId;
    if (channelId && !seen.has(channelId)) {
      seen.add(channelId);
      orderedIds.push(channelId);
    }
  }
  if (orderedIds.length === 0) return [];

  const hydrated = await fetchChannelsByParams(
    { id: orderedIds.join(",") },
    undefined,
    retryOptions,
  );
  const byId = new Map(hydrated.map((channel) => [channel.id, channel]));
  return orderedIds.flatMap((id) => {
    const match = byId.get(id);
    return match ? [match] : [];
  });
}

export async function searchYouTubeChannels(
  rawQuery: string,
  options: {
    maxResults?: number;
    bypassCache?: boolean;
    preferredHandle?: string | null;
    retryOptions?: RetryOptions;
  } = {},
): Promise<NormalizedCreatorProfile[]> {
  const parsedInput = parseYouTubeInput(rawQuery);
  const maxResults = options.maxResults ?? 6;
  const preferredHandle =
    parsedInput.kind === "query" && options.preferredHandle?.trim()
      ? options.preferredHandle.trim()
      : null;
  const cacheKey = `${parsedInput.kind}:${parsedInput.value.toLowerCase()}:${preferredHandle?.toLowerCase() ?? ""}:${maxResults}`;

  if (!options.bypassCache) {
    const cached = searchCache.get(cacheKey);
    if (cached) return cached;
  }

  let resolved: ResolvedYouTubeChannel[] = [];
  if (parsedInput.kind === "channelId") {
    resolved = await fetchChannelsByParams({ id: parsedInput.value }, undefined, options.retryOptions);
  } else if (parsedInput.kind === "handle") {
    resolved = await fetchChannelsByParams(
      { forHandle: parsedInput.value },
      parsedInput.value,
      options.retryOptions,
    );
    if (resolved.length === 0) {
      resolved = await searchAndHydrateChannels(parsedInput.value, maxResults, options.retryOptions);
    }
  } else {
    // Quota optimization: when the query matches a known YouTube @handle from the local catalog,
    // query channels.list directly (1 quota unit) before falling back to search.list (100 units).
    if (preferredHandle) {
      resolved = await fetchChannelsByParams(
        { forHandle: preferredHandle },
        preferredHandle,
        options.retryOptions,
      );
    }
    if (resolved.length === 0) {
      resolved = await searchAndHydrateChannels(parsedInput.value, maxResults, options.retryOptions);
    }
  }

  const normalized = resolved.map(toNormalizedProfile);
  if (!options.bypassCache && normalized.length > 0) {
    searchCache.set(cacheKey, normalized);
  }
  return normalized;
}

async function listRecentVideoIdsPaginated(
  uploadsPlaylistId: string,
  limit: number,
  retryOptions?: RetryOptions,
): Promise<string[]> {
  const videoIds: string[] = [];
  let pageToken: string | undefined;
  let pagesFetched = 0;

  while (videoIds.length < limit && pagesFetched < 4) {
    const remaining = limit - videoIds.length;
    const params: Record<string, string> = {
      part: "contentDetails",
      playlistId: uploadsPlaylistId,
      maxResults: String(Math.min(50, remaining)),
    };
    if (pageToken) params.pageToken = pageToken;

    const payload = await requestYouTube("playlistItems", params, retryOptions);
    const parsed = YouTubePlaylistItemsListSchema.safeParse(payload);
    if (!parsed.success) {
      throw new YouTubeApiError("YouTube returned an invalid uploads playlist.", 502);
    }

    for (const item of parsed.data.items) {
      const id = item.contentDetails?.videoId;
      if (id && !videoIds.includes(id)) {
        videoIds.push(id);
        if (videoIds.length >= limit) break;
      }
    }

    pageToken = parsed.data.nextPageToken;
    pagesFetched++;
    if (!pageToken || parsed.data.items.length === 0) break;
  }

  return videoIds;
}

async function listCommentsPaginated(
  videoId: string,
  limit: number,
  retryOptions?: RetryOptions,
): Promise<PublicComment[]> {
  const comments: PublicComment[] = [];
  let pageToken: string | undefined;
  let pagesFetched = 0;

  while (comments.length < limit && pagesFetched < 3) {
    const remaining = limit - comments.length;
    const params: Record<string, string> = {
      part: "snippet",
      videoId,
      maxResults: String(Math.min(100, remaining)),
      order: "time",
      textFormat: "plainText",
    };
    if (pageToken) params.pageToken = pageToken;

    const payload = await requestYouTube("commentThreads", params, retryOptions);
    const parsed = YouTubeCommentThreadsListSchema.safeParse(payload);
    if (!parsed.success) {
      throw new YouTubeApiError("YouTube returned an invalid comments list.", 502);
    }

    for (const item of parsed.data.items) {
      const anonymized = parseAnonymizedComment(item);
      if (anonymized) {
        comments.push(anonymized);
        if (comments.length >= limit) break;
      }
    }

    pageToken = parsed.data.nextPageToken;
    pagesFetched++;
    if (!pageToken || parsed.data.items.length === 0) break;
  }

  return comments;
}

async function fetchThumbnailBytes(initialUrl: string): Promise<{ mimeType: string; data: string } | null> {
  if (!isAllowedThumbnailUrl(initialUrl)) return null;
  let currentUrl = new URL(initialUrl);

  for (let hop = 0; hop <= MAX_THUMBNAIL_REDIRECTS; hop++) {
    const response = await fetch(currentUrl, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_THUMBNAIL_REDIRECTS) return null;
      const redirected = new URL(location, currentUrl);
      if (!isAllowedThumbnailUrl(redirected.toString())) return null;
      currentUrl = redirected;
      continue;
    }

    if (!response.ok || !response.body) return null;

    const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return null;
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_THUMBNAIL_BYTES) return null;

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_THUMBNAIL_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }

    if (length === 0) return null;
    return {
      mimeType,
      data: Buffer.concat(chunks).toString("base64"),
    };
  }

  return null;
}

async function downloadThumbnail(video: PublicVideo): Promise<ThumbnailImage | null> {
  if (!video.thumbnailUrl) return null;
  const candidates = [video.thumbnailUrl];
  if (/^[A-Za-z0-9_-]{6,20}$/.test(video.id)) {
    const fallbackMq = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
    if (fallbackMq !== video.thumbnailUrl) candidates.push(fallbackMq);
  }

  for (const candidate of candidates) {
    try {
      const fetched = await fetchThumbnailBytes(candidate);
      if (fetched) {
        return {
          videoId: video.id,
          mimeType: fetched.mimeType,
          data: fetched.data,
        };
      }
    } catch {
      // Try next safe thumbnail candidate if available.
    }
  }

  return null;
}

export type CollectYouTubeTarget =
  | string
  | {
      queryOrHandle?: string;
      channelId?: string;
    };

async function resolveTargetChannel(
  target: CollectYouTubeTarget,
  retryOptions?: RetryOptions,
): Promise<ResolvedYouTubeChannel> {
  if (typeof target === "object" && target.channelId) {
    const parsedId = parseYouTubeInput(target.channelId);
    if (parsedId.kind !== "channelId") {
      throw new InvalidYouTubeHandleError("Channel ID do YouTube inválido.");
    }
    const channels = await fetchChannelsByParams({ id: parsedId.value }, undefined, retryOptions);
    if (channels.length === 0) throw new CreatorNotFoundError(parsedId.value);
    return channels[0];
  }

  const raw = typeof target === "string" ? target : target.queryOrHandle ?? "";
  const parsed = parseYouTubeInput(raw);

  if (parsed.kind === "channelId") {
    const channels = await fetchChannelsByParams({ id: parsed.value }, undefined, retryOptions);
    if (channels.length === 0) throw new CreatorNotFoundError(parsed.value);
    return channels[0];
  }

  if (parsed.kind === "handle") {
    const channels = await fetchChannelsByParams(
      { forHandle: parsed.value },
      parsed.value,
      retryOptions,
    );
    if (channels.length > 0) return channels[0];
    const fallback = await searchAndHydrateChannels(parsed.value, 1, retryOptions);
    if (fallback.length === 0) throw new CreatorNotFoundError(parsed.value);
    return fallback[0];
  }

  const candidates = await searchAndHydrateChannels(parsed.value, 1, retryOptions);
  if (candidates.length === 0) throw new CreatorNotFoundError(parsed.value);
  return candidates[0];
}

export async function collectYouTubeCreatorData(
  target: CollectYouTubeTarget,
  options: { retryOptions?: RetryOptions } = {},
): Promise<{
  channel: CreatorChannel;
  normalizedProfile: NormalizedCreatorProfile;
  videos: PublicVideo[];
  comments: PublicComment[];
  thumbnails: ThumbnailImage[];
  thumbnailsAvailable: number;
}> {
  const channel = await resolveTargetChannel(target, options.retryOptions);
  const videoIds = await listRecentVideoIdsPaginated(
    channel.uploadsPlaylistId,
    MAX_VIDEOS,
    options.retryOptions,
  );

  let videos: PublicVideo[] = [];
  if (videoIds.length > 0) {
    const videosPayload = await requestYouTube(
      "videos",
      {
        part: "snippet,statistics",
        id: videoIds.join(","),
      },
      options.retryOptions,
    );
    const parsedVideos = YouTubeVideosListSchema.safeParse(videosPayload);
    if (!parsedVideos.success) {
      throw new YouTubeApiError("YouTube returned an invalid video list.", 502);
    }
    videos = parsedVideos.data.items.map(parseVideoItem);
  }

  const commentBatches = await mapWithConcurrency(
    videos.slice(0, COMMENT_VIDEO_LIMIT),
    2,
    async (video) => {
      try {
        return await listCommentsPaginated(video.id, MAX_COMMENTS_PER_VIDEO, options.retryOptions);
      } catch (error) {
        if (error instanceof YouTubeApiError && error.reason === "commentsDisabled") return [];
        throw error;
      }
    },
  );
  const comments = commentBatches.flat().slice(0, MAX_TOTAL_COMMENTS);

  const recentForVision = videos.slice(0, 3);
  const thumbnailResults = await mapWithConcurrency(recentForVision, 3, async (video) => {
    try {
      return await downloadThumbnail(video);
    } catch {
      return null;
    }
  });
  const thumbnails = thumbnailResults.filter((item): item is ThumbnailImage => item !== null);

  return {
    channel: {
      id: channel.id,
      title: channel.title,
      handle: channel.handle,
      description: channel.description,
      url: channel.url,
      publishedAt: channel.publishedAt,
      subscriberCount: channel.subscriberCount,
      totalViews: channel.totalViews,
      totalVideos: channel.totalVideos,
    },
    normalizedProfile: toNormalizedProfile(channel),
    videos,
    comments,
    thumbnails,
    thumbnailsAvailable: recentForVision.filter((video) => video.thumbnailUrl !== null).length,
  };
}
