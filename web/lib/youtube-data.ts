import type { CreatorChannel, PublicComment, PublicVideo } from "./creator-analysis";

const YOUTUBE_API = "https://www.googleapis.com/youtube/v3";
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_VIDEOS = 20;
const COMMENT_VIDEO_LIMIT = 4;
const MAX_COMMENTS_PER_VIDEO = 100;
const MAX_COMMENT_LENGTH = 800;
const MAX_THUMBNAIL_BYTES = 1_000_000;

type YouTubeErrorPayload = {
  error?: {
    message?: string;
    errors?: { reason?: string }[];
  };
};

type ResolvedYouTubeChannel = CreatorChannel & { uploadsPlaylistId: string };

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
  constructor(handle: string) {
    super(`No public YouTube channel was found for ${handle}.`);
    this.name = "CreatorNotFoundError";
  }
}

export class InvalidYouTubeHandleError extends Error {
  constructor() {
    super("Enter a YouTube handle, for example @GoogleDevelopers.");
    this.name = "InvalidYouTubeHandleError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, context: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new YouTubeApiError(`YouTube returned an invalid ${context} response.`, 502);
  }
  return value;
}

function requireString(value: unknown, context: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new YouTubeApiError(`YouTube response is missing ${context}.`, 502);
  }
  return value;
}

function optionalCount(value: unknown): number | null {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function apiKey(): string {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  if (!key) throw new YouTubeConfigurationError();
  return key;
}

function cleanHandle(input: string): string {
  const handle = input.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(handle)) {
    throw new InvalidYouTubeHandleError();
  }
  return handle;
}

async function requestYouTube(
  resource: string,
  params: Record<string, string>,
): Promise<unknown> {
  const url = new URL(`${YOUTUBE_API}/${resource}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("key", apiKey());

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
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

function parseChannelStats(value: unknown, requestedHandle: string): ResolvedYouTubeChannel {
  const item = requireRecord(value, "channel");
  const snippet = requireRecord(item.snippet, "channel snippet");
  const statistics = requireRecord(item.statistics, "channel statistics");
  const contentDetails = requireRecord(item.contentDetails, "channel content details");
  const relatedPlaylists = requireRecord(contentDetails.relatedPlaylists, "uploads playlist");
  const id = requireString(item.id, "channel ID");
  return {
    id,
    title: requireString(snippet.title, "channel title"),
    handle: `@${requestedHandle}`,
    description: typeof snippet.description === "string" ? snippet.description.slice(0, 2_000) : "",
    url: `https://www.youtube.com/channel/${encodeURIComponent(id)}`,
    publishedAt: requireString(snippet.publishedAt, "channel creation date"),
    subscriberCount:
      statistics.hiddenSubscriberCount === true ? null : optionalCount(statistics.subscriberCount),
    totalViews: optionalCount(statistics.viewCount),
    totalVideos: optionalCount(statistics.videoCount),
    uploadsPlaylistId: requireString(relatedPlaylists.uploads, "uploads playlist ID"),
  };
}

function parseVideo(value: unknown): PublicVideo {
  const item = requireRecord(value, "video");
  const snippet = requireRecord(item.snippet, "video snippet");
  const statistics = requireRecord(item.statistics, "video statistics");
  const thumbnails = isRecord(snippet.thumbnails) ? snippet.thumbnails : {};
  const selectedThumbnail = [thumbnails.high, thumbnails.medium, thumbnails.default]
    .map((candidate) => (isRecord(candidate) ? candidate.url : null))
    .find((candidate): candidate is string => typeof candidate === "string" && candidate.length > 0);

  return {
    id: requireString(item.id, "video ID"),
    title: requireString(snippet.title, "video title").slice(0, 300),
    description: typeof snippet.description === "string" ? snippet.description.slice(0, 1_000) : "",
    publishedAt: requireString(snippet.publishedAt, "video publish date"),
    views: optionalCount(statistics.viewCount),
    likes: optionalCount(statistics.likeCount),
    comments: optionalCount(statistics.commentCount),
    thumbnailUrl: selectedThumbnail ?? null,
  };
}

