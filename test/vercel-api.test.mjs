import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import handler from "../api/[...path].mjs";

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

test("forwards Vercel product API requests to the shared handler", async () => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "server-only-key";
  globalThis.fetch = async () =>
    new Response("[]", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const headers = {};
  const result = {
    statusCode: 0,
    body: undefined,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(body) {
      this.body = body;
    },
  };

  await handler(
    {
      method: "GET",
      url: "/api/products",
      headers: { host: "modacios.vercel.app" },
    },
    result,
  );

  assert.equal(result.statusCode, 200);
  assert.equal(headers["content-type"], "application/json; charset=utf-8");
  assert.deepEqual(JSON.parse(result.body), []);
});
