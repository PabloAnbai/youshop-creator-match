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
  thumbnailUrl?: string | null;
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

export type FallbackReason = "missing_api_key" | "rate_limited" | "api_error" | "invalid_format";

const PT_STOPWORDS = new Set([
  "para", "como", "mais", "muito", "isso", "esse", "essa", "este", "esta", "aqui",
  "sobre", "tudo", "todos", "todas", "cada", "fazer", "feito", "feita", "quando",
  "onde", "porque", "porquê", "pelo", "pela", "pelos", "pelas", "entre", "depois",
  "antes", "agora", "ainda", "sempre", "nunca", "hoje", "ontem", "amanha", "amanhã",
  "canal", "video", "vídeo", "videos", "vídeos", "novo", "nova", "novos", "novas",
  "parte", "melhor", "melhores", "maior", "menor", "você", "voce", "vocês", "voces",
  "nosso", "nossa", "dele", "dela", "deles", "delas", "quem", "qual", "quais",
  "with", "from", "that", "this", "have", "your", "http", "https", "youtube",
  "inscreva", "deixe", "like", "redes", "sociais", "link", "links", "oficial",
]);

const NICHE_LEXICON: { niche: string; keywords: string[] }[] = [
  {
    niche: "Games e Gameplay",
    keywords: ["game", "games", "gameplay", "jogo", "jogos", "gamer", "playstation", "xbox", "nintendo", "steam", "gta", "minecraft", "valorant", "fortnite", "console", "rpg", "fps"],
  },
  {
    niche: "Tecnologia e Software",
    keywords: ["tecnologia", "tech", "software", "programação", "codigo", "código", "celular", "smartphone", "iphone", "android", "notebook", "computador", "inteligência artificial", "review", "unboxing", "aplicativo"],
  },
  {
    niche: "Finanças e Educação Financeira",
    keywords: ["finanças", "financas", "investimento", "investimentos", "investir", "dinheiro", "renda", "bolsa", "tesouro", "economia", "cartão", "cartao", "orçamento", "orcamento", "aposentadoria", "dividendos"],
  },
  {
    niche: "Beleza e Cuidados Pessoais",
    keywords: ["beleza", "maquiagem", "makeup", "skincare", "pele", "cabelo", "capilar", "cosméticos", "cosmeticos", "dermocosméticos", "hidratante", "sérum", "serum", "batom", "perfume"],
  },
  {
    niche: "Educação, Ciência e Produtividade",
    keywords: ["aula", "curso", "aprenda", "aprender", "tutorial", "como fazer", "ciência", "ciencia", "experimento", "estudo", "produtividade", "carreira", "explicação", "guia", "passo a passo"],
  },
  {
    niche: "Fitness, Saúde e Nutrição",
    keywords: ["treino", "academia", "fitness", "suplemento", "creatina", "whey", "dieta", "nutrição", "nutricao", "corrida", "musculação", "musculacao"],
  },
  {
    niche: "Moda e Lifestyle",
    keywords: ["moda", "look", "looks", "roupa", "roupas", "estilo", "vlog", "viagem", "compras", "provador", "acessórios", "acessorios"],
  },
  {
    niche: "Entretenimento, Cultura Pop e Humor",
    keywords: ["filme", "filmes", "série", "serie", "cinema", "trailer", "react", "reação", "reacao", "comédia", "comedia", "humor", "podcast", "cortes", "história", "historia", "música", "musica"],
  },
];

const POSITIVE_WORDS = [
  "bom", "boa", "ótimo", "otimo", "ótima", "otima", "excelente", "incrível", "incrivel",
  "amei", "adoro", "adorei", "parabéns", "parabens", "top", "melhor", "perfeito",
  "perfeita", "maravilhoso", "maravilhosa", "obrigado", "obrigada", "ajudou", "útil",
  "util", "sensacional", "brabo", "demais", "show", "massa", "legal", "curti", "❤️", "👏", "🔥", "😍",
];

const NEGATIVE_WORDS = [
  "ruim", "péssimo", "pessimo", "péssima", "pessima", "horrível", "horrivel", "erro",
  "errado", "enganoso", "mentira", "golpe", "triste", "decepção", "decepcao", "fraco",
  "pior", "infelizmente", "reclamação", "reclamacao", "travando", "problema", "odiei", "👎", "😡",
];

