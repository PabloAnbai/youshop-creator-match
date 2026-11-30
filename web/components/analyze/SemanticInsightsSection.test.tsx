import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { CreatorAnalysisReport } from "@/lib/creator-analysis";
import { SemanticInsightsSection } from "./SemanticInsightsSection";

function buildReport(overrides: {
  analysisSource?: "gemini" | "fallback";
  commentsAnalyzed?: number;
  sentiment?: CreatorAnalysisReport["analysis"]["sentiment"];
  commentThemes?: CreatorAnalysisReport["analysis"]["commentThemes"];
  audienceInterests?: CreatorAnalysisReport["analysis"]["audienceInterests"];
  sensitiveTopics?: CreatorAnalysisReport["analysis"]["sensitiveTopics"];
  visualCoverage?: CreatorAnalysisReport["analysis"]["visualCoverage"];
  withThumbnail?: boolean;
} = {}): CreatorAnalysisReport {
  const analysisSource = overrides.analysisSource ?? "gemini";
  const commentsAnalyzed = overrides.commentsAnalyzed ?? 10;
  return {
    generatedAt: "2026-11-30T12:00:00.000Z",
    source: "youtube-data-api",
    analysisSource,
    analysisModel: analysisSource === "gemini" ? "gemini-2.5-flash" : "deterministic-local-v1",
    ...(analysisSource === "fallback" ? { fallbackReason: "missing_api_key" as const } : {}),
    channel: {
      id: "UCtest123",
      title: "Canal Teste",
      handle: "@canalteste",
      description: "Descrição de teste.",
      url: "https://www.youtube.com/@canalteste",
      publishedAt: "2024-01-01T00:00:00.000Z",
      subscriberCount: 50_000,
      totalViews: 1_000_000,
      totalVideos: 40,
    },
    metrics: {
      videosAnalyzed: 1,
      commentsAnalyzed,
      medianViewsPerVideo: 10_000,
      medianViewsPerDay: 500,
      medianEngagementRatePercent: 4.5,
      medianViewsToSubscribersPercent: 20,
      analyzedVideos: [
        {
          id: "video-1",
          title: "Vídeo de exemplo",
          publishedAt: "2026-11-20T00:00:00.000Z",
          views: 10_000,
          likes: 400,
          comments: commentsAnalyzed,
          viewsPerDay: 1_000,
          engagementRatePercent: 4.1,
          thumbnailUrl: overrides.withThumbnail === false ? null : "https://i.ytimg.com/vi/video-1/hqdefault.jpg",
        },
      ],
      performanceOutliers: [],
      spikeDetectionNote: "Amostra insuficiente para sinalizar valores atípicos.",
    },
    analysis: {
      voice: { summary: "Tom informativo.", signals: ["Título recente"] },
      values: [{ value: "Transparência", evidence: "Mostra limitações", confidence: "média" }],
      vocabulary: { terms: ["teste"], register: "informal", expressions: [] },
      niches: [{ niche: "Tecnologia", evidence: ["Vídeo de exemplo"], confidence: "média" }],
      sensitiveTopics: overrides.sensitiveTopics ?? [],
      commentThemes: overrides.commentThemes ?? [],
      sentiment: overrides.sentiment ?? {
        positive: 3,
        neutral: 1,
        negative: 0,
        mixed: 0,
        classified: 4,
        unclassified: Math.max(0, commentsAnalyzed - 4),
      },
      audienceInterests: overrides.audienceInterests ?? [],
      objects: [],
      visualCoverage: overrides.visualCoverage ?? {
        thumbnailsAnalyzed: analysisSource === "gemini" ? 1 : 0,
        thumbnailsAvailable: overrides.withThumbnail === false ? 0 : 1,
      },
      limitations: [],
    },
    campaignFit: null,
    identityMatch: null,
    platformCapabilities: [],
    dataLimitations: [],
  };
}

test("hides zeroed sentiment bars and clarifies unavailable comment sections when no comments were collected", () => {
  const report = buildReport({
    commentsAnalyzed: 0,
    sentiment: {
      positive: 0,
      neutral: 0,
      negative: 0,
      mixed: 0,
      classified: 0,
      unclassified: 0,
    },
  });

  const html = renderToStaticMarkup(
    <SemanticInsightsSection
      report={report}
      fallbackLabel="Modo Fallback · GEMINI_API_KEY ausente"
    />,
  );

  assert.match(html, /Sentimento indisponível: nenhum comentário público coletado/);
  assert.doesNotMatch(html, /0 \(0%\)/);
  assert.doesNotMatch(html, />Positivo</);
  assert.match(html, /Indisponível: nenhum comentário público coletado na amostra\./);
  assert.doesNotMatch(html, /Sem padrões suficientes nos comentários amostrados\./);
  assert.doesNotMatch(html, /Nenhum tema recorrente identificado/);
});

