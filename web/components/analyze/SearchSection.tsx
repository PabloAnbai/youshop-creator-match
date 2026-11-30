import Link from "next/link";
import type { FormEvent } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import { CHANNEL_LABELS } from "@/lib/labels";
import { formatNumber, type SearchCandidate } from "./format";

type SearchSectionProps = {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  searching: boolean;
  searchError: string;
  searchResults: SearchCandidate[];
  selectedCandidate: SearchCandidate | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSelectCandidate: (candidate: SearchCandidate) => void;
};

export function SearchSection({
  searchInput,
  onSearchInputChange,
  searching,
  searchError,
  searchResults,
  selectedCandidate,
  onSubmit,
  onSelectCandidate,
}: SearchSectionProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">1. Buscar creator real (YouTube Data API v3)</h2>
        <GovernanceBadge kind="observed" />
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          placeholder="Ex.: Manual do Mundo, @niinasecrets, https://youtube.com/@GoogleDevelopers ou UC..."
          className="flex-1 rounded-xl border border-line bg-background px-4 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={searching || searchInput.trim().length < 2}
          className="rounded-full bg-brand-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-navy-elevated disabled:cursor-not-allowed disabled:opacity-50"
        >
          {searching ? "Buscando na API…" : "Buscar canais"}
        </button>
      </form>
      {searchError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {searchError}
        </p>
      )}

      {searchResults.length > 0 && (
        <div className="grid gap-3 pt-2 md:grid-cols-2">
          {searchResults.map((candidate) => {
            const isSelected = selectedCandidate?.externalId === candidate.externalId;
            return (
              <article
                key={candidate.externalId}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  isSelected
                    ? "border-brand-lime bg-brand-lime-soft"
                    : "border-line bg-background"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold leading-tight">{candidate.title}</h3>
                      <p className="text-xs text-muted">
                        {candidate.handle ?? candidate.externalId}
                        {candidate.country ? ` · ${candidate.country}` : ""}
                      </p>
                    </div>
                    {candidate.identityMatch ? (
                      <Link
                        href={`/creators/${candidate.identityMatch.catalogSlug}`}
                        title={candidate.identityMatch.guardrailNote}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold hover:underline ${
                          candidate.identityMatch.decision === "auto_link"
                            ? "bg-brand-lime text-brand-lime-ink"
                            : "border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                        }`}
                      >
                        {candidate.identityMatch.decision === "auto_link"
                          ? `Alta confiança · ${candidate.identityMatch.confidenceScore}%`
                          : `Revisão · ${candidate.identityMatch.confidenceScore}%`}
                      </Link>
                    ) : candidate.catalogSlug ? (
                      <Link
                        href={`/creators/${candidate.catalogSlug}`}
                        className="shrink-0 rounded-full border border-brand-lime/60 bg-brand-lime-soft px-2 py-0.5 text-[11px] font-medium text-brand-lime-text hover:underline"
                      >
                        No diretório YouShop
                      </Link>
                    ) : null}
                  </div>
                  {candidate.identityMatch && (
                    <p className="rounded-lg bg-surface px-2.5 py-1.5 text-[11px] text-muted">
                      <strong className="text-foreground">
                        Correlação com {candidate.identityMatch.catalogName} (
                        {candidate.identityMatch.matchedPlatforms.map((p) => CHANNEL_LABELS[p]).join(" + ")}):
                      </strong>{" "}
                      {candidate.identityMatch.signals[0]?.label}
                    </p>
                  )}
                  {candidate.description && (
                    <p className="line-clamp-2 text-xs text-muted">{candidate.description}</p>
                  )}
                  <p className="text-xs tabular-nums text-muted">
                    Inscritos: <strong>{formatNumber(candidate.subscriberCount)}</strong> · Views:{" "}
                    <strong>{formatNumber(candidate.totalViews)}</strong> · Vídeos:{" "}
                    <strong>{formatNumber(candidate.totalContentItems)}</strong>
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <a
                    href={candidate.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-muted hover:text-foreground hover:underline"
                  >
                    Ver no YouTube ↗
                  </a>
                  <button
                    type="button"
                    onClick={() => onSelectCandidate(candidate)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      isSelected
                        ? "bg-brand-lime text-brand-lime-ink"
                        : "border border-brand-navy/30 text-foreground hover:bg-surface"
                    }`}
                  >
                    {isSelected ? "Selecionado ✓" : "Selecionar para análise"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
