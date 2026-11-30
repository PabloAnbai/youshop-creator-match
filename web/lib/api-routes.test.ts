import assert from "node:assert/strict";
import test from "node:test";
import { POST as postAnalyzeYouTube } from "@/app/api/analyze/youtube/route";
import { GET as getSearchCreators } from "@/app/api/creators/search/route";
import { POST as postExplain } from "@/app/api/explain/route";
import { GET as getOAuthCallback } from "@/app/api/oauth/[platform]/callback/route";
import { GET as getOAuthStart } from "@/app/api/oauth/[platform]/start/route";
import { getAllCatalogCreators } from "@/lib/creators";
import { oauthStateStore } from "@/lib/etl/providers/oauth-providers";
import { profileFromSearchParams, profileToSearchParams } from "@/lib/profile-store";
import { createAsyncRateLimiter, InMemoryRateLimitStore } from "@/lib/rate-limit";
import { clearYouTubeProviderCache } from "@/lib/youtube-data";

test("POST /api/explain returns 400, 404, 413, and 200 deterministic fallback with Cache-Control: no-store", async () => {
  const originalGemini = process.env.GEMINI_API_KEY;
  const originalGoogle = process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  try {
    const oversized = await postExplain(
      new Request("http://localhost/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "a".repeat(5_000) }),
      }),
    );
    assert.equal(oversized.status, 413);
    assert.equal(oversized.headers.get("cache-control"), "no-store");

    const badReq = await postExplain(
      new Request("http://localhost/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "" }),
      }),
    );
    assert.equal(badReq.status, 400);

    const notFound = await postExplain(
      new Request("http://localhost/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "creator-que-nao-existe",
          profile: { campaignId: null, productType: "all", niches: [], channels: [] },
        }),
      }),
    );
    assert.equal(notFound.status, 404);

    const firstCreator = getAllCatalogCreators()[0];
    assert.ok(firstCreator);

    const okRes = await postExplain(
      new Request("http://localhost/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: firstCreator.slug,
          campaignId: "serum-vitamina-c-glowlab",
          profile: {
            campaignId: "serum-vitamina-c-glowlab",
            productType: "fisico",
            niches: ["cosmeticos"],
            channels: ["youtube"],
          },
        }),
      }),
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("cache-control"), "no-store");
    const json = (await okRes.json()) as { ok: boolean; source?: string; fallbackReason?: string };
    assert.equal(json.ok, true);
    assert.equal(json.source, "fallback");
    assert.equal(json.fallbackReason, "missing_api_key");
  } finally {
    if (originalGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGemini;
    if (originalGoogle === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalGoogle;
  }
});

test("GET /api/creators/search validates query (400), handles missing YOUTUBE_API_KEY (503), and optimizes quota for catalogued creators", async () => {
  clearYouTubeProviderCache();
  const originalKey = process.env.YOUTUBE_API_KEY;
  const originalFetch = globalThis.fetch;

  try {
    const bad = await getSearchCreators(
      new Request("http://localhost/api/creators/search?q=a", {
        headers: { "x-real-ip": "10.0.0.10" },
      }),
    );
    assert.equal(bad.status, 400);
    assert.equal(bad.headers.get("cache-control"), "no-store");

    delete process.env.YOUTUBE_API_KEY;
    const missingKey = await getSearchCreators(
      new Request("http://localhost/api/creators/search?q=Niina+Secrets", {
        headers: { "x-real-ip": "10.0.0.11" },
      }),
    );
    assert.equal(missingKey.status, 503);

    const youtubeCatalogCreator = getAllCatalogCreators().find((c) =>
      c.profiles.some((p) => p.platform === "youtube"),
    );
    assert.ok(youtubeCatalogCreator);
    const ytProfile = youtubeCatalogCreator.profiles.find((p) => p.platform === "youtube")!;

    process.env.YOUTUBE_API_KEY = "test-youtube-key";
    const calledPaths: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      calledPaths.push(`${url.pathname}?${url.searchParams.get("forHandle") ?? ""}`);
      if (url.pathname.endsWith("/channels")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "UC1234567890123456789012",
                snippet: {
                  title: youtubeCatalogCreator.name,
                  customUrl: ytProfile.handle,
                  description: "Canal oficial",
                  publishedAt: "2012-01-01T00:00:00Z",
                },
                statistics: { subscriberCount: "3800000", viewCount: "500000000", videoCount: "1200" },
                contentDetails: { relatedPlaylists: { uploads: "UU123" } },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      throw new Error(`Unexpected YouTube call: ${url.pathname}`);
    }) as typeof fetch;

    const ok = await getSearchCreators(
      new Request(
        `http://localhost/api/creators/search?q=${encodeURIComponent(youtubeCatalogCreator.name)}`,
        {
          headers: { "x-real-ip": "10.0.0.12" },
        },
      ),
    );
    assert.equal(ok.status, 200);
    const body = (await ok.json()) as { ok: boolean; results: { catalogSlug: string | null }[] };
    assert.equal(body.ok, true);
    assert.equal(body.results.length, 1);
    assert.equal(body.results[0].catalogSlug, youtubeCatalogCreator.slug);
    // Confirms channels.list (1 quota unit) was used directly without calling search.list (100 units)
    assert.equal(calledPaths.length, 1);
    assert.ok(calledPaths[0].toLowerCase().includes(`/channels?${ytProfile.handle.toLowerCase()}`));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = originalKey;
  }
});

