import { calculatePublicMetrics, type CreatorAnalysisReport } from "@/lib/creator-analysis";
import { analyzePublicContent, SemanticAnalysisError } from "@/lib/creator-semantic";
import { createRateLimiter } from "@/lib/rate-limit";
import {
  CreatorNotFoundError,
  InvalidYouTubeHandleError,
  YouTubeApiError,
  YouTubeConfigurationError,
  collectYouTubeCreatorData,
} from "@/lib/youtube-data";

const REQUEST_LIMIT = 4;
const REQUEST_WINDOW_MS = 15 * 60 * 1000;
const consumeAnalysisLimit = createRateLimiter(REQUEST_LIMIT, REQUEST_WINDOW_MS);
const MAX_BODY_BYTES = 4_096;

type AnalysisRequest = { handle: string; consent: true };

function isAnalysisRequest(value: unknown): value is AnalysisRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  return (
    typeof body.handle === "string" &&
    body.handle.trim().length > 0 &&
    body.consent === true
  );
}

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
    return jsonResponse({ ok: false, error: "bad_request", message: "A solicitação excede o limite permitido." }, 413);
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "bad_request", message: "A solicitação excede o limite permitido." }, 413);
  }

  let decodedBody: unknown;
  try {
    decodedBody = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "bad_request", message: "Envie um JSON válido." }, 400);
  }
  if (!isAnalysisRequest(decodedBody)) {
    return jsonResponse({
      ok: false,
      error: "bad_request",
      message: "Informe um handle do YouTube e confirme o envio dos dados públicos para análise.",
    }, 400);
  }

  const rateLimit = consumeAnalysisLimit(clientKey(request));
  if (!rateLimit.allowed) {
    return jsonResponse(
      { ok: false, error: "rate_limited", message: "Limite de análises atingido. Tente novamente mais tarde." },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  try {
    const data = await collectYouTubeCreatorData(decodedBody.handle);
    const analysis = await analyzePublicContent(
      data.channel,
      data.videos,
      data.comments,
      data.thumbnails,
      data.thumbnailsAvailable,
    );
    const report: CreatorAnalysisReport = {
      generatedAt: new Date().toISOString(),
      source: "youtube-data-api",
      channel: data.channel,
      metrics: calculatePublicMetrics(
        data.videos,
        Math.min(data.comments.length, 80),
        data.channel.subscriberCount,
      ),
      analysis,
      dataLimitations: [
        "Amostra de até 20 vídeos recentes e até 80 comentários públicos de até 4 vídeos.",
        "Comentários e miniaturas públicas são enviados ao Gemini configurado para análise e não são armazenados pelo app.",
        "Nicho, valores e interesses são inferências assistidas por IA sobre o material amostrado; revise evidências antes de usar.",
        "Interesses agregados de comentaristas não representam necessariamente toda a audiência.",
        "A API pública não fornece evolução histórica de visualizações; valores atípicos não comprovam picos artificiais.",
      ],
    };
    return jsonResponse({ ok: true, report }, 200);
  } catch (error) {
    if (error instanceof InvalidYouTubeHandleError) {
      return jsonResponse({ ok: false, error: "bad_request", message: error.message }, 400);
    }
    if (error instanceof CreatorNotFoundError) {
      return jsonResponse({ ok: false, error: "not_found", message: "Não encontrei esse canal público no YouTube." }, 404);
    }
    if (
      error instanceof YouTubeConfigurationError ||
      (error instanceof SemanticAnalysisError && error.message.includes("not configured"))
    ) {
      return jsonResponse({
        ok: false,
        error: "configuration_required",
        message: "Configure YOUTUBE_API_KEY e GEMINI_API_KEY no servidor para habilitar a análise.",
      }, 503);
    }
    if (error instanceof YouTubeApiError) {
      if (error.reason === "quotaExceeded" || error.reason === "dailyLimitExceeded") {
        return jsonResponse({
          ok: false,
          error: "provider_quota",
          message: "A cota diária da YouTube Data API foi atingida.",
        }, 429);
      }
      console.error("YouTube analysis provider error:", error.status, error.reason);
      return jsonResponse({
        ok: false,
        error: "provider_error",
        message: "A YouTube Data API não conseguiu fornecer os dados deste canal.",
      }, 502);
    }
    if (error instanceof SemanticAnalysisError) {
      console.error("YouTube semantic analysis response error:", error.name);
      return jsonResponse({
        ok: false,
        error: "analysis_error",
        message: "O modelo de análise não retornou um relatório válido. Tente novamente.",
      }, 502);
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return jsonResponse({ ok: false, error: "timeout", message: "A análise excedeu o tempo limite. Tente novamente." }, 504);
    }
    console.error("Unexpected YouTube creator analysis error:", error instanceof Error ? error.name : "unknown");
    return jsonResponse({
      ok: false,
      error: "internal_error",
      message: "Não foi possível concluir a análise. Tente novamente mais tarde.",
    }, 500);
  }
}
