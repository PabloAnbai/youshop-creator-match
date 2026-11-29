// Unit tests for deterministic Identity Resolution, Confidence Score, KYC normalizers, and LGPD guards.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DISALLOWED_IDENTITY_TECHNIQUES,
  evaluateCuratedGroupIdentity,
  extractDeclaredSocialLinks,
  jaroWinklerSimilarity,
  normalizeAndValidateBrTaxId,
  normalizeBrPhone,
  normalizeEmail,
  normalizePersonName,
  resolveAuthenticatedIdentity,
  resolveCatalogMatchForYouTubeChannel,
  scoreYouTubeChannelAgainstCreator,
} from "./identity-resolution.ts";
import { buildCreatorsFromPublicProfiles } from "./public-creator-adapter.ts";
import type { PublicCreator } from "./types.ts";

const publicCreators = JSON.parse(
  readFileSync(new URL("../public/data/public-creators.json", import.meta.url), "utf8"),
) as PublicCreator[];
const catalog = buildCreatorsFromPublicProfiles(publicCreators);

test("canonical normalizers standardize email, BR phone, person name, and mathematically validate CPF/CNPJ", () => {
  assert.equal(normalizeEmail("  Creator.Test@YouShop.com.br "), "creator.test@youshop.com.br");
  assert.equal(normalizeEmail("not-an-email"), null);

  assert.equal(normalizeBrPhone("(11) 98765-4321"), "+5511987654321");
  assert.equal(normalizeBrPhone("+55 11 98765-4321"), "+5511987654321");
  assert.equal(normalizeBrPhone("011 3333-4444"), "+551133334444");
  assert.equal(normalizeBrPhone("12345"), null);

  assert.equal(normalizePersonName("João S. Silva"), "joao s silva");
  assert.equal(normalizePersonName("  Nathália   Arcuri! "), "nathalia arcuri");

  // Valid mathematical CPF (529.982.247-25) & valid CNPJ (11.222.333/0001-81)
  assert.deepEqual(normalizeAndValidateBrTaxId("529.982.247-25"), {
    type: "cpf",
    normalized: "52998224725",
  });
  assert.deepEqual(normalizeAndValidateBrTaxId("11.222.333/0001-81"), {
    type: "cnpj",
    normalized: "11222333000181",
  });
  // Invalid check digit and repeated digits rejected
  assert.equal(normalizeAndValidateBrTaxId("529.982.247-26"), null);
  assert.equal(normalizeAndValidateBrTaxId("111.111.111-11"), null);
  assert.equal(normalizeAndValidateBrTaxId("00.000.000/0000-00"), null);
});

test("extractDeclaredSocialLinks parses official Instagram and TikTok links from YouTube descriptions", () => {
  const description = `
    Me siga nas redes oficiais:
    Instagram: https://www.instagram.com/niinasecrets/
    Reels (ignorar): https://instagram.com/reel/Cx12345/
    TikTok: tiktok.com/@niinasecrets?lang=pt-BR
    Explorar (ignorar): https://www.tiktok.com/discover/skincare
  `;
  const links = extractDeclaredSocialLinks(description);
  assert.deepEqual(
    links.map((l) => [l.platform, l.normalizedHandle]),
    [
      ["instagram", "niinasecrets"],
      ["tiktok", "niinasecrets"],
    ],
  );
});

test("Jaro-Winkler detects realistic name and handle variations", () => {
  const nameScore = jaroWinklerSimilarity(
    normalizePersonName("João Silva"),
    normalizePersonName("Joao S. Silva"),
  );
  assert.ok(nameScore >= 0.93, `Expected >= 0.93, got ${nameScore}`);

  const virginiaScore = jaroWinklerSimilarity("virginia", "virginiafonseca");
  assert.ok(virginiaScore >= 0.88, `Expected >= 0.88, got ${virginiaScore}`);

  const t3ddyScore = jaroWinklerSimilarity("t3ddy", "t3ddyyyy");
  assert.ok(t3ddyScore >= 0.88, `Expected >= 0.88, got ${t3ddyScore}`);
});

test("authenticated onboarding resolution unifies on strong identifiers and blocks name-only homonyms", () => {
  const taxMatch = resolveAuthenticatedIdentity(
    { taxId: "529.982.247-25", displayName: "Creator A" },
    { taxId: "52998224725", displayName: "Creator A LTDA" },
  );
  assert.equal(taxMatch.decision, "verified_exact");
  assert.equal(taxMatch.confidenceScore, 100);
  assert.equal(taxMatch.ownershipVerified, true);

  const emailMatch = resolveAuthenticatedIdentity(
    { email: "MARIA@YOUSHOOP.COM", phone: "11 99999-0001" },
    { email: "maria@youshoop.com", phone: "21 98888-0002" },
  );
  assert.equal(emailMatch.decision, "verified_exact");
  assert.equal(emailMatch.confidenceScore, 95);

  const homonym = resolveAuthenticatedIdentity(
    { displayName: "João Silva", handle: "@joaosilva_sp" },
    { displayName: "Joao S. Silva", handle: "@cozinhacomjoao" },
  );
  assert.equal(homonym.decision, "keep_separate");
  assert.ok(homonym.confidenceScore <= 40);
  assert.ok(homonym.signals.some((s) => s.code === "homonym_guard"));
});

