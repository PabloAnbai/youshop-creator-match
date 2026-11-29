export type PublicVideo = {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  thumbnailUrl: string | null;
};

export type PublicComment = {
  text: string;
  publishedAt: string;
};

export type CreatorChannel = {
  id: string;
  title: string;
  handle: string;
  description: string;
  url: string;
  publishedAt: string;
  subscriberCount: number | null;
  totalViews: number | null;
  totalVideos: number | null;
};

export type AnalyzedVideo = {
  id: string;
  title: string;
  publishedAt: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  viewsPerDay: number | null;
  engagementRatePercent: number | null;
};

export type VideoOutlier = {
  videoId: string;
  title: string;
  viewsPerDay: number;
  channelMedianViewsPerDay: number;
  multipleOfMedian: number;
  interpretation: string;
};

export type PublicMetrics = {
  videosAnalyzed: number;
  commentsAnalyzed: number;
  medianViewsPerVideo: number | null;
  medianViewsPerDay: number | null;
  medianEngagementRatePercent: number | null;
  medianViewsToSubscribersPercent: number | null;
  analyzedVideos: AnalyzedVideo[];
  performanceOutliers: VideoOutlier[];
  spikeDetectionNote: string;
};

export type Confidence = "baixa" | "média" | "alta";

export type CreatorSemanticAnalysis = {
  voice: { summary: string; signals: string[] };
  values: { value: string; evidence: string; confidence: Confidence }[];
  vocabulary: { terms: string[]; register: string; expressions: string[] };
  niches: { niche: string; evidence: string[]; confidence: Confidence }[];
  sensitiveTopics: { topic: string; evidence: string; context: string }[];
  commentThemes: { theme: string; count: number; percent: number }[];
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
    mixed: number;
    classified: number;
    unclassified: number;
  };
  audienceInterests: { interest: string; evidence: string; confidence: Confidence }[];
  objects: { label: string; videoIds: string[]; confidence: Confidence }[];
  visualCoverage: { thumbnailsAnalyzed: number; thumbnailsAvailable: number };
  limitations: string[];
};

import type { PlatformConnectionState } from "./etl/schemas";
import type { Campaign, CatalogIdentityMatch } from "./types";

export type CampaignFitAssessment = {
  campaignId: string;
  campaignName: string;
  brand: string;
  productType: "fisico" | "digital";
  commissionRate: number;
  ticketBrl: number;
  complianceAlert: string;
  conarChecklist: string[];
  operationalRiskNotes: string[];
  suggestedAffiliateAngle: string;
};

export type CreatorAnalysisReport = {
  generatedAt: string;
  source: "youtube-data-api";
  analysisSource: "gemini" | "fallback";
  analysisModel: string;
  fallbackReason?: "missing_api_key" | "rate_limited" | "api_error" | "invalid_format";
  channel: CreatorChannel;
  metrics: PublicMetrics;
  analysis: CreatorSemanticAnalysis;
  campaignFit: CampaignFitAssessment | null;
  identityMatch: CatalogIdentityMatch | null;
  platformCapabilities: PlatformConnectionState[];
  dataLimitations: string[];
};

export function buildCampaignFitAssessment(
  channel: CreatorChannel,
  metrics: PublicMetrics,
  analysis: CreatorSemanticAnalysis,
  campaign: Campaign,
): CampaignFitAssessment {
  const operationalRiskNotes: string[] = [];

  if (metrics.performanceOutliers.length > 0) {
    operationalRiskNotes.push(
      `${metrics.performanceOutliers.length} vídeo(s) apresentaram desempenho atípico (≥ 3× a mediana). Avalie se o alcance recorrente do canal sustenta a meta sem depender de picos isolados.`,
    );
  }
  if (analysis.sensitiveTopics.length > 0) {
    operationalRiskNotes.push(
      `Foram identificados ${analysis.sensitiveTopics.length} tema(s) sensível(is) no conteúdo recente; alinhe diretrizes de brand safety com a marca ${campaign.brand} antes da ativação.`,
    );
  }
  if (channel.subscriberCount === null) {
    operationalRiskNotes.push(
      "Contagem de inscritos oculta pelo canal; baseie a negociação em views medianas observadas e metas por link rastreável.",
    );
  }
  if (operationalRiskNotes.length === 0) {
    operationalRiskNotes.push(
      "Nenhum sinal crítico adicional detectado na amostra recente; mantenha revisão humana de roteiro antes da publicação.",
    );
  }

  const conarChecklist = [
    "Inserir identificação clara de publicidade (#publi / parceria paga) no título, descrição e aviso verbal do vídeo.",
    `Cumprir regra específica da campanha: ${campaign.complianceAlert}`,
    `Utilizar link exclusivo rastreável da YouShop (${campaign.commissionRate}% de comissão sobre ticket de R$ ${campaign.ticketBrl}) para atribuição transparente.`,
    "Evitar promessas de resultado garantido para prevenir estornos, chargebacks e reclamações no atendimento ao comprador.",
  ];

  const firstNiche = analysis.niches[0]?.niche ?? "conteúdo principal do canal";
  const suggestedAffiliateAngle = `Conectar "${campaign.name}" (${campaign.brand}) ao universo de ${firstNiche} com demonstração prática alinhada ao objetivo da campanha: ${campaign.goal}`;

  return {
    campaignId: campaign.id,
    campaignName: campaign.name,
    brand: campaign.brand,
    productType: campaign.productType,
    commissionRate: campaign.commissionRate,
    ticketBrl: campaign.ticketBrl,
    complianceAlert: campaign.complianceAlert,
    conarChecklist,
    operationalRiskNotes,
    suggestedAffiliateAngle,
  };
}

