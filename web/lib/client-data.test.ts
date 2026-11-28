import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchJson } from "./client-data.ts";

test("fetchJson reports HTTP errors instead of treating them as data", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 404 });

  try {
    await assert.rejects(fetchJson("/data/missing.json"), /404/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