test("hides sentiment bars when comments exist but none could be classified", () => {
  const report = buildReport({
    commentsAnalyzed: 10,
    sentiment: {
      positive: 0,
      neutral: 0,
      negative: 0,
      mixed: 0,
      classified: 0,
      unclassified: 10,
    },
  });

  const html = renderToStaticMarkup(
    <SemanticInsightsSection
      report={report}
      fallbackLabel="Modo Fallback · GEMINI_API_KEY ausente"
    />,
  );

  assert.match(html, /0 classificados · 10 sem classificação/);
  assert.match(html, /Sentimento indisponível: nenhum dos comentários coletados pôde ser classificado\./);
  assert.doesNotMatch(html, /0 \(0%\)/);
  assert.match(html, /Sem padrões suficientes nos comentários amostrados\./);
  assert.match(html, /Nenhum tema recorrente identificado nos comentários amostrados\./);
});

test("computes sentiment percentages from classified comments rather than total sampled comments", () => {
  const report = buildReport({
    commentsAnalyzed: 10,
    sentiment: {
      positive: 3,
      neutral: 0,
      negative: 1,
      mixed: 0,
      classified: 4,
      unclassified: 6,
    },
  });

  const html = renderToStaticMarkup(
    <SemanticInsightsSection
      report={report}
      fallbackLabel="Modo Fallback · GEMINI_API_KEY ausente"
    />,
  );

  assert.match(html, /4 classificados · 6 sem classificação \(percentuais calculados sobre os classificados\)/);
  assert.match(html, /3 \(75%\)/);
  assert.match(html, /1 \(25%\)/);
  assert.match(html, /width:75%/);
  assert.match(html, /width:25%/);
  assert.doesNotMatch(html, /3 \(30%\)/);
});

test("replaces AI badges and copy with deterministic fallback labels when running in lexical fallback mode", () => {
  const report = buildReport({
    analysisSource: "fallback",
    commentsAnalyzed: 4,
    sentiment: {
      positive: 2,
      neutral: 2,
      negative: 0,
      mixed: 0,
      classified: 4,
      unclassified: 0,
    },
    visualCoverage: { thumbnailsAnalyzed: 0, thumbnailsAvailable: 1 },
  });

  const html = renderToStaticMarkup(
    <SemanticInsightsSection
      report={report}
      fallbackLabel="Modo Fallback · GEMINI_API_KEY ausente"
    />,
  );

  assert.doesNotMatch(html, /Inferência Assistida por IA/);
  assert.match(html, /Modo Fallback · GEMINI_API_KEY ausente/);
  assert.match(html, /Heurística Lexical · Fallback/);
  assert.match(html, /Miniaturas observadas \(YouTube API\)/);
  assert.match(
    html,
    /1 miniatura\(s\) pública\(s\) disponível\(is\) na amostra; reconhecimento visual por IA indisponível no modo fallback\./,
  );
  assert.doesNotMatch(html, /0 analisadas por IA/);
  assert.match(
    html,
    /Detecção de temas sensíveis indisponível no modo fallback lexical; requer análise ativa do Gemini ou revisão humana\./,
  );
});

test("shows AI governance badges and visual coverage counts when Gemini analysis succeeds", () => {
  const report = buildReport({
    analysisSource: "gemini",
    commentsAnalyzed: 4,
    sentiment: {
      positive: 4,
      neutral: 0,
      negative: 0,
      mixed: 0,
      classified: 4,
      unclassified: 0,
    },
    visualCoverage: { thumbnailsAnalyzed: 1, thumbnailsAvailable: 2 },
  });

  const html = renderToStaticMarkup(
    <SemanticInsightsSection
      report={report}
      fallbackLabel="Modo Fallback · GEMINI_API_KEY ausente"
    />,
  );

  assert.match(html, /Inferência Assistida por IA · Revisão Humana/);
  assert.match(html, /1 analisadas por IA de 2 disponíveis/);
  assert.match(html, /Nenhum tema sensível identificado na amostra\./);
  assert.doesNotMatch(html, /Heurística Lexical · Fallback/);
});