export function buildDeterministicSemanticFallback(
  channel: CreatorChannel,
  videos: PublicVideo[],
  commentsCount: number,
  thumbnailsAvailable: number,
): CreatorSemanticAnalysis {
  const sampleTitles = videos.slice(0, 3).map((v) => v.title);
  return {
    voice: {
      summary: `Análise semântica em modo determinístico local para ${channel.title}. O canal reúne ${videos.length} vídeo(s) na amostra recente e ${commentsCount} comentário(s) públicos anonimizados.`,
      signals:
        sampleTitles.length > 0
          ? sampleTitles.map((title) => `Título recente: "${title.slice(0, 70)}"`)
          : ["Sem vídeos recentes disponíveis na amostra."],
    },
    values: [],
    vocabulary: {
      register: "Indisponível sem inferência de IA (configure GEMINI_API_KEY para leitura lexical).",
      terms: [],
      expressions: [],
    },
    niches: [],
    sensitiveTopics: [],
    commentThemes: [],
    sentiment: {
      positive: 0,
      neutral: 0,
      negative: 0,
      mixed: 0,
      classified: 0,
      unclassified: commentsCount,
    },
    audienceInterests: [],
    objects: [],
    visualCoverage: {
      thumbnailsAnalyzed: 0,
      thumbnailsAvailable,
    },
    limitations: [
      "Leitura semântica e visual via Gemini não foi executada (modo fallback determinístico); as métricas observadas da YouTube Data API v3 permanecem 100% reais.",
    ],
  };
}

export type SentimentLabel = "positive" | "neutral" | "negative" | "mixed";

