"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import { fetchJson } from "@/lib/client-data";
import type { CreatorAnalysisReport, FallbackReason } from "@/lib/creator-analysis";

const FALLBACK_REASON_BADGES: Record<FallbackReason, string> = {
  missing_api_key: "Modo Fallback · GEMINI_API_KEY ausente",
  rate_limited: "Modo Fallback · Limite 429 Gemini",
  api_error: "Modo Fallback · Erro na API Gemini",
  invalid_format: "Modo Fallback · Resposta fora do formato",
};
import type { NormalizedCreatorProfile, PlatformConnectionState } from "@/lib/etl/schemas";
import { CHANNEL_LABELS } from "@/lib/labels";
import type { Campaign, CatalogIdentityMatch } from "@/lib/types";

type SearchCandidate = NormalizedCreatorProfile & {
  identityMatch?: CatalogIdentityMatch | null;
};

type SearchApiResponse = {
  ok?: boolean;
  query?: string;
  results?: SearchCandidate[];
  platformCapabilities?: PlatformConnectionState[];
  message?: string;
};

type AnalyzeApiResponse = {
  ok?: boolean;
  report?: CreatorAnalysisReport;
  message?: string;
};

function formatNumber(value: number | null, maximumFractionDigits = 0): string {
  if (value === null || !Number.isFinite(value)) return "Não disponível";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
}