test("POST /api/analyze/youtube enforces 400, 413, 503, and 429 with Retry-After", async () => {
  const originalKey = process.env.YOUTUBE_API_KEY;
  delete process.env.YOUTUBE_API_KEY;
  try {
    const oversized = await postAnalyzeYouTube(
      new Request("http://localhost/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.1.1" },
        body: JSON.stringify({ queryOrHandle: "x".repeat(5_000), consentConfirmed: true }),
      }),
    );
    assert.equal(oversized.status, 413);

    const noConsent = await postAnalyzeYouTube(
      new Request("http://localhost/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.1.2" },
        body: JSON.stringify({ queryOrHandle: "@niinasecrets", consentConfirmed: false }),
      }),
    );
    assert.equal(noConsent.status, 400);

    // Exhaust the 4-request window for a dedicated IP to verify 429 + Retry-After
    const ip = "10.0.1.99";
    for (let i = 0; i < 4; i++) {
      const res = await postAnalyzeYouTube(
        new Request("http://localhost/api/analyze/youtube", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-real-ip": ip },
          body: JSON.stringify({ queryOrHandle: "@niinasecrets", consentConfirmed: true }),
        }),
      );
      assert.equal(res.status, 503);
    }

    const limited = await postAnalyzeYouTube(
      new Request("http://localhost/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": ip },
        body: JSON.stringify({ queryOrHandle: "@niinasecrets", consentConfirmed: true }),
      }),
    );
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  } finally {
    if (originalKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = originalKey;
  }
});

test("OAuth preparation routes fail closed (503) without credentials and reject invalid state (400)", async () => {
  const unsupported = await getOAuthStart(new Request("http://localhost/api/oauth/x/start"), {
    params: Promise.resolve({ platform: "x" }),
  });
  assert.equal(unsupported.status, 400);

  const unconfigured = await getOAuthStart(new Request("http://localhost/api/oauth/instagram/start"), {
    params: Promise.resolve({ platform: "instagram" }),
  });
  assert.equal(unconfigured.status, 503);
  const startBody = (await unconfigured.json()) as { status?: string };
  assert.equal(startBody.status, "requires_creator_oauth");

  const invalidState = await getOAuthCallback(
    new Request("http://localhost/api/oauth/tiktok/callback?code=abc&state=invalid"),
    { params: Promise.resolve({ platform: "tiktok" }) },
  );
  assert.equal(invalidState.status, 400);

  const validState = oauthStateStore.issue("tiktok", "creator-1");
  const unconfiguredCallback = await getOAuthCallback(
    new Request(`http://localhost/api/oauth/tiktok/callback?code=abc&state=${validState.state}`),
    { params: Promise.resolve({ platform: "tiktok" }) },
  );
  assert.equal(unconfiguredCallback.status, 503);

  // State is single-use: replaying it must fail with 400
  const replay = await getOAuthCallback(
    new Request(`http://localhost/api/oauth/tiktok/callback?code=abc&state=${validState.state}`),
    { params: Promise.resolve({ platform: "tiktok" }) },
  );
  assert.equal(replay.status, 400);
});

test("profile searchParams serialization roundtrips cleanly and async rate-limiter delegates to pluggable store", async () => {
  const params = profileToSearchParams({
    campaignId: "flowdesk-crm-autonomos",
    productType: "digital",
    niches: ["softwares", "tech"],
    channels: ["youtube", "instagram"],
  });
  const parsed = profileFromSearchParams(params);
  assert.deepEqual(parsed, {
    campaignId: "flowdesk-crm-autonomos",
    productType: "digital",
    niches: ["softwares", "tech"],
    channels: ["youtube", "instagram"],
  });
  assert.equal(profileFromSearchParams(new URLSearchParams()), null);

  const store = new InMemoryRateLimitStore(1, 60_000);
  const consume = createAsyncRateLimiter(store);
  assert.equal((await consume("client-1", 1_000)).allowed, true);
  assert.equal((await consume("client-1", 1_001)).allowed, false);
  store.reset();
  assert.equal((await consume("client-1", 1_002)).allowed, true);
});
