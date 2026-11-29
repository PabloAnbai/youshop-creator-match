import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildSemanticAnalysis,
  calculatePublicMetrics,
  parseRawSemanticAnalysis,
  type PublicVideo,
  type RawSemanticAnalysis,
} from "./creator-analysis.ts";

const now = Date.parse("2026-11-28T12:00:00.000Z");

function video(id: string, views: number, daysAgo = 2): PublicVideo {
  return {
    id,
    title: `Video ${id}`,
    description: "",
    publishedAt: new Date(now - daysAgo * 86_400_000).toISOString(),
    views,
    likes: Math.round(views * 0.02),
    comments: Math.round(views * 0.01),
    thumbnailUrl: null,
  };
}

test("public metrics derive medians and engagement from supplied API counts", () => {
  const metrics = calculatePublicMetrics(
    [video("a", 1_000), video("b", 3_000)],
    12,
    10_000,
    now,
  );

  assert.equal(metrics.medianViewsPerVideo, 2_000);
  assert.equal(metrics.medianViewsPerDay, 1_000);
  assert.equal(metrics.medianEngagementRatePercent, 3);
  assert.equal(metrics.medianViewsToSubscribersPercent, 20);
  assert.equal(metrics.commentsAnalyzed, 12);
  assert.equal(metrics.performanceOutliers.length, 0);
});

test("anomaly detection needs a sufficient sample and labels outliers as non-conclusive", () => {
  const shortSample = calculatePublicMetrics(
    Array.from({ length: 9 }, (_, index) => video(String(index), 1_000)),
    0,
    null,
    now,
  );
  assert.equal(shortSample.performanceOutliers.length, 0);
  assert.match(shortSample.spikeDetectionNote, /insuficiente/i);

  const fullSample = calculatePublicMetrics(
    [
      ...Array.from({ length: 9 }, (_, index) => video(String(index), 1_000)),
      video("outlier", 10_000),
    ],
    0,
    null,
    now,
  );
  assert.equal(fullSample.performanceOutliers.length, 1);
  assert.match(fullSample.performanceOutliers[0].interpretation, /não|viralização/i);
  assert.match(fullSample.spikeDetectionNote, /não prova/i);
});

const rawAnalysis: RawSemanticAnalysis = {
  voice: { summary: "Tom didático e informal.", signals: ["didático"] },
  values: [{ value: "transparência", evidence: "explica limitações", confidence: "média" }],
  vocabulary: { terms: ["rotina"], register: "informal", expressions: [] },
  niches: [{ niche: "beleza", evidence: ["tutorial de skincare"], confidence: "alta" }],
  sensitiveTopics: [],
  commentThemes: [{ theme: "rotina", commentIndexes: [0, 1, 1, 9] }],
  commentSentiments: [
    { commentIndex: 0, sentiment: "positive" },
    { commentIndex: 1, sentiment: "mixed" },
    { commentIndex: 1, sentiment: "negative" },
    { commentIndex: 9, sentiment: "negative" },
  ],
  audienceInterests: [{ interest: "cuidados com a pele", evidence: "perguntas recorrentes", confidence: "baixa" }],
  objects: [{ label: "frasco", videoIds: ["video-a"], confidence: "média" }],
  limitations: [],
};

test("semantic results aggregate only valid unique comment indexes", () => {
  const parsed = parseRawSemanticAnalysis(rawAnalysis);
  assert.ok(parsed);
  const result = buildSemanticAnalysis(parsed, 2, 1, 2);

  assert.deepEqual(result.sentiment, {
    positive: 1,
    neutral: 0,
    negative: 0,
    mixed: 1,
    classified: 2,
    unclassified: 0,
  });
  assert.deepEqual(result.commentThemes[0], { theme: "rotina", count: 2, percent: 100 });
  assert.equal(result.visualCoverage.thumbnailsAnalyzed, 1);
  assert.ok(result.limitations.some((item) => /1 de 2 miniaturas/iu.test(item)));
});

test("semantic parser rejects malformed model response instead of returning a success-shaped fallback", () => {
  assert.equal(parseRawSemanticAnalysis({ voice: { summary: "only part" } }), null);
});
