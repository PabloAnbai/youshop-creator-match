import Image from "next/image";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import type { CreatorAnalysisReport } from "@/lib/creator-analysis";

type SemanticInsightsSectionProps = {
  report: CreatorAnalysisReport;
  fallbackLabel: string;
};

export function SemanticInsightsSection({
  report,
  fallbackLabel,
}: SemanticInsightsSectionProps) {
  const { metrics, analysis } = report;
  const isFallback = report.analysisSource === "fallback";
  const sampledThumbnails = metrics.analyzedVideos
    .slice(0, 3)
    .filter((video): video is typeof video & { thumbnailUrl: string } => Boolean(video.thumbnailUrl));
  const hasComments = metrics.commentsAnalyzed > 0;
  const classifiedComments = analysis.sentiment.classified;
  const hasClassifiedSentiment = classifiedComments > 0;
  const sentimentRows = [
    ["Positivo", analysis.sentiment.positive],
    ["Neutro", analysis.sentiment.neutral],
    ["Negativo", analysis.sentiment.negative],
    ["Misto", analysis.sentiment.mixed],
  ] as const;

  return (
    <>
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
            <GovernanceBadge
              kind={isFallback ? "deterministic" : "ai"}
              label={isFallback ? "Heurística Lexical · Fallback" : undefined}
            />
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
            <GovernanceBadge
              kind={isFallback ? "deterministic" : "ai"}
              label={isFallback ? "Heurística Lexical · Fallback" : undefined}
            />
          </div>
          <p className="text-xs text-muted">
            Inferência agregada de temas sem dados demográficos ou sensíveis; não representa necessariamente toda a audiência.
          </p>
          {!hasComments ? (
            <p className="text-sm text-muted">
              Indisponível: nenhum comentário público coletado na amostra.
            </p>
          ) : analysis.audienceInterests.length ? (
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
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">Sentimento dos comentários</h3>
            <GovernanceBadge
              kind={isFallback ? "deterministic" : "ai"}
              label={isFallback ? "Heurística Lexical · Fallback" : undefined}
            />
          </div>
          {!hasClassifiedSentiment ? (
            hasComments ? (
              <>
                <p className="text-xs text-muted">
                  {classifiedComments} classificados · {analysis.sentiment.unclassified} sem classificação
                </p>
                <p className="text-sm text-muted">
                  Sentimento indisponível: nenhum dos comentários coletados pôde ser classificado.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">
                Sentimento indisponível: nenhum comentário público coletado (comentários podem estar desativados ou ausentes na amostra).
              </p>
            )
          ) : (
            <>
              <p className="text-xs text-muted">
                {classifiedComments} classificados · {analysis.sentiment.unclassified} sem classificação
                {analysis.sentiment.unclassified > 0
                  ? " (percentuais calculados sobre os classificados)"
                  : ""}
              </p>
              {sentimentRows.map(([label, count]) => {
                const percent = Math.round((count / classifiedComments) * 100);
                const widthPercent = Math.min(100, (count / classifiedComments) * 100);
                return (
                  <div key={label}>
                    <div className="flex justify-between text-sm">
                      <span>{label}</span>
                      <span className="tabular-nums">
                        {count} ({percent}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full rounded-full bg-brand-lime"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </>
          )}
          <div className="border-t border-line pt-2">
            <h4 className="font-medium">Temas recorrentes</h4>
            {!hasComments ? (
              <p className="mt-1 text-sm text-muted">
                Indisponível: nenhum comentário público coletado na amostra.
              </p>
            ) : analysis.commentThemes.length ? (
              analysis.commentThemes.map((theme) => (
                <p key={theme.theme} className="mt-1 text-sm text-muted">
                  {theme.theme}: {theme.count} comentários ({theme.percent}% da amostra)
                </p>
              ))
            ) : (
              <p className="mt-1 text-sm text-muted">
                Nenhum tema recorrente identificado nos comentários amostrados.
              </p>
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
            <p className="text-sm text-muted">
              {isFallback
                ? "Detecção de temas sensíveis indisponível no modo fallback lexical; requer análise ativa do Gemini ou revisão humana."
                : "Nenhum tema sensível identificado na amostra."}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Reconhecimento visual em miniaturas</h3>
          <GovernanceBadge
            kind={isFallback ? "observed" : "ai"}
            label={isFallback ? "Miniaturas observadas (YouTube API)" : undefined}
          />
        </div>
        <p className="text-xs text-muted">
          {isFallback
            ? analysis.visualCoverage.thumbnailsAvailable > 0
              ? `${analysis.visualCoverage.thumbnailsAvailable} miniatura(s) pública(s) disponível(is) na amostra; reconhecimento visual por IA indisponível no modo fallback.`
              : "Nenhuma miniatura pública disponível na amostra; reconhecimento visual por IA indisponível no modo fallback."
            : `${analysis.visualCoverage.thumbnailsAnalyzed} analisadas por IA de ${analysis.visualCoverage.thumbnailsAvailable} disponíveis; miniaturas não representam necessariamente o vídeo completo.`}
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
              ? sampledThumbnails.length > 0
                ? "Miniaturas carregadas via YouTube Data API v3; o reconhecimento automático de objetos requer resposta ativa do Gemini (GEMINI_API_KEY)."
                : "O reconhecimento automático de objetos requer resposta ativa do Gemini (GEMINI_API_KEY)."
              : "Nenhum objeto reconhecido com confiança suficiente."}
          </p>
        )}
      </section>
    </>
  );
}
