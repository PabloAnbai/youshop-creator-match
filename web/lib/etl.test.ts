// Unit tests for ETL HTTP resilience, Zod schemas, pagination, search hydration, and OAuth contracts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchWithRetry, TtlCache } from "./etl/http-client.ts";
import { PLATFORM_CAPABILITIES } from "./etl/providers/oauth-providers.ts";
import {
  clearYouTubeProviderCache,
  collectYouTubeCreatorData,
  InvalidYouTubeHandleError,
  parseYouTubeInput,
  searchYouTubeChannels,
} from "./etl/providers/youtube-provider.ts";
import {
  CreatorSearchQuerySchema,
  parseOptionalNonNegativeInt,
  YouTubeAnalyzeRequestSchema,
} from "./etl/schemas.ts";

test("parseYouTubeInput recognizes channel IDs, URLs, handles, and free-text names", () => {
  assert.deepEqual(parseYouTubeInput("UC1234567890123456789012"), {
    kind: "channelId",
    value: "UC1234567890123456789012",
  });
  assert.deepEqual(parseYouTubeInput("https://www.youtube.com/channel/UC1234567890123456789012"), {
    kind: "channelId",
    value: "UC1234567890123456789012",
  });
  assert.deepEqual(parseYouTubeInput("https://youtube.com/@GoogleDevelopers/videos"), {
    kind: "handle",
    value: "@GoogleDevelopers",
  });
  assert.deepEqual(parseYouTubeInput("@niinasecrets"), {
    kind: "handle",
    value: "@niinasecrets",
  });
  assert.deepEqual(parseYouTubeInput("Manual do Mundo"), {
    kind: "query",
    value: "Manual do Mundo",
  });
  assert.throws(() => parseYouTubeInput("https://evil.example/@test"), InvalidYouTubeHandleError);
  assert.throws(() => parseYouTubeInput("x"), InvalidYouTubeHandleError);
});

