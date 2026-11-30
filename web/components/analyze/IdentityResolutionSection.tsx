import Link from "next/link";
import { CHANNEL_LABELS } from "@/lib/labels";
import type { CatalogIdentityMatch } from "@/lib/types";
import type { HumanReviewDecision } from "./format";

type IdentityResolutionSectionProps = {
  identityMatch: CatalogIdentityMatch;
  reviewDecision: HumanReviewDecision;
  onReviewDecisionChange: (decision: HumanReviewDecision) => void;
};

export function IdentityResolutionSection({
  identityMatch,
  reviewDecision,
  onReviewDecisionChange,
}: IdentityResolutionSectionProps) {
  return (
    <section
      aria-labelledby="identity-resolution-heading"
      className="space-y-4 rounded-2xl border border-brand-navy/20 bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 id="identity-resolution-heading" className="text-lg font-semibold">
            Resolução de Identidade Multi-Rede
          </h3>
          <p className="text-xs text-muted">
            Correspondência com{" "}
            <Link
              href={`/creators/${identityMatch.catalogSlug}`}
              className="font-semibold text-brand-lime-text underline-offset-2 hover:underline"
            >
              {identityMatch.catalogName} ({identityMatch.category})
            </Link>{" "}
            · Redes no diretório:{" "}
            {identityMatch.matchedPlatforms.map((p) => CHANNEL_LABELS[p]).join(" + ")}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
            identityMatch.decision === "auto_link"
              ? "bg-brand-lime text-brand-lime-ink"
              : "border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
          }`}
        >
          Confiança {identityMatch.confidenceScore}% ·{" "}
          {identityMatch.decision === "auto_link"
            ? "Vínculo de alta confiança"
            : "Sugestão para revisão humana"}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-surface">
        <div
          className="h-full rounded-full bg-brand-lime"
          style={{ width: `${identityMatch.confidenceScore}%` }}
        />
      </div>

      <ul className="grid gap-2.5 sm:grid-cols-2">
        {identityMatch.signals.map((signal) => (
          <li
            key={`${signal.code}-${signal.evidence}`}
            className="rounded-xl border border-line bg-surface/60 p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>{signal.label}</span>
              <span className="tabular-nums text-brand-lime-text">+{signal.weight} pts</span>
            </div>
            <p className="mt-1 text-muted">{signal.evidence}</p>
          </li>
        ))}
      </ul>

      {identityMatch.decision === "suggest_review" && (
        <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-foreground">
              Revisão humana obrigatória (faixa de sugestão 55–79 pts)
            </p>
            <span className="rounded-full border border-line bg-card px-2.5 py-0.5 font-medium text-muted">
              Titularidade verificada: Não (requer OAuth 2.0 + KYC)
            </span>
          </div>
          <p className="text-muted">
            O sistema não funde automaticamente perfis nesta faixa para evitar falsos positivos
            por homônimos ou canais de cortes. Registre sua validação visual para esta sessão:
          </p>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => onReviewDecisionChange("confirmed_visual")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                reviewDecision === "confirmed_visual"
                  ? "bg-brand-lime text-brand-lime-ink"
                  : "border border-line bg-card text-foreground hover:border-brand-navy/40"
              }`}
            >
              Confirmar visualmente nesta sessão
            </button>
            <button
              type="button"
              onClick={() => onReviewDecisionChange("kept_separate")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                reviewDecision === "kept_separate"
                  ? "bg-brand-navy text-white"
                  : "border border-line bg-card text-foreground hover:border-brand-navy/40"
              }`}
            >
              Manter perfis separados
            </button>
            {reviewDecision !== "pending" && (
              <button
                type="button"
                onClick={() => onReviewDecisionChange("pending")}
                className="text-muted underline underline-offset-2 hover:text-foreground"
              >
                Limpar decisão
              </button>
            )}
          </div>
          {reviewDecision !== "pending" && (
            <p className="font-medium text-foreground">
              {reviewDecision === "confirmed_visual"
                ? "Decisão da sessão: correspondência confirmada visualmente pelo analista (ownershipVerified permanece false até OAuth 2.0 + KYC)."
                : "Decisão da sessão: perfis mantidos separados como medida preventiva anti-homônimo."}
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-muted">
        <strong className="text-foreground">Governança e LGPD:</strong> {identityMatch.guardrailNote}
      </p>
    </section>
  );
}
