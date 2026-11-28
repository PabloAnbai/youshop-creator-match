"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { CreatorAnalysisReport } from "@/lib/creator-analysis";

type ApiResponse = {
  ok?: boolean;
  report?: CreatorAnalysisReport;
  message?: string;
};

function number(value: number | null, maximumFractionDigits = 0): string {
  if (value === null || !Number.isFinite(value)) return "Não disponível";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
}

function percent(value: number | null): string {
  return value === null ? "Não disponível" : `${number(value, 2)}%`;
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

function Report({ report }: { report: CreatorAnalysisReport }) {
  const { channel, metrics, analysis } = report;
  const sentimentTotal = Math.max(1, metrics.commentsAnalyzed);
  const sentimentRows = [
    ["Positivo", analysis.sentiment.positive],
    ["Neutro", analysis.sentiment.neutral],
    ["Negativo", analysis.sentiment.negative],
    ["Misto", analysis.sentiment.mixed],
  ] as const;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Relatório calculado a partir da YouTube Data API
            </p>
            <h2 className="mt-2 text-2xl font-semibold">{channel.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {channel.handle} · {number(channel.subscriberCount)} inscritos públicos
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">{channel.description}</p>
          </div>
          <a
            href={channel.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-foreground/5"
          >
            Abrir canal ↗
          </a>
        </div>
        <p className="mt-4 text-xs text-muted">
          Gerado em {new Date(report.generatedAt).toLocaleString("pt-BR")} · Canal criado em{" "}
          {new Date(channel.publishedAt).toLocaleDateString("pt-BR")}
        </p>
      </header>

      <section aria-labelledby="metrics-heading" className="space-y-3">
        <h3 id="metrics-heading" className="text-lg font-semibold">Métricas observadas</h3>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Views medianas / vídeo" value={number(metrics.medianViewsPerVideo)} />
          <Metric label="Views medianas / dia" value={number(metrics.medianViewsPerDay)} />
          <Metric
            label="Engajamento público mediano"
            value={percent(metrics.medianEngagementRatePercent)}
            note="(likes + comentários) / views; apenas vídeos com dados completos"
          />
          <Metric
            label="Views / inscritos medianos"
            value={percent(metrics.medianViewsToSubscribersPercent)}
            note="Não disponível se inscritos estiverem ocultos"
          />
          <Metric label="Inscritos públicos" value={number(channel.subscriberCount)} />
          <Metric label="Views totais do canal" value={number(channel.totalViews)} />
          <Metric label="Vídeos no canal" value={number(channel.totalVideos)} />
          <Metric
            label="Amostra analisada"
            value={`${metrics.videosAnalyzed} vídeos · ${metrics.commentsAnalyzed} comentários`}
          />
        </dl>
      </section>

      <section aria-labelledby="semantic-heading" className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <h3 id="semantic-heading" className="text-lg font-semibold">Leitura semântica do conteúdo</h3>
        <div>
          <h4 className="font-medium">Tom de voz</h4>
          <p className="mt-1 text-sm leading-relaxed text-muted">{analysis.voice.summary}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {analysis.voice.signals.map((signal) => (
              <span key={signal} className="rounded-full bg-foreground/5 px-3 py-1 text-xs">{signal}</span>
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
            ) : <p className="mt-2 text-sm text-muted">Sem evidência suficiente na amostra.</p>}
          </div>
          <div>
            <h4 className="font-medium">Vocabulário e estilo</h4>
            <p className="mt-2 text-sm text-muted">{analysis.vocabulary.register}</p>
            <p className="mt-2 text-xs text-muted">Termos: {analysis.vocabulary.terms.join(" · ") || "não identificados"}</p>
            <p className="mt-1 text-xs text-muted">Expressões: {analysis.vocabulary.expressions.join(" · ") || "não identificadas"}</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h3 className="text-lg font-semibold">Nicho identificado no conteúdo</h3>
          {analysis.niches.length ? analysis.niches.map((item) => (
            <div key={item.niche} className="border-t border-line pt-3">
              <p className="font-medium">{item.niche} <span className="text-xs text-muted">· confiança {item.confidence}</span></p>
              <ul className="mt-1 list-disc pl-5 text-sm text-muted">
                {item.evidence.map((evidence) => <li key={evidence}>{evidence}</li>)}
              </ul>
            </div>
          )) : <p className="text-sm text-muted">Evidência insuficiente para inferir um nicho.</p>}
        </div>
        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h3 className="text-lg font-semibold">Interesses sugeridos pelos comentários</h3>
          <p className="text-xs text-muted">Inferência agregada da amostra; não representa necessariamente toda a audiência.</p>
          {analysis.audienceInterests.length ? analysis.audienceInterests.map((item) => (
            <p key={`${item.interest}-${item.evidence}`} className="border-t border-line pt-3 text-sm">
              <strong>{item.interest}</strong> <span className="text-xs text-muted">· {item.confidence}</span>
              <span className="mt-1 block text-muted">{item.evidence}</span>
            </p>
          )) : <p className="text-sm text-muted">Sem padrões suficientes nos comentários amostrados.</p>}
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
                <span className="tabular-nums">{count} ({Math.round((count / sentimentTotal) * 100)}%)</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-foreground/10">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${Math.min(100, (count / sentimentTotal) * 100)}%` }}
                />
              </div>
            </div>
          ))}
          <div className="border-t border-line pt-2">
            <h4 className="font-medium">Temas recorrentes</h4>
            {analysis.commentThemes.length ? analysis.commentThemes.map((theme) => (
              <p key={theme.theme} className="mt-1 text-sm text-muted">
                {theme.theme}: {theme.count} comentários ({theme.percent}% da amostra)
              </p>
            )) : <p className="mt-1 text-sm text-muted">Nenhum tema recorrente identificado.</p>}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h3 className="text-lg font-semibold">Temas sensíveis mencionados</h3>
          <p className="text-xs text-muted">Somente temas explicitamente presentes no conteúdo; não são atributos inferidos do creator ou comentaristas.</p>
          {analysis.sensitiveTopics.length ? analysis.sensitiveTopics.map((topic) => (
            <div key={`${topic.topic}-${topic.evidence}`} className="border-t border-line pt-3">
              <p className="font-medium">{topic.topic}</p>
              <p className="mt-1 text-sm text-muted">Evidência: “{topic.evidence}”</p>
              <p className="mt-1 text-sm text-muted">Contexto: {topic.context}</p>
            </div>
          )) : <p className="text-sm text-muted">Nenhum tema sensível identificado na amostra.</p>}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <h3 className="text-lg font-semibold">Reconhecimento visual em miniaturas</h3>
        <p className="text-xs text-muted">
          {analysis.visualCoverage.thumbnailsAnalyzed} analisadas de {analysis.visualCoverage.thumbnailsAvailable} disponíveis; miniaturas não representam necessariamente o vídeo completo.
        </p>
        {analysis.objects.length ? (
          <div className="flex flex-wrap gap-2">
            {analysis.objects.map((object) => (
              <span key={`${object.label}-${object.videoIds.join(",")}`} className="rounded-full border border-line px-3 py-1 text-sm">
                {object.label} · {object.confidence}
              </span>
            ))}
          </div>
        ) : <p className="text-sm text-muted">Nenhum objeto reconhecido com confiança suficiente.</p>}
      </section>

      <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 sm:p-6">
        <h3 className="text-lg font-semibold">Padrões atípicos de desempenho</h3>
        <p className="text-sm text-muted">{metrics.spikeDetectionNote}</p>
        {metrics.performanceOutliers.length ? (
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {metrics.performanceOutliers.map((item) => (
              <li key={item.videoId}>
                <strong>{item.title}</strong>: {number(item.viewsPerDay)} views/dia, {item.multipleOfMedian}× a mediana do canal.
                <span className="block text-muted">{item.interpretation}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Nenhum valor atípico foi sinalizado nessa amostra.</p>}
      </section>

      <section className="rounded-xl border border-line p-4">
        <h3 className="font-semibold">Limitações desta análise</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
          {[...report.dataLimitations, ...analysis.limitations].map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
    </div>
  );
}

export default function AnalyzePage() {
  const [handle, setHandle] = useState("");
  const [consent, setConsent] = useState(false);
  const [report, setReport] = useState<CreatorAnalysisReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReport(null);
    setLoading(true);
    try {
      const response = await fetch("/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle, consent }),
      });
      const payload = (await response.json()) as ApiResponse;
      if (!response.ok || !payload.ok || !payload.report) {
        throw new Error(payload.message || "Não foi possível concluir a análise.");
      }
      setReport(payload.report);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado ao solicitar a análise.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <nav className="flex items-center justify-between gap-4">
        <Link href="/" className="text-sm text-muted hover:text-foreground hover:underline">← Voltar à curadoria</Link>
        <span className="rounded-full border border-line bg-card px-3 py-1 text-xs text-muted">Análise via API oficial</span>
      </nav>

      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Análise de conteúdo e audiência no YouTube
        </h1>
        <p className="text-base leading-relaxed text-muted sm:text-lg">
          Analisa métricas públicas, vídeos recentes, comentários e miniaturas. As conclusões semânticas são inferências com evidências, não fatos sobre pessoas.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="space-y-2">
          <label htmlFor="youtube-handle" className="text-sm font-semibold">Handle do canal</label>
          <input
            id="youtube-handle"
            required
            minLength={3}
            maxLength={31}
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            placeholder="@GoogleDevelopers"
            autoComplete="off"
            className="w-full rounded-xl border border-line bg-background px-4 py-3 text-sm"
          />
        </div>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            className="mt-1 accent-emerald-600"
          />
          <span>
            Confirmo que tenho autorização e base legal para analisar este conteúdo público e enviar até 80 comentários e 3 miniaturas ao Gemini configurado no servidor. O app não armazena os comentários nem identificadores de comentaristas.
          </span>
        </label>
        <button
          type="submit"
          disabled={loading || !consent}
          className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Coletando e analisando…" : "Analisar canal"}
        </button>
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <p className="text-xs leading-relaxed text-muted">
          Requer YOUTUBE_API_KEY e GEMINI_API_KEY configuradas no servidor. A integração atual analisa canais públicos do YouTube; Instagram e TikTok exigem permissões e tokens próprios.
        </p>
      </form>

      {report && <Report report={report} />}
    </main>
  );
}
