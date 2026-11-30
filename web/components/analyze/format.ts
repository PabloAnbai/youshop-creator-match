import type { FallbackReason } from "@/lib/creator-analysis";
import type { NormalizedCreatorProfile } from "@/lib/etl/schemas";
import type { CatalogIdentityMatch } from "@/lib/types";

export type SearchCandidate = NormalizedCreatorProfile & {
  identityMatch?: CatalogIdentityMatch | null;
};

export type HumanReviewDecision = "pending" | "confirmed_visual" | "kept_separate";

export const FALLBACK_REASON_BADGES: Record<FallbackReason, string> = {
  missing_api_key: "Modo Fallback · GEMINI_API_KEY ausente",
  rate_limited: "Modo Fallback · Limite 429 Gemini",
  api_error: "Modo Fallback · Erro na API Gemini",
  invalid_format: "Modo Fallback · Resposta fora do formato",
};

export function formatNumber(value: number | null, maximumFractionDigits = 0): string {
  if (value === null || !Number.isFinite(value)) return "Não disponível";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
}

export function formatPercent(value: number | null): string {
  return value === null ? "Não disponível" : `${formatNumber(value, 2)}%`;
}