export type RawSemanticAnalysis = {
  voice: { summary: string; signals: string[] };
  values: { value: string; evidence: string; confidence: Confidence }[];
  vocabulary: { terms: string[]; register: string; expressions: string[] };
  niches: { niche: string; evidence: string[]; confidence: Confidence }[];
  sensitiveTopics: { topic: string; evidence: string; context: string }[];
  commentThemes: { theme: string; commentIndexes: number[] }[];
  commentSentiments: { commentIndex: number; sentiment: SentimentLabel }[];
  audienceInterests: { interest: string; evidence: string; confidence: Confidence }[];
  objects: { label: string; videoIds: string[]; confidence: Confidence }[];
  limitations: string[];
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function viewsPerDay(video: PublicVideo, nowMs: number): number | null {
  if (video.views === null) return null;
  const publishedMs = Date.parse(video.publishedAt);
  if (!Number.isFinite(publishedMs)) return null;
  const ageDays = Math.max(1, (nowMs - publishedMs) / 86_400_000);
  return video.views / ageDays;
}

export function calculatePublicMetrics(
  videos: PublicVideo[],
  commentsAnalyzed: number,
  subscriberCount: number | null,
  nowMs = Date.now(),
): PublicMetrics {
  const analyzedVideos: AnalyzedVideo[] = videos.map((video) => {
    const dailyViews = viewsPerDay(video, nowMs);
    const engagementRate =
      video.views !== null && video.views > 0 && video.likes !== null && video.comments !== null
        ? ((video.likes + video.comments) / video.views) * 100
        : null;

    return {
      id: video.id,
      title: video.title,
      publishedAt: video.publishedAt,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      viewsPerDay: dailyViews,
      engagementRatePercent: engagementRate,
    };
  });

  const dailyViewRates = analyzedVideos.flatMap((video) =>
    video.viewsPerDay === null ? [] : [video.viewsPerDay],
  );
  const medianDailyViews = median(dailyViewRates);
  const medianViews = median(
    analyzedVideos.flatMap((video) => (video.views === null ? [] : [video.views])),
  );

  const performanceOutliers: VideoOutlier[] = [];
  if (dailyViewRates.length >= 10 && medianDailyViews !== null && medianDailyViews > 0) {
    const deviations = dailyViewRates.map((rate) => Math.abs(rate - medianDailyViews));
    const medianDeviation = median(deviations) ?? 0;

    for (const video of analyzedVideos) {
      if (video.viewsPerDay === null) continue;
      const multiple = video.viewsPerDay / medianDailyViews;
      const modifiedZ =
        medianDeviation > 0
          ? (0.6745 * (video.viewsPerDay - medianDailyViews)) / medianDeviation
          : multiple;

      if (multiple >= 3 && modifiedZ >= 3.5) {
        performanceOutliers.push({
          videoId: video.id,
          title: video.title,
          viewsPerDay: Math.round(video.viewsPerDay),
          channelMedianViewsPerDay: Math.round(medianDailyViews),
          multipleOfMedian: Math.round(multiple * 10) / 10,
          interpretation:
            "Desempenho atípico em relação à amostra recente; viralização legítima também pode explicar o resultado.",
        });
      }
    }
  }

  return {
    videosAnalyzed: videos.length,
    commentsAnalyzed,
    medianViewsPerVideo: medianViews === null ? null : Math.round(medianViews),
    medianViewsPerDay:
      medianDailyViews === null ? null : Math.round(medianDailyViews),
    medianEngagementRatePercent: median(
      analyzedVideos.flatMap((video) =>
        video.engagementRatePercent === null ? [] : [video.engagementRatePercent],
      ),
    ),
    medianViewsToSubscribersPercent:
      subscriberCount && subscriberCount > 0 && medianViews !== null
        ? (medianViews / subscriberCount) * 100
        : null,
    analyzedVideos,
    performanceOutliers,
    spikeDetectionNote:
      videos.length < 10
        ? "Amostra menor que 10 vídeos: insuficiente para sinalizar valores atípicos."
        : "A API fornece contagens acumuladas, não histórico temporal. O sinal compara visualizações por dia entre vídeos e não prova compra de tráfego ou atividade artificial.",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isConfidence(value: unknown): value is Confidence {
  return value === "baixa" || value === "média" || value === "alta";
}

function isSentimentLabel(value: unknown): value is SentimentLabel {
  return value === "positive" || value === "neutral" || value === "negative" || value === "mixed";
}

function parseEvidenceItems<T>(
  value: unknown,
  parse: (item: Record<string, unknown>) => T | null,
  limit: number,
): T[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: T[] = [];
  for (const item of value.slice(0, limit)) {
    if (!isRecord(item)) return null;
    const result = parse(item);
    if (result === null) return null;
    parsed.push(result);
  }
  return parsed;
}

export function parseRawSemanticAnalysis(value: unknown): RawSemanticAnalysis | null {
  if (!isRecord(value) || !isRecord(value.voice) || !isRecord(value.vocabulary)) return null;
  const voiceSummary = value.voice.summary;
  const voiceSignals = value.voice.signals;
  const register = value.vocabulary.register;
  const terms = value.vocabulary.terms;
  const expressions = value.vocabulary.expressions;
  if (
    !isString(voiceSummary) ||
    !Array.isArray(voiceSignals) ||
    !voiceSignals.every(isString) ||
    !isString(register) ||
    !Array.isArray(terms) ||
    !terms.every(isString) ||
    !Array.isArray(expressions) ||
    !expressions.every(isString)
  ) {
    return null;
  }

  const values = parseEvidenceItems(value.values, (item) => {
    if (!isString(item.value) || !isString(item.evidence) || !isConfidence(item.confidence)) return null;
    return { value: item.value, evidence: item.evidence, confidence: item.confidence };
  }, 8);
  const niches = parseEvidenceItems(value.niches, (item) => {
    if (
      !isString(item.niche) ||
      !Array.isArray(item.evidence) ||
      !item.evidence.every(isString) ||
      !isConfidence(item.confidence)
    ) return null;
    return { niche: item.niche, evidence: item.evidence.slice(0, 3), confidence: item.confidence };
  }, 8);
  const sensitiveTopics = parseEvidenceItems(value.sensitiveTopics, (item) => {
    if (!isString(item.topic) || !isString(item.evidence) || !isString(item.context)) return null;
    return { topic: item.topic, evidence: item.evidence, context: item.context };
  }, 8);
  const commentThemes = parseEvidenceItems(value.commentThemes, (item) => {
    if (
      !isString(item.theme) ||
      !Array.isArray(item.commentIndexes) ||
      !item.commentIndexes.every((index) => Number.isInteger(index) && index >= 0)
    ) return null;
    const indexes = item.commentIndexes.filter(
      (index): index is number => typeof index === "number" && Number.isInteger(index) && index >= 0,
    );
    return {
      theme: item.theme,
      commentIndexes: [...new Set(indexes)].slice(0, 100),
    };
  }, 12);
  const commentSentiments = parseEvidenceItems(value.commentSentiments, (item) => {
    if (
      !Number.isInteger(item.commentIndex) ||
      !isSentimentLabel(item.sentiment)
    ) return null;
    return { commentIndex: Number(item.commentIndex), sentiment: item.sentiment };
  }, 100);
  const audienceInterests = parseEvidenceItems(value.audienceInterests, (item) => {
    if (!isString(item.interest) || !isString(item.evidence) || !isConfidence(item.confidence)) return null;
    return { interest: item.interest, evidence: item.evidence, confidence: item.confidence };
  }, 8);
  const objects = parseEvidenceItems(value.objects, (item) => {
    if (
      !isString(item.label) ||
      !Array.isArray(item.videoIds) ||
      !item.videoIds.every(isString) ||
      !isConfidence(item.confidence)
    ) return null;
    return { label: item.label, videoIds: [...new Set(item.videoIds)].slice(0, 3), confidence: item.confidence };
  }, 20);
  const limitations = Array.isArray(value.limitations) && value.limitations.every(isString)
    ? value.limitations.slice(0, 8)
    : null;

  if (
    values === null ||
    niches === null ||
    sensitiveTopics === null ||
    commentThemes === null ||
    commentSentiments === null ||
    audienceInterests === null ||
    objects === null ||
    limitations === null
  ) {
    return null;
  }

  return {
    voice: { summary: voiceSummary, signals: voiceSignals.slice(0, 8) },
    values,
    vocabulary: {
      terms: terms.slice(0, 20),
      register,
      expressions: expressions.slice(0, 12),
    },
    niches,
    sensitiveTopics,
    commentThemes,
    commentSentiments,
    audienceInterests,
    objects,
    limitations,
  };
}

export function buildSemanticAnalysis(
  raw: RawSemanticAnalysis,
  commentCount: number,
  thumbnailsAnalyzed: number,
  thumbnailsAvailable: number,
): CreatorSemanticAnalysis {
  const sentiment = { positive: 0, neutral: 0, negative: 0, mixed: 0 };
  const seenCommentIndexes = new Set<number>();
  for (const item of raw.commentSentiments) {
    if (item.commentIndex < 0 || item.commentIndex >= commentCount || seenCommentIndexes.has(item.commentIndex)) continue;
    sentiment[item.sentiment]++;
    seenCommentIndexes.add(item.commentIndex);
  }

  const limitations = [...raw.limitations];
  if (thumbnailsAnalyzed < thumbnailsAvailable) {
    limitations.push(
      `Somente ${thumbnailsAnalyzed} de ${thumbnailsAvailable} miniaturas disponíveis puderam ser analisadas.`,
    );
  }
  if (thumbnailsAnalyzed === 0) {
    limitations.push("Reconhecimento visual indisponível: nenhuma miniatura foi analisada.");
  }

  return {
    voice: raw.voice,
    values: raw.values,
    vocabulary: raw.vocabulary,
    niches: raw.niches,
    sensitiveTopics: raw.sensitiveTopics,
    commentThemes: raw.commentThemes
      .map((theme) => {
        const validIndexes = theme.commentIndexes.filter((index) => index < commentCount);
        const count = new Set(validIndexes).size;
        return {
          theme: theme.theme,
          count,
          percent: commentCount > 0 ? Math.round((count / commentCount) * 100) : 0,
        };
      })
      .filter((theme) => theme.count > 0)
      .sort((a, b) => b.count - a.count),
    sentiment: {
      ...sentiment,
      classified: seenCommentIndexes.size,
      unclassified: Math.max(0, commentCount - seenCommentIndexes.size),
    },
    audienceInterests: raw.audienceInterests,
    objects: raw.objects.filter((item) =>
      item.videoIds.every((videoId) => videoId.trim().length > 0),
    ),
    visualCoverage: { thumbnailsAnalyzed, thumbnailsAvailable },
    limitations,
  };
}
