import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { handler } from "../netlify/functions/api.mjs";

const originalFetch = globalThis.fetch;
const originalUrl = process.env.SUPABASE_URL;
const originalSecretKey = process.env.SUPABASE_SECRET_KEY;
const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) {
    delete process.env.SUPABASE_URL;
  } else {
    process.env.SUPABASE_URL = originalUrl;
  }
  if (originalServiceKey === undefined) {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  } else {
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
  }
  if (originalSecretKey === undefined) {
    delete process.env.SUPABASE_SECRET_KEY;
  } else {
    process.env.SUPABASE_SECRET_KEY = originalSecretKey;
  }
});

function configureSupabase() {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "server-only-key";
}

function request(path, options = {}) {
  return {
    rawUrl: "https://modacios.netlify.app" + path,
    path,
    httpMethod: options.method || "GET",
    headers: options.headers || {},
    body: options.body || "",
  };
}

test("serves public product rows from Supabase as storefront products", async () => {
  configureSupabase();
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify([
        {
          id: "piece-one",
          name: "Piece One",
          material: "Ivory linen",
          price: "148.00",
          color: "#c6b487",
          image_url: "",
          description: "Short description",
          about: "Details",
        },
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  const response = await handler(request("/api/products"));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), [
    {
      id: "piece-one",
      name: "Piece One",
      material: "Ivory linen",
      price: 148,
      color: "#c6b487",
      imageUrl: "",
      description: "Short description",
      about: "Details",
    },
  ]);
});

test("rejects product writes without an authorized Supabase user", async () => {
  configureSupabase();
  const response = await handler(
    request("/api/products/piece-one", {
      method: "DELETE",
      headers: {
        origin: "https://modacios.netlify.app",
        host: "modacios.netlify.app",
      },
    }),
  );
  assert.equal(response.statusCode, 401);
});

test("rejects product writes from a Supabase user without the admin claim", async () => {
  configureSupabase();
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ app_metadata: { is_admin: false } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const response = await handler(
    request("/api/products/piece-one", {
      method: "DELETE",
      headers: {
        authorization: "Bearer user-access-token",
        origin: "https://modacios.netlify.app",
        host: "modacios.netlify.app",
      },
    }),
  );
  assert.equal(response.statusCode, 403);
});

test("saves a product after verifying the admin claim", async () => {
  configureSupabase();
  const savedRow = {
    id: "piece-one",
    name: "Piece One",
    material: "Ivory linen",
    price: 148,
    color: "#c6b487",
    image_url: "",
    description: "Short description",
    about: "Details",
  };
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ app_metadata: { is_admin: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer server-only-key");
    return new Response(JSON.stringify([savedRow]), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };

  const product = {
    id: "piece-one",
    name: "Piece One",
    material: "Ivory linen",
    price: 148,
    color: "#c6b487",
    imageUrl: "",
    description: "Short description",
    about: "Details",
  };
  const response = await handler(
    request("/api/products/piece-one", {
      method: "PUT",
      headers: {
        authorization: "Bearer user-access-token",
        "content-type": "application/json",
        origin: "https://modacios.netlify.app",
        host: "modacios.netlify.app",
      },
      body: JSON.stringify(product),
    }),
  );
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), product);
});
