const maxBodyBytes = 1024 * 1024;

function jsonResponse(statusCode, value) {
  return {
    statusCode,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
    body: JSON.stringify(value),
  };
}

function getConfig() {
  const projectUrl = process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!projectUrl || !serviceKey) {
    const error = new Error(
      "The product API is not configured. Add SUPABASE_URL and SUPABASE_SECRET_KEY to the hosting provider's environment variables.",
    );
    error.statusCode = 503;
    throw error;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(projectUrl);
  } catch {
    const error = new Error("SUPABASE_URL must be a valid HTTPS URL.");
    error.statusCode = 503;
    throw error;
  }
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    const error = new Error("SUPABASE_URL must be the base HTTPS project URL.");
    error.statusCode = 503;
    throw error;
  }
  return { projectUrl: parsedUrl.origin, serviceKey };
}

function getPath(event) {
  const rawPath = new URL(event.rawUrl || "https://netlify.local" + event.path).pathname;
  const apiPrefix = "/.netlify/functions/api";
  if (rawPath === apiPrefix) {
    return "/";
  }
  if (rawPath.startsWith(apiPrefix + "/")) {
    return rawPath.slice(apiPrefix.length);
  }
  if (rawPath === "/api") {
    return "/";
  }
  if (rawPath.startsWith("/api/")) {
    return rawPath.slice("/api".length);
  }
  return rawPath;
}

function parseBody(event) {
  if (!event.headers?.["content-type"]?.includes("application/json")) {
    const error = new Error("Send product data as JSON.");
    error.statusCode = 415;
    throw error;
  }
  const body = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64").toString("utf8")
    : event.body || "";
  if (Buffer.byteLength(body) > maxBodyBytes) {
    const error = new Error("The request body is too large.");
    error.statusCode = 413;
    throw error;
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("The request body contains invalid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function isProduct(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    typeof value.material === "string" &&
    value.material.trim().length > 0 &&
    typeof value.price === "number" &&
    Number.isFinite(value.price) &&
    value.price > 0 &&
    typeof value.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(value.color) &&
    typeof value.imageUrl === "string" &&
    (value.description === undefined || typeof value.description === "string") &&
    (value.about === undefined || typeof value.about === "string")
  );
}

function toApiProduct(row) {
  return {
    id: row.id,
    name: row.name,
    material: row.material,
    price: Number(row.price),
    color: row.color,
    imageUrl: row.image_url,
    description: row.description || "",
    about: row.about || "",
  };
}

function toDatabaseProduct(product) {
  return {
    id: product.id,
    name: product.name,
    material: product.material,
    price: product.price,
    color: product.color,
    image_url: product.imageUrl,
    description: product.description || "",
    about: product.about || "",
  };
}

async function supabaseRequest(path, options = {}) {
  const { projectUrl, serviceKey } = getConfig();
  const response = await fetch(projectUrl + path, {
    ...options,
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error("Supabase request failed.", response.status, detail);
    const error = new Error("The product database could not complete the request.");
    error.statusCode = 502;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

async function getAuthenticatedUser(event) {
  const authorization = event.headers?.authorization || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }

  const { projectUrl, serviceKey } = getConfig();
  const response = await fetch(projectUrl + "/auth/v1/user", {
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + match[1],
    },
  });
  if (response.status === 401 || response.status === 403) {
    return null;
  }
  if (!response.ok) {
    const error = new Error("Could not verify the admin account.");
    error.statusCode = 502;
    throw error;
  }
  return response.json();
}

async function requireAdmin(event) {
  const user = await getAuthenticatedUser(event);
  if (!user) {
    const error = new Error("Sign in to manage products.");
    error.statusCode = 401;
    throw error;
  }
  if (user.app_metadata?.is_admin !== true) {
    const error = new Error("This account is not authorized to manage products.");
    error.statusCode = 403;
    throw error;
  }
}

function requestHasSameOrigin(event) {
  const origin = event.headers?.origin;
  const host = event.headers?.host;
  if (!origin || !host) {
    return false;
  }
  try {
    const parsedOrigin = new URL(origin);
    return (
      parsedOrigin.protocol === "https:" &&
      parsedOrigin.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}

export async function handler(event) {
  try {
    const path = getPath(event);
    const method = event.httpMethod;

    if (path === "/admin/session") {
      if (method !== "GET") {
        return jsonResponse(405, { error: "This method is not allowed." });
      }
      getConfig();
      const user = await getAuthenticatedUser(event);
      return jsonResponse(200, {
        configured: true,
        authenticated: user?.app_metadata?.is_admin === true,
      });
    }

    if (path === "/products") {
      if (method !== "GET") {
        return jsonResponse(405, { error: "This method is not allowed." });
      }
      const rows = await supabaseRequest(
        "/rest/v1/products?select=id,name,material,price,color,image_url,description,about&order=name.asc",
      );
      return jsonResponse(200, rows.map(toApiProduct));
    }

    const productMatch = path.match(/^\/products\/([^/]+)$/);
    if (productMatch) {
      if (method !== "PUT" && method !== "DELETE") {
        return jsonResponse(405, { error: "This method is not allowed." });
      }
      if (!requestHasSameOrigin(event)) {
        const error = new Error("Admin requests must use the site origin.");
        error.statusCode = 403;
        throw error;
      }
      await requireAdmin(event);
      let id;
      try {
        id = decodeURIComponent(productMatch[1]);
      } catch {
        const error = new Error("The product ID is invalid.");
        error.statusCode = 400;
        throw error;
      }
      if (!id) {
        const error = new Error("The product ID is required.");
        error.statusCode = 400;
        throw error;
      }

      if (method === "PUT") {
        const product = parseBody(event);
        if (!isProduct(product) || product.id !== id) {
          const error = new Error("The product data is invalid.");
          error.statusCode = 400;
          throw error;
        }
        const query = new URLSearchParams({ on_conflict: "id" });
        const rows = await supabaseRequest(
          "/rest/v1/products?" + query,
          {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=representation" },
            body: JSON.stringify(toDatabaseProduct(product)),
          },
        );
        if (!rows.length) {
          throw new Error("The product database did not return the saved product.");
        }
        return jsonResponse(200, toApiProduct(rows[0]));
      }

      const query = new URLSearchParams({ id: "eq." + id });
      const deletedRows = await supabaseRequest("/rest/v1/products?" + query, {
        method: "DELETE",
        headers: { Prefer: "return=representation" },
      });
      if (!deletedRows.length) {
        const error = new Error("The selected product no longer exists.");
        error.statusCode = 404;
        throw error;
      }
      return jsonResponse(200, { deleted: true });
    }

    const error = new Error("The requested API route was not found.");
    error.statusCode = 404;
    throw error;
  } catch (error) {
    const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    if (statusCode >= 500) {
      console.error("Product API request failed.", error);
    }
    return jsonResponse(statusCode, {
      error:
        statusCode === 500
          ? "The server could not complete the request."
          : error.message,
    });
  }

}
