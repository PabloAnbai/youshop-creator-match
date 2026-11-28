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

test("ranking profiles combine public accounts without fabricated metrics", () => {
  const rankingCreators = buildCreatorsFromPublicProfiles(creators);
  const anitta = rankingCreators.find((creator) => creator.name === "Anitta");

  assert.equal(rankingCreators.length, 30);
  assert.equal(new Set(rankingCreators.map((creator) => creator.name)).size, 30);
  assert.deepEqual(anitta?.channels.sort(), ["instagram", "tiktok"]);
  assert.equal(anitta?.instagramProfile?.url, "https://www.instagram.com/anitta/");
  assert.ok(rankingCreators.every((creator) => creator.category.length > 0));
  assert.ok(rankingCreators.every((creator) => creator.checkedAt.length > 0));
  assert.ok(rankingCreators.every((creator) => creator.sourceUrl.startsWith("https://")));
  assert.ok(rankingCreators.every((creator) => creator.niches.length > 0));
});

test("server creator lookup resolves slugs from the public ranking catalog", () => {
  const findCreator = createCreatorLookup(buildCreatorsFromPublicProfiles(creators));
  const firstProfile = creators[0];
  const creator = findCreator(firstProfile.slug.toUpperCase());

  assert.equal(creator?.name, firstProfile.name);
  assert.equal(creator?.category, "Entretenimento");
  assert.equal(findCreator("unknown-public-creator"), undefined);
});