function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter(
    (word) => !PT_STOPWORDS.has(word) && !/^\d+$/.test(word),
  );
}

function classifyLexicalSentiment(text: string): SentimentLabel {
  const lower = text.toLowerCase();
  const hasPositive = POSITIVE_WORDS.some((token) => lower.includes(token));
  const hasNegative = NEGATIVE_WORDS.some((token) => lower.includes(token));
  if (hasPositive && hasNegative) return "mixed";
  if (hasPositive) return "positive";
  if (hasNegative) return "negative";
  return "neutral";
}

export function buildDeterministicSemanticFallback(
  channel: CreatorChannel,
  videos: PublicVideo[],
  commentsOrCount: PublicComment[] | number,
  thumbnailsAvailable: number,
  fallbackReason: FallbackReason = "missing_api_key",
): CreatorSemanticAnalysis {
  const sampledComments = Array.isArray(commentsOrCount)
    ? commentsOrCount.slice(0, 80)
    : [];
  const commentsCount = Array.isArray(commentsOrCount)
    ? sampledComments.length
    : commentsOrCount;

  const wordCounts = new Map<string, number>();
  const bigramCounts = new Map<string, number>();
  for (const video of videos) {
    const titleTokens = tokenizeWords(video.title);
    const descTokens = tokenizeWords(video.description.slice(0, 400));
    for (const token of [...titleTokens, ...descTokens]) {
      wordCounts.set(token, (wordCounts.get(token) ?? 0) + 1);
    }
    for (let i = 0; i < titleTokens.length - 1; i++) {
      const bigram = `${titleTokens[i]} ${titleTokens[i + 1]}`;
      bigramCounts.set(bigram, (bigramCounts.get(bigram) ?? 0) + 1);
    }
  }

  const topTerms = [...wordCounts.entries()]
    .filter(([, count]) => count >= (videos.length >= 3 ? 2 : 1))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([term]) => term);

  const topExpressions = [...bigramCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([phrase]) => phrase);

  const exclamations = videos.filter((video) => video.title.includes("!")).length;
  const questions = videos.filter((video) => video.title.includes("?")).length;
  const numberedSeries = videos.filter((video) => /#\d+|ep\.?\s*\d+|parte\s*\d+/i.test(video.title)).length;

  const styleTraits: string[] = [];
  if (numberedSeries >= 3) styleTraits.push("episódios/séries numeradas");
  if (exclamations >= Math.max(3, Math.ceil(videos.length * 0.4))) styleTraits.push("títulos enfáticos com exclamação");
  if (questions >= 3) styleTraits.push("chamadas em formato de pergunta");
  if (styleTraits.length === 0) styleTraits.push("títulos descritivos diretos");

  const sampleTitles = videos.slice(0, 3).map((v) => v.title);

  const niches: CreatorSemanticAnalysis["niches"] = [];
  for (const entry of NICHE_LEXICON) {
    const matchedTitles: string[] = [];
    let hits = 0;
    if (entry.keywords.some((kw) => channel.description.toLowerCase().includes(kw))) {
      hits += 2;
    }
    for (const video of videos) {
      const haystack = `${video.title} ${video.description.slice(0, 300)}`.toLowerCase();
      if (entry.keywords.some((kw) => haystack.includes(kw))) {
        hits += 1;
        if (matchedTitles.length < 3) matchedTitles.push(`Vídeo: "${video.title.slice(0, 80)}"`);
      }
    }
    if (hits >= 1 && matchedTitles.length > 0) {
      niches.push({
        niche: entry.niche,
        evidence: matchedTitles,
        confidence: hits >= 6 ? "média" : "baixa",
      });
    }
  }
  niches.sort((a, b) => b.evidence.length - a.evidence.length);

  const values: CreatorSemanticAnalysis["values"] = [];
  const disclosureVideo = videos.find((video) =>
    /#publi|parceria paga|publicidade|patrocínio|patrocinio|cupom/i.test(`${video.title} ${video.description}`),
  );
  if (disclosureVideo) {
    values.push({
      value: "Sinalização comercial / cupons em descrição",
      evidence: `Menção explícita em "${disclosureVideo.title.slice(0, 70)}"`,
      confidence: "média",
    });
  }
  if (numberedSeries >= 3) {
    values.push({
      value: "Continuidade editorial em série",
      evidence: `${numberedSeries} de ${videos.length} vídeos recentes seguem numeração sequencial.`,
      confidence: "média",
    });
  }
  const educationalVideo = videos.find((video) =>
    /como |tutorial|guia|explicando|passo a passo|dicas|aula|resenha/i.test(video.title),
  );
  if (educationalVideo) {
    values.push({
      value: "Abordagem demonstrativa / orientativa",
      evidence: `Formato observado em "${educationalVideo.title.slice(0, 70)}"`,
      confidence: "baixa",
    });
  }

  const sentiment = { positive: 0, neutral: 0, negative: 0, mixed: 0 };
  const commentWordIndexes = new Map<string, number[]>();
  sampledComments.forEach((comment, index) => {
    sentiment[classifyLexicalSentiment(comment.text)]++;
    const uniqueWords = new Set(tokenizeWords(comment.text));
    for (const word of uniqueWords) {
      const list = commentWordIndexes.get(word) ?? [];
      list.push(index);
      commentWordIndexes.set(word, list);
    }
  });

  const commentThemes = [...commentWordIndexes.entries()]
    .filter(([, indexes]) => indexes.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 6)
    .map(([theme, indexes]) => ({
      theme,
      count: indexes.length,
      percent: commentsCount > 0 ? Math.round((indexes.length / commentsCount) * 100) : 0,
    }));

  const audienceInterests: CreatorSemanticAnalysis["audienceInterests"] = commentThemes
    .slice(0, 4)
    .map((item) => ({
      interest: `Tópico recorrente nos comentários: ${item.theme}`,
      evidence: `Citado em ${item.count} comentário(s) da amostra pública (${item.percent}%).`,
      confidence: "baixa",
    }));

  const reasonLabel =
    fallbackReason === "missing_api_key"
      ? "GEMINI_API_KEY não configurada no servidor"
      : fallbackReason === "rate_limited"
        ? "limite temporário (429) da API Gemini"
        : fallbackReason === "invalid_format"
          ? "resposta do modelo fora do schema esperado"
          : "indisponibilidade temporária da API Gemini";

  return {
    voice: {
      summary: `Análise em modo determinístico local para ${channel.title} (${reasonLabel}). O canal reúne ${videos.length} vídeo(s) na amostra recente e ${commentsCount} comentário(s) públicos anonimizados, com predomínio de ${styleTraits.join(", ")}.`,
      signals:
        sampleTitles.length > 0
          ? sampleTitles.map((title) => `Título recente: "${title.slice(0, 70)}"`)
          : ["Sem vídeos recentes disponíveis na amostra."],
    },
    values,
    vocabulary: {
      register: `Heurística lexical determinística sobre títulos e descrições (${styleTraits.join("; ")}) — motivo do fallback: ${reasonLabel}.`,
      terms: topTerms,
      expressions: topExpressions,
    },
    niches: niches.slice(0, 4),
    sensitiveTopics: [],
    commentThemes,
    sentiment: {
      ...sentiment,
      classified: sampledComments.length,
      unclassified: Math.max(0, commentsCount - sampledComments.length),
    },
    audienceInterests,
    objects: [],
    visualCoverage: {
      thumbnailsAnalyzed: 0,
      thumbnailsAvailable,
    },
    limitations: [
      `Leitura multimodal via Gemini não concluída (${reasonLabel}); foi aplicada heurística lexical determinística sobre os dados reais da YouTube Data API v3.`,
      "Sentimento, vocabulário e nichos no modo determinístico usam correspondência lexical simples e exigem revisão humana.",
      "Reconhecimento de objetos em miniaturas requer resposta multimodal ativa do Gemini.",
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
      thumbnailUrl: video.thumbnailUrl,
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

function normalizeConfidence(value: unknown): Confidence | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "baixa" || normalized === "low") return "baixa";
  if (normalized === "média" || normalized === "media" || normalized === "medium") return "média";
  if (normalized === "alta" || normalized === "high") return "alta";
  return null;
}

function normalizeSentimentLabel(value: unknown): SentimentLabel | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "positive" || normalized === "positivo") return "positive";
  if (normalized === "neutral" || normalized === "neutro") return "neutral";
  if (normalized === "negative" || normalized === "negativo") return "negative";
  if (normalized === "mixed" || normalized === "misto") return "mixed";
  return null;
}