test("live YouTube channel resolves catalog matches via cross-links, exact handles, similar handles, and enforces anti-homonym & conflict guards", () => {
  const niina = catalog.find((c) => c.name === "Niina Secrets");
  const juliette = catalog.find((c) => c.name === "Juliette");
  const manual = catalog.find((c) => c.name === "Manual do Mundo");
  assert.ok(niina && juliette && manual);

  // 1. Exact cross-platform handle + high name similarity WITHOUT declared cross-link -> suggest_review (capped at 75 pts to block homonym collisions like @brunatavares)
  const niinaExactHandle = resolveCatalogMatchForYouTubeChannel(
    {
      handle: "@niinasecrets",
      title: "Niina Secrets",
      description: "Vídeos semanais de beleza e skincare.",
    },
    catalog,
  );
  assert.equal(niinaExactHandle?.catalogSlug, niina.slug);
  assert.equal(niinaExactHandle?.decision, "suggest_review");
  assert.equal(niinaExactHandle?.confidenceScore, 75);
  assert.equal(niinaExactHandle?.ownershipVerified, false);

  // 2. Auto-link via official declared cross-link in YouTube description even if YouTube handle differs
  const niinaCrossLink = scoreYouTubeChannelAgainstCreator(
    {
      handle: "@canaldaniinaoficial",
      title: "Canal da Niina",
      description: "Meu Instagram oficial: https://www.instagram.com/niinasecrets/",
    },
    niina,
  );
  assert.equal(niinaCrossLink.decision, "auto_link");
  assert.ok(niinaCrossLink.confidenceScore >= 85);
  assert.ok(niinaCrossLink.signals.some((s) => s.code === "declared_cross_link"));

  // 3. Suggest review when handle is similar (prefix / Jaro-Winkler) + name is similar, without cross-link
  const niinaSimilar = scoreYouTubeChannelAgainstCreator(
    {
      handle: "@niinasecretsoficial",
      title: "Niina Secrets",
      description: "Beleza e rotina.",
    },
    niina,
  );
  assert.equal(niinaSimilar.decision, "suggest_review");
  assert.equal(niinaSimilar.confidenceScore, 65);
  assert.ok(niinaSimilar.signals.some((s) => s.code === "handle_similar"));

  // 4. Homonym / fan-club guard: same display name with unrelated handle stays separate
  const fanClub = scoreYouTubeChannelAgainstCreator(
    {
      handle: "@cortesdafama99",
      title: "Juliette",
      description: "Melhores momentos e entrevistas.",
    },
    juliette,
  );
  assert.equal(fanClub.decision, "keep_separate");
  assert.ok(fanClub.confidenceScore <= 40);
  assert.ok(fanClub.signals.some((s) => s.code === "homonym_guard"));

  // 5. Same-platform conflict guard: different YouTube handle when catalog already has a YouTube channel
  const ytConflict = scoreYouTubeChannelAgainstCreator(
    {
      handle: "@manualdomundocortes",
      title: "Manual do Mundo",
      description: "Experiências",
    },
    manual,
  );
  assert.equal(ytConflict.decision, "keep_separate");
  assert.equal(ytConflict.confidenceScore, 0);
  assert.ok(ytConflict.signals.some((s) => s.code === "platform_conflict"));
});

test("curated multi-platform profiles carry auditable identityResolution metadata and explicit LGPD exclusions", () => {
  const virginia = catalog.find((c) => c.name === "Virginia Fonseca");
  assert.ok(virginia?.identityResolution);
  assert.equal(virginia.identityResolution.decision, "auto_link");
  assert.equal(virginia.identityResolution.ownershipVerified, false);
  assert.ok(virginia.identityResolution.signals.some((s) => s.code === "handle_similar"));

  assert.ok(
    DISALLOWED_IDENTITY_TECHNIQUES.some((t) => t.technique.toLowerCase().includes("facial")),
  );
  assert.ok(
    DISALLOWED_IDENTITY_TECHNIQUES.some((t) => t.technique.toLowerCase().includes("sherlock")),
  );

  // Unanchored homonym + identical @handle across platforms never auto-links
  const unanchoredPair = evaluateCuratedGroupIdentity([
    {
      slug: "bruna-tavares-instagram",
      name: "Bruna Tavares",
      category: "Beleza",
      instagramProfile: { handle: "@brunatavares", url: "https://www.instagram.com/brunatavares/" },
      profiles: [{ platform: "instagram", handle: "@brunatavares", url: "https://www.instagram.com/brunatavares/" }],
      sourceUrl: "https://www.instagram.com/brunatavares/",
      checkedAt: "2026-11-29",
    },
    {
      slug: "bruna-tavares-tiktok",
      name: "Bruna Tavares",
      category: "Beleza",
      profiles: [{ platform: "tiktok", handle: "@brunatavares", url: "https://www.tiktok.com/@brunatavares/" }],
      sourceUrl: "https://www.tiktok.com/@brunatavares/",
      checkedAt: "2026-11-29",
    },
  ]);
  assert.equal(unanchoredPair.decision, "suggest_review");
  assert.equal(unanchoredPair.confidenceScore, 75);
});
