// Run with `npm test` (node:test; Node strips the types via test/ts-hooks.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { rankCreators } from "./match.ts";
import { EMPTY_PROFILE } from "./profile-store.ts";
import type { Campaign, CampaignFilterProfile, Creator } from "./types.ts";

const makeCreator = (slug: string, over: Partial<Creator> = {}): Creator => ({
  id: slug,
  slug,
  name: slug,
  handle: `@${slug}`,
  profiles: [{ platform: "instagram", handle: `@${slug}`, url: `https://www.instagram.com/${slug}/` }],
  city: "São Paulo, SP",
  niches: ["cosmeticos"],
  channels: ["instagram"],
  bestFormats: ["Reels tutorial"],
  summary: "Perfil público",
  briefingChecklist: ["Checklist 1"],
  category: "Beleza",
  sourceUrl: "https://www.instagram.com/example/",
  checkedAt: "2026-11-27",
  ...over,
});

const makeProfile = (over: Partial<CampaignFilterProfile> = {}): CampaignFilterProfile => ({
  ...EMPTY_PROFILE,
  ...over,
});

const serumCampaign: Campaign = {
  id: "serum",
  name: "Sérum Vitamina C",
  brand: "GlowLab",
  productType: "fisico",
  niches: ["cosmeticos", "cuidados-pessoais"],
  preferredChannels: ["instagram", "tiktok"],
  recommendedMaturities: ["em-crescimento", "recorrente"],
  ticketBrl: 119,
  commissionRate: 18,
  goal: "Gerar demonstrações visuais",
  complianceAlert: "Proibido prometer cura clínica",
  description: "Skincare acessível",
};

test("campaign context filters to matching niches when profile niches are empty", () => {
  const list = [
    makeCreator("beauty", { niches: ["cosmeticos"], channels: ["instagram"] }),
    makeCreator("saas", { niches: ["softwares"], channels: ["youtube"] }),
  ];

  const ranked = rankCreators(list, makeProfile({ campaignId: "serum" }), serumCampaign);
  assert.deepEqual(
    ranked.map((r) => r.creator.slug),
    ["beauty"],
  );
  assert.deepEqual(ranked[0].matchedNiches, ["cosmeticos"]);
});

test("explicit niches and channels filter deterministically", () => {
  const list = [
    makeCreator("ig-init", {
      niches: ["suplementos"],
      channels: ["instagram"],
    }),
    makeCreator("tt-rec", {
      niches: ["suplementos", "fitness"],
      channels: ["tiktok", "instagram"],
    }),
  ];

  const ranked = rankCreators(
    list,
    makeProfile({ niches: ["suplementos"], channels: ["tiktok"] }),
  );
  assert.deepEqual(
    ranked.map((r) => r.creator.slug),
    ["tt-rec"],
  );
});

test("ranking rewards niche and public channel alignment", () => {
  const list = [
    makeCreator("partial", {
      niches: ["cosmeticos"],
      channels: ["blog"],
    }),
    makeCreator("strong", {
      niches: ["cosmeticos", "cuidados-pessoais"],
      channels: ["instagram", "tiktok"],
    }),
  ];

  const ranked = rankCreators(list, makeProfile({ campaignId: "serum" }), serumCampaign);
  assert.equal(ranked[0].creator.slug, "strong");
  assert.ok(ranked[0].score > ranked[1].score);
  assert.ok(ranked[0].score <= 100);
});

test("productType filter deterministically separates physical and digital product niches", () => {
  const list = [
    makeCreator("beauty", { niches: ["cosmeticos"], channels: ["instagram"] }),
    makeCreator("saas", { niches: ["softwares", "tech"], channels: ["youtube"] }),
    makeCreator("comedy", { niches: ["entretenimento"], channels: ["tiktok"] }),
  ];

  const physical = rankCreators(list, makeProfile({ productType: "fisico" }));
  assert.deepEqual(
    physical.map((r) => r.creator.slug),
    ["beauty"],
  );

  const digital = rankCreators(list, makeProfile({ productType: "digital" }));
  assert.deepEqual(
    digital.map((r) => r.creator.slug),
    ["saas"],
  );
});