function parseEvidenceItems<T>(
  value: unknown,
  parse: (item: Record<string, unknown>) => T | null,
  limit: number,
): T[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: T[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const result = parse(item);
    if (result !== null) {
      parsed.push(result);
      if (parsed.length >= limit) break;
    }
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
    !isString(register) ||
    !Array.isArray(terms) ||
    !Array.isArray(expressions)
  ) {
    return null;
  }
  const cleanSignals = voiceSignals.filter(isString).map((item) => item.trim());
  const cleanTerms = terms.filter(isString).map((item) => item.trim());
  const cleanExpressions = expressions.filter(isString).map((item) => item.trim());

  const values = parseEvidenceItems(value.values, (item) => {
    const confidence = normalizeConfidence(item.confidence);
    if (!isString(item.value) || !isString(item.evidence) || !confidence) return null;
    return { value: item.value.trim(), evidence: item.evidence.trim(), confidence };
  }, 8);
  const niches = parseEvidenceItems(value.niches, (item) => {
    const confidence = normalizeConfidence(item.confidence);
    const rawEvidence = Array.isArray(item.evidence)
      ? item.evidence.filter(isString).map((entry) => entry.trim())
      : isString(item.evidence)
        ? [item.evidence.trim()]
        : [];
    if (!isString(item.niche) || rawEvidence.length === 0 || !confidence) return null;
    return { niche: item.niche.trim(), evidence: rawEvidence.slice(0, 3), confidence };
  }, 8);
  const sensitiveTopics = parseEvidenceItems(value.sensitiveTopics, (item) => {
    if (!isString(item.topic) || !isString(item.evidence) || !isString(item.context)) return null;
    return {
      topic: item.topic.trim(),
      evidence: item.evidence.trim(),
      context: item.context.trim(),
    };
  }, 8);
  const commentThemes = parseEvidenceItems(value.commentThemes, (item) => {
    if (!isString(item.theme) || !Array.isArray(item.commentIndexes)) return null;
    const indexes = item.commentIndexes.filter(
      (index): index is number => typeof index === "number" && Number.isInteger(index) && index >= 0,
    );
    if (indexes.length === 0) return null;
    return {
      theme: item.theme.trim(),
      commentIndexes: [...new Set(indexes)].slice(0, 100),
    };
  }, 12);
  const commentSentiments = parseEvidenceItems(value.commentSentiments, (item) => {
    const sentiment = normalizeSentimentLabel(item.sentiment);
    if (!Number.isInteger(item.commentIndex) || !sentiment) return null;
    return { commentIndex: Number(item.commentIndex), sentiment };
  }, 100);
  const audienceInterests = parseEvidenceItems(value.audienceInterests, (item) => {
    const confidence = normalizeConfidence(item.confidence);
    if (!isString(item.interest) || !isString(item.evidence) || !confidence) return null;
    return { interest: item.interest.trim(), evidence: item.evidence.trim(), confidence };
  }, 8);
  const objects = parseEvidenceItems(value.objects, (item) => {
    const confidence = normalizeConfidence(item.confidence);
    const ids = Array.isArray(item.videoIds)
      ? item.videoIds.filter(isString).map((id) => id.trim())
      : [];
    if (!isString(item.label) || ids.length === 0 || !confidence) return null;
    return { label: item.label.trim(), videoIds: [...new Set(ids)].slice(0, 3), confidence };
  }, 20);
  const limitations = Array.isArray(value.limitations)
    ? value.limitations.filter(isString).map((item) => item.trim()).slice(0, 8)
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
    voice: { summary: voiceSummary.trim(), signals: cleanSignals.slice(0, 8) },
    values,
    vocabulary: {
      terms: cleanTerms.slice(0, 20),
      register: register.trim(),
      expressions: cleanExpressions.slice(0, 12),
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
