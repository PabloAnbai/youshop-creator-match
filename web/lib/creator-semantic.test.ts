import assert from "node:assert/strict";
import test from "node:test";
import type { CreatorChannel, PublicComment, PublicVideo } from "./creator-analysis.ts";
import { analyzePublicContent, buildSemanticPrompt } from "./creator-semantic.ts";

const SAMPLE_CHANNEL: CreatorChannel = {
  id: "UC1234567890123456789012",
  title: "Canal Skincare Real",
  handle: "@skincarereal",
  description: "Resenhas objetivas de dermocosméticos e rotinas acessíveis.".repeat(20),
  url: "https://www.youtube.com/@skincarereal",
  publishedAt: "2022-01-10T00:00:00Z",
  subscriberCount: 45_000,
  totalViews: 2_400_000,
  totalVideos: 120,
};

const SAMPLE_VIDEOS: PublicVideo[] = [
  {
    id: "vid-1",
    title: "Resenha Sérum Vitamina C",
    description: "Teste prático de textura e absorção.",
    publishedAt: "2026-10-01T12:00:00Z",
    views: 15_000,
    likes: 1_200,
    comments: 80,
    thumbnailUrl: "https://i.ytimg.com/vi/vid-1/hqdefault.jpg",
  },
];

test("buildSemanticPrompt caps comments at 80, truncates long text at 500 chars, and omits author fields", () => {
  const longText = "a".repeat(900);
  const comments: PublicComment[] = Array.from({ length: 100 }, (_, i) => ({
    text: i === 0 ? longText : `Comentário público ${i}`,
    publishedAt: "2026-10-02T10:00:00Z",
  }));

  const prompt = buildSemanticPrompt(SAMPLE_CHANNEL, SAMPLE_VIDEOS, comments, []);
  const marker = "Material:\n";
  const jsonStart = prompt.indexOf(marker) + marker.length;
  const jsonEnd = prompt.indexOf("\n\nMiniaturas anexadas");
  const embedded = JSON.parse(prompt.slice(jsonStart, jsonEnd)) as {
    channel: { description: string };
    publicComments: { index: number; text: string; publishedAt: string }[];
  };

  assert.equal(embedded.publicComments.length, 80);
  assert.equal(embedded.publicComments[0].text.length, 500);
  assert.equal(embedded.channel.description.length, 500);
  assert.deepEqual(Object.keys(embedded.publicComments[0]).sort(), ["index", "publishedAt", "text"]);
});

test("analyzePublicContent falls back deterministically when GEMINI_API_KEY is missing", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalGoogleKey = process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  try {
    const outcome = await analyzePublicContent(
      SAMPLE_CHANNEL,
      SAMPLE_VIDEOS,
      [
        { text: "Adorei a explicação clara sobre skincare!", publishedAt: "2026-10-02T10:00:00Z" },
        { text: "Skincare excelente, parabéns!", publishedAt: "2026-10-02T11:00:00Z" },
      ],
      [],
      1,
    );
    assert.equal(outcome.source, "fallback");
    assert.equal(outcome.fallbackReason, "missing_api_key");
    assert.equal(outcome.model, "local-deterministic");
    assert.ok(outcome.analysis.limitations.length > 0);
    assert.ok(outcome.analysis.niches.length > 0);
    assert.equal(outcome.analysis.sentiment.classified, 2);
    assert.equal(outcome.analysis.sentiment.positive, 2);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalGoogleKey;
  }
});

test("analyzePublicContent rejects malformed JSON and invalid schema with deterministic fallback", async () => {
  const malformed = await analyzePublicContent(
    SAMPLE_CHANNEL,
    SAMPLE_VIDEOS,
    [{ text: "Bom vídeo", publishedAt: "2026-10-02T10:00:00Z" }],
    [],
    0,
    null,
    { generateText: async () => "not valid json {" },
  );
  assert.equal(malformed.source, "fallback");
  assert.equal(malformed.fallbackReason, "invalid_format");

  const invalidSchema = await analyzePublicContent(
    SAMPLE_CHANNEL,
    SAMPLE_VIDEOS,
    [{ text: "Bom vídeo", publishedAt: "2026-10-02T10:00:00Z" }],
    [],
    0,
    null,
    { generateText: async () => JSON.stringify({ voice: { summary: "ok" } }) },
  );
  assert.equal(invalidSchema.source, "fallback");
  assert.equal(invalidSchema.fallbackReason, "invalid_format");
});

test("analyzePublicContent maps 429 errors to rate_limited fallback and parses valid Gemini JSON", async () => {
  const rateLimited = await analyzePublicContent(
    SAMPLE_CHANNEL,
    SAMPLE_VIDEOS,
    [{ text: "Bom vídeo", publishedAt: "2026-10-02T10:00:00Z" }],
    [],
    0,
    null,
    {
      generateText: async () => {
        const err = new Error("RESOURCE_EXHAUSTED") as Error & { status?: number };
        err.status = 429;
        throw err;
      },
    },
  );
  assert.equal(rateLimited.source, "fallback");
  assert.equal(rateLimited.fallbackReason, "rate_limited");

  const validPayload = {
    voice: { summary: "Didático e objetivo.", signals: ["explicativo"] },
    values: [{ value: "Transparência", evidence: "Mostra rótulo", confidence: "alta" }],
    vocabulary: { terms: ["vitamina C"], register: "acessível", expressions: ["na prática"] },
    niches: [{ niche: "Cosméticos", evidence: ["Resenha Sérum Vitamina C"], confidence: "alta" }],
    sensitiveTopics: [],
    commentThemes: [{ theme: "Dúvidas de uso", commentIndexes: [0] }],
    commentSentiments: [{ commentIndex: 0, sentiment: "positivo" }],
    audienceInterests: [{ interest: "Skincare diurno", evidence: "Pergunta sobre rotina", confidence: "media" }],
    objects: [
      { label: "frasco conta-gotas", videoIds: ["vid-1", "invented-id"], confidence: "alta" },
      { label: "objeto fantasma", videoIds: ["unknown-video"], confidence: "baixa" },
    ],
    limitations: ["Amostra reduzida."],
  };

  const success = await analyzePublicContent(
    SAMPLE_CHANNEL,
    SAMPLE_VIDEOS,
    [{ text: "Funciona de manhã?", publishedAt: "2026-10-02T10:00:00Z" }],
    [{ videoId: "vid-1", mimeType: "image/jpeg", data: "AAAA" }],
    1,
    null,
    { generateText: async () => JSON.stringify(validPayload) },
  );

  assert.equal(success.source, "gemini");
  assert.equal(success.analysis.sentiment.positive, 1);
  assert.equal(success.analysis.objects.length, 1);
  assert.deepEqual(success.analysis.objects[0].videoIds, ["vid-1"]);
});
