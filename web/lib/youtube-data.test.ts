import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearYouTubeProviderCache,
  collectYouTubeCreatorData,
  InvalidYouTubeHandleError,
} from "./youtube-data.ts";

test("YouTube collection uses official API data and omits commenter identifiers", async () => {
  clearYouTubeProviderCache();
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "test-api-key";
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "www.googleapis.com") {
      assert.equal(url.searchParams.get("key"), "test-api-key");
    }

    if (url.pathname.endsWith("/channels")) {
      return Response.json({
        items: [{
          id: "UC1234567890123456789012",
          snippet: {
            title: "Test channel",
            customUrl: "@testcreator",
            description: "Channel details",
            publishedAt: "2020-01-01T00:00:00Z",
          },
          statistics: { subscriberCount: "1200", viewCount: "25000", videoCount: "2" },
          contentDetails: { relatedPlaylists: { uploads: "uploads-1" } },
        }],
      });
    }

    if (url.pathname.endsWith("/playlistItems")) {
      return Response.json({
        items: [{ contentDetails: { videoId: "video-1" } }, { contentDetails: { videoId: "video-2" } }],
      });
    }

    if (url.pathname.endsWith("/videos")) {
      return Response.json({
        items: ["video-1", "video-2"].map((id) => ({
          id,
          snippet: {
            title: `Title ${id}`,
            description: "Description",
            publishedAt: "2026-11-20T00:00:00Z",
            thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } },
          },
          statistics: { viewCount: "5000", likeCount: "100", commentCount: "20" },
        })),
      });
    }

    if (url.pathname.endsWith("/commentThreads")) {
      if (url.searchParams.get("videoId") === "video-2") {
        return Response.json({
          error: { message: "Comments are disabled", errors: [{ reason: "commentsDisabled" }] },
        }, { status: 403 });
      }
      return Response.json({
        items: [{
          snippet: {
            topLevelComment: {
              snippet: {
                textDisplay: "Muito útil!",
                publishedAt: "2026-11-27T00:00:00Z",
                authorDisplayName: "Must not be returned",
                authorChannelId: { value: "private-identifier" },
              },
            },
          },
        }],
      });
    }

    if (url.hostname === "i.ytimg.com") {
      return new Response(new Uint8Array([0xff, 0xd8]), {
        headers: { "content-type": "image/jpeg", "content-length": "2" },
      });
    }

    throw new Error(`Unexpected mocked request: ${url.pathname}`);
  };

  try {
    const result = await collectYouTubeCreatorData("@testcreator");
    assert.equal(result.channel.handle, "@testcreator");
    assert.equal(result.channel.subscriberCount, 1200);
    assert.equal(result.videos.length, 2);
    assert.equal(result.comments.length, 1);
    assert.equal(result.comments[0].text, "Muito útil!");
    assert.equal("authorDisplayName" in result.comments[0], false);
    assert.equal(result.thumbnails.length, 2);
    assert.equal(result.thumbnailsAvailable, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previousKey;
  }
});

test("invalid non-YouTube URLs and malformed handles are rejected before API requests", async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.YOUTUBE_API_KEY;
  let fetchCount = 0;
  process.env.YOUTUBE_API_KEY = "test-api-key";
  globalThis.fetch = async () => {
    fetchCount++;
    return Response.json({});
  };

  try {
    await assert.rejects(
      collectYouTubeCreatorData("https://example.com/@creator"),
      InvalidYouTubeHandleError,
    );
    await assert.rejects(
      collectYouTubeCreatorData("@a"),
      InvalidYouTubeHandleError,
    );
    assert.equal(fetchCount, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previousKey;
  }
});
