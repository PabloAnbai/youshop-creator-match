"use client";

import { useState } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import type { CreatorAnalysisReport } from "@/lib/creator-analysis";
import {
  FALLBACK_REASON_BADGES,
  formatNumber,
  formatPercent,
  type HumanReviewDecision,
} from "./format";
import { IdentityResolutionSection } from "./IdentityResolutionSection";
import { PlatformCapabilitiesPanel } from "./PlatformCapabilitiesPanel";
import { SemanticInsightsSection } from "./SemanticInsightsSection";

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function AnalysisReport({ report }: { report: CreatorAnalysisReport }) {
  const { channel, metrics, analysis, campaignFit, identityMatch } = report;
  const [reviewDecision, setReviewDecision] = useState<HumanReviewDecision>("pending");
  const fallbackLabel = FALLBACK_REASON_BADGES[report.fallbackReason ?? "missing_api_key"];

  function handleExportJson() {
    const safeSlug = (channel.handle || channel.id)
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const exportPayload = {
      ...report,
      humanReviewSession:
        identityMatch?.decision === "suggest_review"
          ? {
              status: reviewDecision,
              ownershipVerified: false,
              note: "Revisão visual de sessão; titularidade jurídica e repasses exigem OAuth 2.0 + KYC.",
            }
          : null,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `youshop-analise-${safeSlug || "canal"}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <GovernanceBadge kind="observed" label="Observado via YouTube Data API v3" />
              <GovernanceBadge
                kind={report.analysisSource === "gemini" ? "ai" : "deterministic"}
                label={
                  report.analysisSource === "gemini"
                    ? `IA Multimodal (${report.analysisModel})`
                    : fallbackLabel
                }
              />
            </div>
            <h2 className="text-2xl font-semibold">{channel.title}</h2>
            <p className="text-sm text-muted">
              {channel.handle} · {formatNumber(channel.subscriberCount)} inscritos públicos
            </p>
            {channel.description && (
              <p className="max-w-3xl text-sm leading-relaxed text-muted">{channel.description}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportJson}
              className="rounded-full border border-line bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-foreground/5"
            >
              Exportar JSON auditável
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full border border-line bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-foreground/5"
            >
              Imprimir / PDF do briefing
            </button>
            <a
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-line px-3 py-1.5 text-xs font-medium hover:bg-foreground/5"
            >
              Abrir canal ↗
            </a>
          </div>
        </div>
        <p className="mt-4 text-xs text-muted">
          Gerado em {new Date(report.generatedAt).toLocaleString("pt-BR")} · Canal criado em{" "}
          {new Date(channel.publishedAt).toLocaleDateString("pt-BR")}
        </p>
      </header>

      {identityMatch && (
        <IdentityResolutionSection
          identityMatch={identityMatch}
          reviewDecision={reviewDecision}
          onReviewDecisionChange={setReviewDecision}
        />
      )}

      {campaignFit && (
        <section
          aria-labelledby="campaign-fit-heading"
          className="space-y-4 rounded-2xl border border-brand-lime/70 bg-brand-lime-soft p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="campaign-fit-heading" className="text-lg font-semibold">
                Contexto YouShop: {campaignFit.campaignName} ({campaignFit.brand})
              </h3>
              <p className="text-xs text-muted">
                Produto {campaignFit.productType === "fisico" ? "físico" : "digital"} · Ticket R${" "}
                {campaignFit.ticketBrl} · Comissão {campaignFit.commissionRate}% por link rastreável
              </p>
            </div>
            <GovernanceBadge kind="deterministic" label="Regra Determinística YouShop · CONAR" />
          </div>

          <p className="text-sm leading-relaxed">
            <strong className="font-semibold">Ângulo sugerido para o link afiliado:</strong>{" "}
            {campaignFit.suggestedAffiliateAngle}
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-line bg-card p-4">
              <h4 className="text-sm font-semibold">Checklist de divulgação (CONAR & Prevenção de Estorno)</h4>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
                {campaignFit.conarChecklist.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2 rounded-xl border border-amber-500/30 bg-card p-4">
              <h4 className="text-sm font-semibold">Sinais operacionais para Operações & Atendimento</h4>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
                {campaignFit.operationalRiskNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="metrics-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="metrics-heading" className="text-lg font-semibold">Métricas observadas</h3>
          <GovernanceBadge kind="observed" />
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Views medianas / vídeo" value={formatNumber(metrics.medianViewsPerVideo)} />
          <Metric label="Views medianas / dia" value={formatNumber(metrics.medianViewsPerDay)} />
          <Metric
            label="Engajamento público mediano"
            value={formatPercent(metrics.medianEngagementRatePercent)}
            note="(likes + comentários) / views; apenas vídeos com dados completos"
          />
          <Metric
            label="Views / inscritos medianos"
            value={formatPercent(metrics.medianViewsToSubscribersPercent)}
            note="Não disponível se inscritos estiverem ocultos"
          />
          <Metric label="Inscritos públicos" value={formatNumber(channel.subscriberCount)} />
          <Metric label="Views totais do canal" value={formatNumber(channel.totalViews)} />
          <Metric label="Vídeos no canal" value={formatNumber(channel.totalVideos)} />
          <Metric
            label="Amostra analisada"
            value={`${metrics.videosAnalyzed} vídeos · ${metrics.commentsAnalyzed} comentários`}
          />
        </dl>
      </section>

      <SemanticInsightsSection report={report} fallbackLabel={fallbackLabel} />

      <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Padrões atípicos de desempenho</h3>
          <GovernanceBadge kind="deterministic" />
        </div>
        <p className="text-sm text-muted">{metrics.spikeDetectionNote}</p>
        {metrics.performanceOutliers.length ? (
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {metrics.performanceOutliers.map((item) => (
              <li key={item.videoId}>
                <strong>{item.title}</strong>: {formatNumber(item.viewsPerDay)} views/dia, {item.multipleOfMedian}× a mediana do canal.
                <span className="block text-muted">{item.interpretation}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nenhum valor atípico foi sinalizado nessa amostra.</p>
        )}
      </section>

      <PlatformCapabilitiesPanel capabilities={report.platformCapabilities} />

      <section className="rounded-xl border border-line p-4">
        <h3 className="font-semibold">Limitações e governança desta análise</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
          {[...report.dataLimitations, ...analysis.limitations].map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