function formatPercent(value: number | null): string {
  return value === null ? "Não disponível" : `${formatNumber(value, 2)}%`;
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

function PlatformCapabilitiesPanel({
  capabilities,
}: {
  capabilities: PlatformConnectionState[];
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Arquitetura ETL e cobertura de APIs oficiais</h3>
        <GovernanceBadge kind="oauth" label="Zero scraping · Contratos OAuth 2.0" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {capabilities.map((cap) => (
          <div key={cap.platform} className="space-y-2 rounded-xl border border-line p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm text-foreground">{cap.apiName}</strong>
              <GovernanceBadge
                kind={cap.status === "active_public_api" ? "observed" : "oauth"}
                label={cap.status === "active_public_api" ? "Ativa" : "Requer OAuth 2.0"}
              />
            </div>
            <p className="text-muted">
              <span className="font-medium text-foreground">Autenticação:</span> {cap.authMethod}
            </p>
            <ul className="list-disc space-y-1 pl-4 text-muted">
              {cap.availableCapabilities.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="border-t border-line pt-2 text-muted">{cap.limitations[0]}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Report({ report }: { report: CreatorAnalysisReport }) {
  const { channel, metrics, analysis, campaignFit, identityMatch } = report;
  const [reviewDecision, setReviewDecision] = useState<"pending" | "confirmed_visual" | "kept_separate">("pending");
  const isFallback = report.analysisSource === "fallback";
  const fallbackLabel = FALLBACK_REASON_BADGES[report.fallbackReason ?? "missing_api_key"];
  const sampledThumbnails = metrics.analyzedVideos
    .slice(0, 3)
    .filter((video): video is typeof video & { thumbnailUrl: string } => Boolean(video.thumbnailUrl));
  const sentimentTotal = Math.max(1, metrics.commentsAnalyzed);
  const sentimentRows = [
    ["Positivo", analysis.sentiment.positive],
    ["Neutro", analysis.sentiment.neutral],
    ["Negativo", analysis.sentiment.negative],
    ["Misto", analysis.sentiment.mixed],
  ] as const;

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
                  onClick={() => setReviewDecision("confirmed_visual")}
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
                  onClick={() => setReviewDecision("kept_separate")}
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
                    onClick={() => setReviewDecision("pending")}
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

      <section aria-labelledby="semantic-heading" className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="semantic-heading" className="text-lg font-semibold">Leitura semântica do conteúdo</h3>
          <GovernanceBadge
            kind={report.analysisSource === "gemini" ? "ai" : "deterministic"}
            label={
              report.analysisSource === "gemini"
                ? "Inferência Assistida por IA · Revisão Humana"
                : fallbackLabel
            }
          />
        </div>
        <div>
          <h4 className="font-medium">Tom de voz</h4>
          <p className="mt-1 text-sm leading-relaxed text-muted">{analysis.voice.summary}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {analysis.voice.signals.map((signal) => (
              <span key={signal} className="rounded-full bg-foreground/5 px-3 py-1 text-xs">
                {signal}
              </span>
            ))}
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <h4 className="font-medium">Valores observados</h4>
            {analysis.values.length ? (
              <ul className="mt-2 space-y-2 text-sm text-muted">
                {analysis.values.map((item) => (
                  <li key={`${item.value}-${item.evidence}`}>
                    <strong className="text-foreground">{item.value}</strong> · {item.confidence} · “{item.evidence}”
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Sem evidência suficiente na amostra.</p>
            )}
          </div>
          <div>
            <h4 className="font-medium">Vocabulário e estilo</h4>
            <p className="mt-2 text-sm text-muted">{analysis.vocabulary.register}</p>
            <p className="mt-2 text-xs text-muted">
              Termos: {analysis.vocabulary.terms.join(" · ") || "não identificados"}
            </p>
            <p className="mt-1 text-xs text-muted">
              Expressões: {analysis.vocabulary.expressions.join(" · ") || "não identificadas"}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Nicho identificado no conteúdo</h3>
            <GovernanceBadge kind="ai" />
          </div>
          {analysis.niches.length ? (
            analysis.niches.map((item) => (
              <div key={item.niche} className="border-t border-line pt-3">
                <p className="font-medium">
                  {item.niche} <span className="text-xs text-muted">· confiança {item.confidence}</span>
                </p>
                <ul className="mt-1 list-disc pl-5 text-sm text-muted">
                  {item.evidence.map((evidence) => (
                    <li key={evidence}>{evidence}</li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Evidência insuficiente para inferir um nicho.</p>
          )}
        </div>
        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Interesses sugeridos pelos comentários</h3>
            <GovernanceBadge kind="ai" />
          </div>
          <p className="text-xs text-muted">
            Inferência agregada de temas sem dados demográficos ou sensíveis; não representa necessariamente toda a audiência.
          </p>
          {analysis.audienceInterests.length ? (
            analysis.audienceInterests.map((item) => (
              <p key={`${item.interest}-${item.evidence}`} className="border-t border-line pt-3 text-sm">
                <strong>{item.interest}</strong> <span className="text-xs text-muted">· {item.confidence}</span>
                <span className="mt-1 block text-muted">{item.evidence}</span>
              </p>
            ))
          ) : (
            <p className="text-sm text-muted">Sem padrões suficientes nos comentários amostrados.</p>
          )}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h3 className="text-lg font-semibold">Sentimento dos comentários</h3>
          <p className="text-xs text-muted">
            {analysis.sentiment.classified} classificados · {analysis.sentiment.unclassified} sem classificação
          </p>
          {sentimentRows.map(([label, count]) => (
            <div key={label}>
              <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span className="tabular-nums">
                  {count} ({Math.round((count / sentimentTotal) * 100)}%)
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-brand-lime"
                  style={{ width: `${Math.min(100, (count / sentimentTotal) * 100)}%` }}
                />
              </div>
            </div>
          ))}
          <div className="border-t border-line pt-2">
            <h4 className="font-medium">Temas recorrentes</h4>
            {analysis.commentThemes.length ? (
              analysis.commentThemes.map((theme) => (
                <p key={theme.theme} className="mt-1 text-sm text-muted">
                  {theme.theme}: {theme.count} comentários ({theme.percent}% da amostra)
                </p>
              ))
            ) : (
              <p className="mt-1 text-sm text-muted">Nenhum tema recorrente identificado.</p>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h3 className="text-lg font-semibold">Temas sensíveis mencionados</h3>
          <p className="text-xs text-muted">
            Somente temas explicitamente presentes no conteúdo; não são atributos inferidos do creator ou comentaristas.
          </p>
          {analysis.sensitiveTopics.length ? (
            analysis.sensitiveTopics.map((topic) => (
              <div key={`${topic.topic}-${topic.evidence}`} className="border-t border-line pt-3">
                <p className="font-medium">{topic.topic}</p>
                <p className="mt-1 text-sm text-muted">Evidência: “{topic.evidence}”</p>
                <p className="mt-1 text-sm text-muted">Contexto: {topic.context}</p>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Nenhum tema sensível identificado na amostra.</p>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Reconhecimento visual em miniaturas</h3>
          <GovernanceBadge kind={isFallback ? "observed" : "ai"} label={isFallback ? "Miniaturas observadas (YouTube API)" : undefined} />
        </div>
        <p className="text-xs text-muted">
          {analysis.visualCoverage.thumbnailsAnalyzed} analisadas por IA de {analysis.visualCoverage.thumbnailsAvailable} disponíveis; miniaturas não representam necessariamente o vídeo completo.
        </p>
        {sampledThumbnails.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            {sampledThumbnails.map((video) => (
              <a
                key={video.id}
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group overflow-hidden rounded-xl border border-line bg-background transition hover:border-brand-navy/40"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-surface">
                  <Image
                    src={video.thumbnailUrl}
                    alt={`Miniatura pública do vídeo ${video.title}`}
                    width={480}
                    height={270}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="line-clamp-2 p-2.5 text-xs font-medium leading-snug group-hover:underline">
                  {video.title}
                </p>
              </a>
            ))}
          </div>
        )}
        {analysis.objects.length ? (
          <div className="flex flex-wrap gap-2">
            {analysis.objects.map((object) => (
              <span
                key={`${object.label}-${object.videoIds.join(",")}`}
                className="rounded-full border border-line px-3 py-1 text-sm"
              >
                {object.label} · {object.confidence}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">
            {isFallback
              ? "Miniaturas carregadas via YouTube Data API v3; o reconhecimento automático de objetos requer resposta ativa do Gemini (GEMINI_API_KEY)."
              : "Nenhum objeto reconhecido com confiança suficiente."}
          </p>
        )}
      </section>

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

function AnalyzeContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialHandle = searchParams.get("handle") ?? "";
  const initialChannelId = searchParams.get("channelId") ?? "";
  const initialCampaignId = searchParams.get("campaignId") ?? "";

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignId, setCampaignId] = useState(initialCampaignId);

  const [searchInput, setSearchInput] = useState(initialQuery || initialHandle || initialChannelId);
  const [searchResults, setSearchResults] = useState<SearchCandidate[]>([]);
  const [platformCapabilities, setPlatformCapabilities] = useState<PlatformConnectionState[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [targetInput, setTargetInput] = useState(initialHandle || initialChannelId);
  const [selectedCandidate, setSelectedCandidate] = useState<SearchCandidate | null>(null);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [report, setReport] = useState<CreatorAnalysisReport | null>(null);
  const [analyzeError, setAnalyzeError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    fetchJson<Campaign[]>("/data/campaigns.json")
      .then(setCampaigns)
      .catch(() => setCampaigns([]));
  }, []);

  const runSearch = useCallback(async (queryText: string) => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setSearchError("Digite pelo menos 2 caracteres para buscar.");
      return;
    }
    setSearchError("");
    setSearching(true);
    try {
      const response = await fetch(`/api/creators/search?q=${encodeURIComponent(trimmed)}`);
      const payload = (await response.json()) as SearchApiResponse;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.message || "Não foi possível buscar canais no YouTube.");
      }
      const found = payload.results ?? [];
      setSearchResults(found);
      if (found.length > 0) {
        setSelectedCandidate((prev) => prev ?? found[0]);
        setTargetInput((prev) => (prev.trim() ? prev : (found[0].handle ?? found[0].externalId)));
      }
      if (payload.platformCapabilities) {
        setPlatformCapabilities(payload.platformCapabilities);
      }
      if ((payload.results ?? []).length === 0) {
        setSearchError("Nenhum canal público encontrado para esse termo.");
      }
    } catch (err) {
      setSearchResults([]);
      setSearchError(err instanceof Error ? err.message : "Erro ao buscar canais no YouTube.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;

    fetch(`/api/creators/search?q=${encodeURIComponent(trimmed)}`)
      .then(async (response) => {
        const payload = (await response.json()) as SearchApiResponse;
        if (!response.ok || !payload.ok) {
          throw new Error(payload.message || "Não foi possível buscar canais no YouTube.");
        }
        if (cancelled) return;
        const found = payload.results ?? [];
        setSearchResults(found);
        if (found.length > 0) {
          setSelectedCandidate((prev) => prev ?? found[0]);
          setTargetInput((prev) => prev.trim() ? prev : (found[0].handle ?? found[0].externalId));
        }
        if (payload.platformCapabilities) {
          setPlatformCapabilities(payload.platformCapabilities);
        }
        setSearchError(found.length === 0 ? "Nenhum canal público encontrado para esse termo." : "");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSearchResults([]);
        setSearchError(err instanceof Error ? err.message : "Erro ao buscar canais no YouTube.");
      });

    return () => {
      cancelled = true;
    };
  }, [initialQuery]);

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runSearch(searchInput);
  }

  function selectCandidate(profile: SearchCandidate) {
    setSelectedCandidate(profile);
    setTargetInput(profile.handle ?? profile.externalId);
    setAnalyzeError("");
  }

  async function handleAnalyzeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAnalyzeError("");
    setReport(null);
    setAnalyzing(true);

    try {
      const bodyPayload: Record<string, unknown> = {
        consentConfirmed,
        campaignId: campaignId || null,
      };
      if (selectedCandidate && (targetInput === selectedCandidate.handle || targetInput === selectedCandidate.externalId)) {
        bodyPayload.channelId = selectedCandidate.externalId;
        bodyPayload.queryOrHandle = selectedCandidate.handle ?? selectedCandidate.title;
      } else {
        bodyPayload.queryOrHandle = targetInput.trim();
      }

      const response = await fetch("/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const payload = (await response.json()) as AnalyzeApiResponse;
      if (!response.ok || !payload.ok || !payload.report) {
        throw new Error(payload.message || "Não foi possível concluir a análise.");
      }
      setReport(payload.report);
    } catch (requestError) {
      setAnalyzeError(
        requestError instanceof Error ? requestError.message : "Erro inesperado ao solicitar a análise.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <nav className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="text-sm text-muted hover:text-foreground hover:underline">
          ← Voltar à curadoria
        </Link>
        <div className="flex flex-wrap gap-2">
          <GovernanceBadge kind="observed" label="YouTube Data API v3" />
          <GovernanceBadge kind="ai" label="Gemini Multimodal + Fallback" />
        </div>
      </nav>

      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Busca real e diagnóstico de creators no YouTube
        </h1>
        <p className="text-base leading-relaxed text-muted sm:text-lg">
          Pesquise qualquer pessoa por <strong>nome</strong>, <strong>@handle</strong>,{" "}
          <strong>URL do canal</strong> ou <strong>Channel ID (UC...)</strong>, valide o canal correto
          e cruze dados públicos observados com os critérios de campanha e compliance da YouShop.
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">1. Buscar creator real (YouTube Data API v3)</h2>
          <GovernanceBadge kind="observed" />
        </div>
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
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
                      onClick={() => selectCandidate(candidate)}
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

      <form onSubmit={handleAnalyzeSubmit} className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">2. Rodar análise completa (ETL + Campanha YouShop + IA)</h2>
          <GovernanceBadge kind="ai" />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="youtube-target" className="text-sm font-semibold">
              Canal alvo (nome, @handle, URL ou ID)
            </label>
            <input
              id="youtube-target"
              required
              minLength={2}
              maxLength={160}
              value={targetInput}
              onChange={(event) => {
                setTargetInput(event.target.value);
                if (
                  selectedCandidate &&
                  event.target.value !== selectedCandidate.handle &&
                  event.target.value !== selectedCandidate.externalId
                ) {
                  setSelectedCandidate(null);
                }
              }}
              placeholder="@GoogleDevelopers ou selecione um candidato acima"
              autoComplete="off"
              className="w-full rounded-xl border border-line bg-background px-4 py-2.5 text-sm"
            />
            {selectedCandidate && (
              <p className="text-xs text-brand-lime-text">
                Canal confirmado: <strong>{selectedCandidate.title}</strong> ({selectedCandidate.externalId})
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="analyze-campaign" className="text-sm font-semibold">
              Campanha YouShop (opcional — adiciona checklist CONAR e prevenção de estorno)
            </label>
            <select
              id="analyze-campaign"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="w-full rounded-xl border border-line bg-background px-4 py-2.5 text-sm"
            >
              <option value="">Sem campanha fixa (diagnóstico geral do canal)</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.brand} ({c.commissionRate}% comissão)
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
          <input
            type="checkbox"
            checked={consentConfirmed}
            onChange={(event) => setConsentConfirmed(event.target.checked)}
            className="mt-1 accent-brand-navy"
          />
          <span>
            Confirmo que tenho autorização e base legal para analisar este conteúdo público e enviar
            até 80 comentários anonimizados (sem identificadores de autor) e até 3 miniaturas ao
            Gemini configurado no servidor. O app não persiste os comentários.
          </span>
        </label>

        <button
          type="submit"
          disabled={analyzing || !consentConfirmed || targetInput.trim().length < 2}
          className="rounded-full bg-brand-lime px-5 py-2.5 text-sm font-semibold text-brand-lime-ink hover:bg-brand-lime-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {analyzing ? "Executando ETL e analisando…" : "Gerar relatório completo"}
        </button>

        {analyzeError && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {analyzeError}
          </p>
        )}

        <p className="text-xs leading-relaxed text-muted">
          Requer <code>YOUTUBE_API_KEY</code> no servidor para dados oficiais. Se{" "}
          <code>GEMINI_API_KEY</code> não estiver configurada ou sofrer rate-limit, o relatório
          mantém as métricas reais da API do YouTube e ativa automaticamente o fallback determinístico.
        </p>
      </form>

      {report ? (
        <Report report={report} />
      ) : (
        platformCapabilities.length > 0 && (
          <PlatformCapabilitiesPanel capabilities={platformCapabilities} />
        )
      )}
    </main>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-muted sm:px-6 sm:py-12">
          Carregando busca e análise oficial do YouTube…
        </main>
      }
    >
      <AnalyzeContent />
    </Suspense>
  );
}
