import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildCreatorsFromPublicProfiles,
  createCreatorLookup,
} from "./public-creator-adapter.ts";
import type { PublicCreator, PublicCreatorPlatform } from "./types.ts";

const creators = JSON.parse(
  readFileSync(new URL("../public/data/public-creators.json", import.meta.url), "utf8"),
) as PublicCreator[];

test("public directory has 15 source-linked profiles per platform", () => {
  const counts: Record<PublicCreatorPlatform, number> = {
    instagram: 0,
    youtube: 0,
    tiktok: 0,
  };

  for (const creator of creators) {
    assert.match(creator.sourceUrl, /^https:\/\/(www\.)?(instagram\.com|tiktok\.com|youtube\.com)\//);
    assert.match(creator.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    if (creator.instagramProfile) {
      assert.match(creator.instagramProfile.handle, /^@[A-Za-z0-9._]+$/);
      assert.match(creator.instagramProfile.url, /^https:\/\/www\.instagram\.com\//);
      assert.ok(
        [`/${creator.instagramProfile.handle.slice(1)}`, `/${creator.instagramProfile.handle}`]
          .map((path) => path.toLowerCase())
          .includes(
            new URL(creator.instagramProfile.url).pathname.replace(/\/$/, "").toLowerCase(),
          ),
        `${creator.instagramProfile.handle} does not match ${creator.instagramProfile.url}`,
      );
    }
    assert.equal(creator.profiles.length, 1);
    const [profile] = creator.profiles;
    assert.equal(profile.url, creator.sourceUrl);
    assert.match(profile.url, /^https:\/\//);
    const profilePath = new URL(profile.url).pathname.replace(/\/$/, "").toLowerCase();
    assert.ok(
      [`/${profile.handle.slice(1)}`, `/${profile.handle}`]
        .map((path) => path.toLowerCase())
        .includes(profilePath),
      `${profile.handle} does not match ${profile.url}`,
    );
    counts[profile.platform]++;
  }

  assert.equal(creators.length, 45);
  assert.deepEqual(counts, { instagram: 15, youtube: 15, tiktok: 15 });
});

test("ranking profiles combine verified public accounts and keep distinct Bruna Tavares profiles separate", () => {
  const rankingCreators = buildCreatorsFromPublicProfiles(creators);
  const anitta = rankingCreators.find((creator) => creator.name === "Anitta");
  const brunaCards = rankingCreators.filter((creator) => creator.name === "Bruna Tavares");

  assert.equal(rankingCreators.length, 31);
  assert.equal(brunaCards.length, 2);
  assert.deepEqual(
    brunaCards.map((c) => c.slug).sort(),
    ["bruna-tavares-instagram", "bruna-tavares-tiktok"],
  );
  assert.deepEqual(anitta?.channels.sort(), ["instagram", "tiktok"]);
  assert.ok(anitta?.profiles.some((profile) => profile.platform === "instagram" && profile.url === "https://www.instagram.com/anitta/"));
  assert.ok(anitta?.profiles.every((profile) => profile.handle.startsWith("@") && profile.url.startsWith("https://")));
  assert.ok(rankingCreators.every((creator) => creator.category.length > 0));
  assert.ok(rankingCreators.every((creator) => creator.checkedAt.length > 0));
  assert.ok(rankingCreators.every((creator) => creator.sourceUrl.startsWith("https://")));
  assert.ok(rankingCreators.every((creator) => creator.niches.length > 0));
});

test("same display name with different Instagram identities stays on separate cards", () => {
  const [record] = creators;
  const differentPerson: PublicCreator = {
    ...record,
    slug: `${record.slug}-other`,
    instagramProfile: {
      handle: "@otherperson",
      url: "https://www.instagram.com/otherperson/",
    },
    profiles: [
      {
        platform: "tiktok",
        handle: "@otherperson",
        url: "https://www.tiktok.com/@otherperson/",
      },
    ],
    sourceUrl: "https://www.tiktok.com/@otherperson/",
  };
  const cards = buildCreatorsFromPublicProfiles([record, differentPerson]);

  assert.equal(cards.length, 2);
  assert.ok(cards.every((card) => card.name === record.name));
  assert.ok(cards.every((card) => card.profiles.length === 1));
  assert.ok(cards.some((card) => card.profiles[0].url === record.sourceUrl));
  assert.ok(cards.some((card) => card.profiles[0].url === differentPerson.sourceUrl));
});

test("conflicting accounts on one platform are split into separate cards", () => {
  const [record] = creators;
  const conflictingAccount: PublicCreator = {
    ...record,
    slug: `${record.slug}-conflict`,
    profiles: [
      {
        platform: record.profiles[0].platform,
        handle: "@differentaccount",
        url: "https://www.instagram.com/differentaccount/",
      },
    ],
    sourceUrl: "https://www.instagram.com/differentaccount/",
  };
  const cards = buildCreatorsFromPublicProfiles([record, conflictingAccount]);

  assert.equal(cards.length, 2);
  assert.ok(cards.every((card) => card.profiles.length === 1));
});

test("server creator lookup resolves slugs from the public ranking catalog", () => {
  const findCreator = createCreatorLookup(buildCreatorsFromPublicProfiles(creators));
  const firstProfile = creators[0];
  const creator = findCreator(firstProfile.slug.toUpperCase());

  assert.equal(creator?.name, firstProfile.name);
  assert.equal(creator?.category, "Entretenimento");
  assert.deepEqual(creator?.niches, ["entretenimento"]);
  assert.equal(findCreator("unknown-public-creator"), undefined);
});

test("records without instagramProfile fall back to platform URL identity safely", () => {
  const youtubeOnly: PublicCreator = {
    slug: "canal-sem-ig",
    name: "Canal Sem IG",
    category: "Tecnologia",
    profiles: [
      {
        platform: "youtube",
        handle: "@canalsemig",
        url: "https://www.youtube.com/@canalsemig",
      },
    ],
    sourceUrl: "https://www.youtube.com/@canalsemig",
    checkedAt: "2026-11-28",
  };
  const cards = buildCreatorsFromPublicProfiles([youtubeOnly]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].handle, "@canalsemig");
  assert.deepEqual(cards[0].niches, ["tech", "softwares"]);
});
