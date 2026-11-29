// GET /api/creators/search?q=<query>
// Server-side creator search backed by YouTube Data API v3 (with Zod validation, rate-limit, quota optimization, and TTL cache).
import { clientKey, jsonResponse } from "@/lib/api-utils";
import { findCatalogYouTubeHandleByQuery, resolveYouTubeIdentityInCatalog } from "@/lib/creators";
import { PLATFORM_CAPABILITIES } from "@/lib/etl/providers/oauth-providers";
import { CreatorSearchQuerySchema } from "@/lib/etl/schemas";
import { createRateLimiter } from "@/lib/rate-limit";
import {
  InvalidYouTubeHandleError,
  searchYouTubeChannels,
  YouTubeApiError,
  YouTubeConfigurationError,
} from "@/lib/youtube-data";

const SEARCH_LIMIT = 20;
const SEARCH_WINDOW_MS = 10 * 60 * 1000;
const consumeSearchLimit = createRateLimiter(SEARCH_LIMIT, SEARCH_WINDOW_MS);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawQ = url.searchParams.get("q") ?? "";
  const parsedQuery = CreatorSearchQuerySchema.safeParse({ q: rawQ });

  if (!parsedQuery.success) {
    return jsonResponse(
      {
        ok: false,
        error: "bad_request",
        message: parsedQuery.error.issues[0]?.message ?? "Termo de busca inválido.",
      },
      400,
    );
  }

  const rateLimit = consumeSearchLimit(clientKey(request));
  if (!rateLimit.allowed) {
    return jsonResponse(
      {
        ok: false,
        error: "rate_limited",
        message: "Limite de buscas atingido. Aguarde alguns instantes e tente novamente.",
      },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  try {
    const preferredHandle = findCatalogYouTubeHandleByQuery(parsedQuery.data.q);
    const results = await searchYouTubeChannels(parsedQuery.data.q, {
      maxResults: 6,
      preferredHandle,
    });
    const enriched = results.map((profile) => {
      const identityMatch = resolveYouTubeIdentityInCatalog({
        externalId: profile.externalId,
        handle: profile.handle,
        title: profile.title,
        description: profile.description,
        profileUrl: profile.profileUrl,
      });
      return {
        ...profile,
        catalogSlug: identityMatch?.catalogSlug ?? null,
        identityMatch,
      };
    });

    return jsonResponse(
      {
        ok: true,
        query: parsedQuery.data.q,
        results: enriched,
        platformCapabilities: PLATFORM_CAPABILITIES,
      },
      200,
    );
  } catch (error) {
    if (error instanceof InvalidYouTubeHandleError) {
      return jsonResponse({ ok: false, error: "bad_request", message: error.message }, 400);
    }
    if (error instanceof YouTubeConfigurationError) {
      return jsonResponse(
        {
          ok: false,
          error: "configuration_required",
          message: "Configure YOUTUBE_API_KEY no servidor para habilitar a busca oficial no YouTube.",
        },
        503,
      );
    }
    if (error instanceof YouTubeApiError) {
      if (error.reason === "quotaExceeded" || error.reason === "dailyLimitExceeded") {
        return jsonResponse(
          {
            ok: false,
            error: "provider_quota",
            message: "A cota diária da YouTube Data API v3 foi atingida.",
          },
          429,
        );
      }
      console.error("YouTube search provider error:", error.status, error.reason);
      return jsonResponse(
        {
          ok: false,
          error: "provider_error",
          message: "A YouTube Data API v3 não conseguiu completar a busca agora.",
        },
        502,
      );
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return jsonResponse(
        {
          ok: false,
          error: "timeout",
          message: "A busca excedeu o tempo limite. Tente novamente.",
        },
        504,
      );
    }
    console.error("Unexpected creator search error:", error instanceof Error ? error.name : "unknown");
    return jsonResponse(
      {
        ok: false,
        error: "internal_error",
        message: "Não foi possível concluir a busca. Tente novamente.",
      },
      500,
    );
  }
}
