import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import productApi from "../api/index.mjs";

const originalFetch = globalThis.fetch;
const originalUrl = process.env.SUPABASE_URL;
const originalSecretKey = process.env.SUPABASE_SECRET_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) {
    delete process.env.SUPABASE_URL;
  } else {
    process.env.SUPABASE_URL = originalUrl;
  }
  if (originalSecretKey === undefined) {
    delete process.env.SUPABASE_SECRET_KEY;
  } else {
    process.env.SUPABASE_SECRET_KEY = originalSecretKey;
  }
});

test("forwards rewritten Vercel product API requests to the shared handler", async () => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "server-only-key";
  globalThis.fetch = async () =>
    new Response("[]", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const response = await productApi.fetch(
    new Request("https://modacios.vercel.app/api?path=products"),
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.deepEqual(await response.json(), []);
});