test("fetchWithRetry retries transient 429 and 503 with exponential backoff and stops on 404", async () => {
  const previousFetch = globalThis.fetch;
  const delays: number[] = [];
  let calls = 0;

  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) {
      return new Response("rate limited", { status: 429, headers: { "retry-after": "1" } });
    }
    if (calls === 2) {
      return new Response("service unavailable", { status: 503 });
    }
    return Response.json({ ok: true }, { status: 200 });
  };

  try {
    const res = await fetchWithRetry(
      "https://www.googleapis.com/youtube/v3/channels",
      {},
      {
        maxAttempts: 4,
        baseDelayMs: 200,
        maxDelayMs: 2_000,
        sleep: async (ms) => {
          delays.push(ms);
        },
        random: () => 0.5,
      },
    );
    assert.equal(res.status, 200);
    assert.equal(calls, 3);
    assert.equal(delays.length, 2);
    assert.equal(delays[0], 1_000); // honored Retry-After: 1
    assert.ok(delays[1] >= 200);
  } finally {
    globalThis.fetch = previousFetch;
  }

  // Non-retryable 404 must not be retried
  let notFoundCalls = 0;
  globalThis.fetch = async () => {
    notFoundCalls++;
    return new Response("not found", { status: 404 });
  };
  try {
    const res = await fetchWithRetry(
      "https://www.googleapis.com/youtube/v3/channels",
      {},
      { maxAttempts: 3, sleep: async () => undefined },
    );
    assert.equal(res.status, 404);
    assert.equal(notFoundCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("TtlCache stores, expires, and evicts entries", () => {
  let now = 1_000;
  const cache = new TtlCache<string, string>(500, 2, () => now);
  cache.set("a", "1");
  cache.set("b", "2");
  assert.equal(cache.get("a"), "1");
  cache.set("c", "3");
  assert.equal(cache.size, 2);
  assert.equal(cache.get("a"), undefined);
  now += 600;
  assert.equal(cache.get("b"), undefined);
});

test("searchYouTubeChannels hydrates search.list via channels.list, preserves hidden subscribers as null, and caches", async () => {
  clearYouTubeProviderCache();
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "test-api-key";
  let fetchCalls = 0;

  globalThis.fetch = async (input) => {
    fetchCalls++;
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/search")) {
      assert.equal(url.searchParams.get("type"), "channel");
      assert.equal(url.searchParams.get("q"), "Manual do Mundo");
      return Response.json({
        items: [{ id: { channelId: "UC1111111111111111111111" } }],
      });
    }
    if (url.pathname.endsWith("/channels")) {
      assert.equal(url.searchParams.get("id"), "UC1111111111111111111111");
      return Response.json({
        items: [{
          id: "UC1111111111111111111111",
          snippet: {
            title: "Manual do Mundo",
            customUrl: "@manualdomundo",
            description: "Ciência e tecnologia",
            country: "BR",
            publishedAt: "2008-07-24T00:00:00Z",
          },
          statistics: {
            hiddenSubscriberCount: true,
            subscriberCount: "0",
            viewCount: "4000000000",
            videoCount: "2500",
          },
          contentDetails: { relatedPlaylists: { uploads: "UU1111111111111111111111" } },
        }],
      });
    }
    throw new Error(`Unexpected URL: ${url.pathname}`);
  };

  try {
    const first = await searchYouTubeChannels("Manual do Mundo");
    assert.equal(first.length, 1);
    assert.equal(first[0].handle, "@manualdomundo");
    assert.equal(first[0].country, "BR");
    assert.equal(first[0].subscriberCount, null); // hiddenSubscriberCount must stay null, never 0
    assert.equal(first[0].totalViews, 4_000_000_000);
    assert.equal(fetchCalls, 2);

    // Second identical search hits TTL cache
    const second = await searchYouTubeChannels("Manual do Mundo");
    assert.equal(second.length, 1);
    assert.equal(fetchCalls, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previousKey;
  }
});

test("collectYouTubeCreatorData paginates playlistItems and commentThreads via nextPageToken", async () => {
  clearYouTubeProviderCache();
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "test-api-key";

  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/channels")) {
      return Response.json({
        items: [{
          id: "UC2222222222222222222222",
          snippet: {
            title: "Paginated Channel",
            customUrl: "@paginated",
            description: "Desc",
            publishedAt: "2021-01-01T00:00:00Z",
          },
          statistics: { subscriberCount: "5000", viewCount: "50000", videoCount: "3" },
          contentDetails: { relatedPlaylists: { uploads: "UU222" } },
        }],
      });
    }
    if (url.pathname.endsWith("/playlistItems")) {
      const token = url.searchParams.get("pageToken");
      if (!token) {
        return Response.json({
          items: [{ contentDetails: { videoId: "v1" } }],
          nextPageToken: "page-2",
        });
      }
      return Response.json({
        items: [{ contentDetails: { videoId: "v2" } }],
      });
    }
    if (url.pathname.endsWith("/videos")) {
      return Response.json({
        items: ["v1", "v2"].map((id) => ({
          id,
          snippet: { title: `Video ${id}`, description: "d", publishedAt: "2026-11-20T00:00:00Z" },
          statistics: { viewCount: "1000", likeCount: "50", commentCount: "10" },
        })),
      });
    }
    if (url.pathname.endsWith("/commentThreads")) {
      const videoId = url.searchParams.get("videoId");
      if (videoId === "v1" && !url.searchParams.get("pageToken")) {
        return Response.json({
          items: [{
            snippet: {
              topLevelComment: {
                snippet: { textDisplay: "Page 1 comment", publishedAt: "2026-11-26T00:00:00Z" },
              },
            },
          }],
          nextPageToken: "c-page-2",
        });
      }
      if (videoId === "v1" && url.searchParams.get("pageToken") === "c-page-2") {
        return Response.json({
          items: [{
            snippet: {
              topLevelComment: {
                snippet: { textDisplay: "Page 2 comment", publishedAt: "2026-11-27T00:00:00Z" },
              },
            },
          }],
        });
      }
      return Response.json({ items: [] });
    }
    throw new Error(`Unexpected URL: ${url.pathname}`);
  };

  try {
    const data = await collectYouTubeCreatorData({ channelId: "UC2222222222222222222222" });
    assert.deepEqual(
      data.videos.map((v) => v.id),
      ["v1", "v2"],
    );
    assert.deepEqual(
      data.comments.map((c) => c.text),
      ["Page 1 comment", "Page 2 comment"],
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previousKey;
  }
});

test("Zod schemas and OAuth platform capabilities enforce strict governance contracts", () => {
  assert.equal(parseOptionalNonNegativeInt(undefined), null);
  assert.equal(parseOptionalNonNegativeInt(""), null);
  assert.equal(parseOptionalNonNegativeInt("42"), 42);

  assert.equal(CreatorSearchQuerySchema.safeParse({ q: "a" }).success, false);
  assert.equal(CreatorSearchQuerySchema.safeParse({ q: "Niina Secrets" }).success, true);

  assert.equal(
    YouTubeAnalyzeRequestSchema.safeParse({ queryOrHandle: "@niinasecrets", consentConfirmed: false }).success,
    false,
  );
  assert.equal(
    YouTubeAnalyzeRequestSchema.safeParse({
      channelId: "UC1234567890123456789012",
      campaignId: "serum-vitamina-c-glowlab",
      consentConfirmed: true,
    }).success,
    true,
  );

  const yt = PLATFORM_CAPABILITIES.find((p) => p.platform === "youtube");
  const ig = PLATFORM_CAPABILITIES.find((p) => p.platform === "instagram");
  const tt = PLATFORM_CAPABILITIES.find((p) => p.platform === "tiktok");
  assert.equal(yt?.status, "active_public_api");
  assert.equal(ig?.status, "requires_creator_oauth");
  assert.equal(tt?.status, "requires_creator_oauth");
});
