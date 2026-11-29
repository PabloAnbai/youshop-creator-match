// POST /api/explain — server-only endpoint combining creator + campaign context via Gemini (with deterministic fallback).
import { getCampaign, getCreator } from "@/lib/creators";
import { ExplainRequestSchema } from "@/lib/etl/schemas";
import { explainCreator } from "@/lib/gemini";
import { createRateLimiter } from "@/lib/rate-limit";
import type { CampaignFilterProfile, Channel, ExplainResponse, Niche } from "@/lib/types";

const EXPLAIN_LIMIT = 8;
const EXPLAIN_WINDOW_MS = 15 * 60 * 1000;
const consumeExplainLimit = createRateLimiter(EXPLAIN_LIMIT, EXPLAIN_WINDOW_MS);

function fail(
  status: number,
  error: Extract<ExplainResponse, { ok: false }>["error"],
  message: string,
  headers?: HeadersInit,
) {
  return Response.json({ ok: false, error, message } satisfies ExplainResponse, {
    status,
    headers,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = ExplainRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, "bad_request", "Envie { slug, campaignId?, profile } válidos.");
  }

  const creator = getCreator(parsed.data.slug);
  if (!creator) {
    return fail(404, "not_found", `Creator "${parsed.data.slug}" não encontrado no diretório público.`);
  }

  if (process.env.GEMINI_API_KEY?.trim()) {
    const clientKey =
      request.headers.get("x-real-ip")?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const rateLimit = consumeExplainLimit(clientKey);
    if (!rateLimit.allowed) {
      return fail(
        429,
        "rate_limited",
        "Limite de análises atingido. Tente novamente após alguns minutos.",
        { "Retry-After": String(rateLimit.retryAfterSeconds) },
      );
    }
  }

  const profile: CampaignFilterProfile = {
    campaignId: parsed.data.profile.campaignId ?? null,
    productType: parsed.data.profile.productType,
    niches: parsed.data.profile.niches as Niche[],
    channels: parsed.data.profile.channels as Channel[],
  };
  const campaign = getCampaign(parsed.data.campaignId ?? profile.campaignId);
  const explanation = await explainCreator(creator, profile, campaign);

  return Response.json(explanation satisfies ExplainResponse, { status: 200 });
}
