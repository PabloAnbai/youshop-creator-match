// POST /api/analyze/youtube
// Orchestrates YouTube Data API v3 ETL, deterministic metrics, optional YouShop campaign fit/CONAR check,
// and multimodal Gemini semantic analysis (with deterministic fallback).
import {
  buildCampaignFitAssessment,
  calculatePublicMetrics,
  type CreatorAnalysisReport,
} from "@/lib/creator-analysis";
import { getCampaign, resolveYouTubeIdentityInCatalog } from "@/lib/creators";
import { analyzePublicContent } from "@/lib/creator-semantic";
import { PLATFORM_CAPABILITIES } from "@/lib/etl/providers/oauth-providers";
import { YouTubeAnalyzeRequestSchema } from "@/lib/etl/schemas";
import { createRateLimiter } from "@/lib/rate-limit";
import {
  collectYouTubeCreatorData,
  CreatorNotFoundError,
  InvalidYouTubeHandleError,
  YouTubeApiError,
  YouTubeConfigurationError,
} from "@/lib/youtube-data";

const REQUEST_LIMIT = 4;
const REQUEST_WINDOW_MS = 15 * 60 * 1000;
const consumeAnalysisLimit = createRateLimiter(REQUEST_LIMIT, REQUEST_WINDOW_MS);
const MAX_BODY_BYTES = 4_096;

function jsonResponse(body: unknown, status: number, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(body, {
    status,
    headers: responseHeaders,
  });
}

function clientKey(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse(
      { ok: false, error: "bad_request", message: "A solicitação excede o limite permitido." },
      413,
    );
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return jsonResponse(
      { ok: false, error: "bad_request", message: "A solicitação excede o limite permitido." },
      413,
    );
  }

  let decodedBody: unknown;
  try {
    decodedBody = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "bad_request", message: "Envie um JSON válido." }, 400);
  }

  const parsedRequest = YouTubeAnalyzeRequestSchema.safeParse(decodedBody);
  if (!parsedRequest.success) {
    return jsonResponse(
      {
        ok: false,
        error: "bad_request",
        message:
          parsedRequest.error.issues[0]?.message ??
          "Informe um canal do YouTube e confirme a autorização/base legal para análise.",
      },
      400,
    );
  }

  const rateLimit = consumeAnalysisLimit(clientKey(request));
  if (!rateLimit.allowed) {
    return jsonResponse(
      {
        ok: false,
        error: "rate_limited",
        message: "Limite de análises atingido. Tente novamente mais tarde.",
      },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const { channelId, queryOrHandle, handle, campaignId } = parsedRequest.data;
  const campaign = getCampaign(campaignId);

  try {
    const data = await collectYouTubeCreatorData({
      channelId,
      queryOrHandle: queryOrHandle ?? handle,
    });
    const metrics = calculatePublicMetrics(
      data.videos,
      Math.min(data.comments.length, 80),
      data.channel.subscriberCount,
    );
    const semanticOutcome = await analyzePublicContent(
      data.channel,
      data.videos,
      data.comments,
      data.thumbnails,
      data.thumbnailsAvailable,
      campaign,
    );
    const campaignFit = campaign
      ? buildCampaignFitAssessment(data.channel, metrics, semanticOutcome.analysis, campaign)
      : null;
    const identityMatch = resolveYouTubeIdentityInCatalog({
      externalId: data.channel.id,
      handle: data.channel.handle.startsWith("@") ? data.channel.handle : null,
      title: data.channel.title,
      description: data.channel.description,
      profileUrl: data.channel.url,
    });

    const report: CreatorAnalysisReport = {
      generatedAt: new Date().toISOString(),
      source: "youtube-data-api",
      analysisSource: semanticOutcome.source,
      analysisModel: semanticOutcome.model,
      ...(semanticOutcome.fallbackReason ? { fallbackReason: semanticOutcome.fallbackReason } : {}),
      channel: data.channel,
      metrics,
      analysis: semanticOutcome.analysis,
      campaignFit,
      identityMatch,
      platformCapabilities: [...PLATFORM_CAPABILITIES],
      dataLimitations: [
        "Amostra paginada de até 20 vídeos recentes e até 80 comentários públicos anonimizados de até 4 vídeos.",
        "Comentários (sem identificadores de autor) e até 3 miniaturas públicas são enviados ao Gemini configurado e não são persistidos pelo app.",
        "Nicho, valores e interesses são inferências assistidas por IA sobre o material amostrado; revise evidências antes de contratar.",
        "Interesses agregados de comentaristas não representam necessariamente toda a audiência e não inferem atributos demográficos ou sensíveis.",
        "A YouTube Data API v3 não fornece evolução histórica diária de visualizações; valores atípicos não comprovam picos artificiais.",
      ],
    };
    return jsonResponse({ ok: true, report }, 200);
  } catch (error) {
    if (error instanceof InvalidYouTubeHandleError) {
      return jsonResponse({ ok: false, error: "bad_request", message: error.message }, 400);
    }
    if (error instanceof CreatorNotFoundError) {
      return jsonResponse(
        { ok: false, error: "not_found", message: "Não encontrei esse canal público no YouTube." },
        404,
      );
    }
    if (error instanceof YouTubeConfigurationError) {
      return jsonResponse(
        {
          ok: false,
          error: "configuration_required",
          message: "Configure YOUTUBE_API_KEY no servidor para habilitar a coleta oficial no YouTube.",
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
      console.error("YouTube analysis provider error:", error.status, error.reason);
      return jsonResponse(
        {
          ok: false,
          error: "provider_error",
          message: "A YouTube Data API v3 não conseguiu fornecer os dados deste canal.",
        },
        502,
      );
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return jsonResponse(
        {
          ok: false,
          error: "timeout",
          message: "A análise excedeu o tempo limite. Tente novamente.",
        },
        504,
      );
    }
    console.error(
      "Unexpected YouTube creator analysis error:",
      error instanceof Error ? error.name : "unknown",
    );
    return jsonResponse(
      {
        ok: false,
        error: "internal_error",
        message: "Não foi possível concluir a análise. Tente novamente mais tarde.",
      },
      500,
    );
  }
}