function topLevelComment(value: unknown): PublicComment | null {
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
  return {
    text,
    publishedAt: typeof commentSnippet.publishedAt === "string" ? commentSnippet.publishedAt : "",
  };
}

async function listComments(videoId: string): Promise<PublicComment[]> {
  const payload = await requestYouTube("commentThreads", {
    part: "snippet",
    videoId,
    maxResults: String(MAX_COMMENTS_PER_VIDEO),
    order: "time",
    textFormat: "plainText",
  });
  const response = requireRecord(payload, "comment threads");
  if (!Array.isArray(response.items)) {
    throw new YouTubeApiError("YouTube returned an invalid comments list.", 502);
  }
  return response.items.flatMap((item) => {
    const parsed = topLevelComment(item);
    return parsed ? [parsed] : [];
  });
}

export type ThumbnailImage = {
  videoId: string;
  mimeType: string;
  data: string;
};

async function downloadThumbnail(video: PublicVideo): Promise<ThumbnailImage | null> {
  if (!video.thumbnailUrl) return null;
  const url = new URL(video.thumbnailUrl);
  if (url.protocol !== "https:" || url.hostname !== "i.ytimg.com") return null;

  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok || !response.body) return null;

  const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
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

  return {
    videoId: video.id,
    mimeType,
    data: Buffer.concat(chunks).toString("base64"),
  };
}

export async function collectYouTubeCreatorData(inputHandle: string): Promise<{
  channel: CreatorChannel;
  videos: PublicVideo[];
  comments: PublicComment[];
  thumbnails: ThumbnailImage[];
  thumbnailsAvailable: number;
}> {
  const handle = cleanHandle(inputHandle);
  const channelPayload = await requestYouTube("channels", {
    part: "id,snippet,statistics,contentDetails",
    forHandle: `@${handle}`,
  });
  const channelResponse = requireRecord(channelPayload, "channel list");
  if (!Array.isArray(channelResponse.items)) {
    throw new YouTubeApiError("YouTube returned an invalid channel list.", 502);
  }
  if (channelResponse.items.length === 0) throw new CreatorNotFoundError(`@${handle}`);

  const channel = parseChannelStats(channelResponse.items[0], handle);
  const playlistPayload = await requestYouTube("playlistItems", {
    part: "contentDetails",
    playlistId: channel.uploadsPlaylistId,
    maxResults: String(MAX_VIDEOS),
  });
  const playlistResponse = requireRecord(playlistPayload, "uploads playlist");
  if (!Array.isArray(playlistResponse.items)) {
    throw new YouTubeApiError("YouTube returned an invalid uploads playlist.", 502);
  }
  const videoIds = playlistResponse.items.flatMap((item) => {
    if (!isRecord(item) || !isRecord(item.contentDetails)) return [];
    return typeof item.contentDetails.videoId === "string" ? [item.contentDetails.videoId] : [];
  });

  let videos: PublicVideo[] = [];
  if (videoIds.length > 0) {
    const videosPayload = await requestYouTube("videos", {
      part: "snippet,statistics",
      id: videoIds.join(","),
    });
    const videosResponse = requireRecord(videosPayload, "video list");
    if (!Array.isArray(videosResponse.items)) {
      throw new YouTubeApiError("YouTube returned an invalid video list.", 502);
    }
    videos = videosResponse.items.map(parseVideo);
  }

  const commentResults = await Promise.all(
    videos.slice(0, COMMENT_VIDEO_LIMIT).map(async (video) => {
      try {
        return await listComments(video.id);
      } catch (error) {
        if (error instanceof YouTubeApiError && error.reason === "commentsDisabled") return [];
        throw error;
      }
    }),
  );
  const comments = commentResults.flat().slice(0, 120);

  const recentForVision = videos.slice(0, 3);
  const thumbnailResults = await Promise.allSettled(recentForVision.map(downloadThumbnail));
  const thumbnails = thumbnailResults.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );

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
    videos,
    comments,
    thumbnails,
    thumbnailsAvailable: recentForVision.filter((video) => video.thumbnailUrl !== null).length,
  };
}
