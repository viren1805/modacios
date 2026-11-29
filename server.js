const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const root = __dirname;
const productsFile = path.join(root, "data", "products.json");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const adminPassword = process.env.ADMIN_PASSWORD || "";
const adminSessions = new Map();
const failedAdminLogins = new Map();
const eventClients = new Set();
const adminSessionCookie = "modacios_admin_session";
const adminSessionLifetime = 8 * 60 * 60 * 1000;
const loginWindow = 15 * 60 * 1000;
const maxLoginAttempts = 5;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
if (adminPassword && Buffer.byteLength(adminPassword, "utf8") < 16) {
  throw new Error("ADMIN_PASSWORD must be at least 16 bytes long.");
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isLoopbackAddress(address) {
  return (
    address === "::1" ||
    address === "::ffff:127.0.0.1" ||
    (typeof address === "string" && address.startsWith("127."))
  );
}

function requireLoopback(request) {
  if (!isLoopbackAddress(request.socket.remoteAddress)) {
    throw new HttpError(
      403,
      "Admin sign-in and product changes are only allowed from this computer.",
    );
  }
}

function requireSameOrigin(request) {
  const origin = request.headers.origin;
  const hostHeader = request.headers.host;
  if (typeof origin !== "string" || typeof hostHeader !== "string") {
    throw new HttpError(403, "The request origin could not be verified.");
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new HttpError(403, "The request origin could not be verified.");
  }

  const expectedProtocol = request.socket.encrypted ? "https:" : "http:";
  if (
    parsedOrigin.host.toLowerCase() !== hostHeader.toLowerCase() ||
    parsedOrigin.protocol !== expectedProtocol ||
    !["127.0.0.1", "localhost", "[::1]"].includes(
      parsedOrigin.hostname.toLowerCase(),
    )
  ) {
    throw new HttpError(403, "Admin requests must use a loopback site origin.");
  }
}

function readCookie(request, name) {
  const cookies = request.headers.cookie || "";
  for (const cookie of cookies.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator === -1) {
      continue;
    }
    if (cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim();
    }
  }
  return "";
}

function hasAdminSession(request) {
  const token = readCookie(request, adminSessionCookie);
  const expiresAt = adminSessions.get(token);
  if (!token || !expiresAt) {
    return false;
  }
  if (expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(request) {
  if (!adminPassword) {
    throw new HttpError(
      503,
      "Admin changes are disabled. Configure ADMIN_PASSWORD and restart the server.",
    );
  }
  requireLoopback(request);
  requireSameOrigin(request);
  if (!hasAdminSession(request)) {
    throw new HttpError(401, "Sign in to manage products.");
  }
}

function passwordMatches(candidate) {
  const hash = function (value) {
    return crypto.createHash("sha256").update(value, "utf8").digest();
  };
  return crypto.timingSafeEqual(hash(candidate), hash(adminPassword));
}

function isLoginLocked(address) {
  const record = failedAdminLogins.get(address);
  if (!record) {
    return false;
  }
  if (record.lockedUntil > Date.now()) {
    return true;
  }
  if (record.windowStart + loginWindow <= Date.now()) {
    failedAdminLogins.delete(address);
  }
  return false;
}

function recordFailedLogin(address) {
  const now = Date.now();
  let record = failedAdminLogins.get(address);
  if (!record || record.windowStart + loginWindow <= now) {
    record = { count: 0, windowStart: now, lockedUntil: 0 };
  }
  record.count += 1;
  if (record.count >= maxLoginAttempts) {
    record.lockedUntil = now + loginWindow;
  }
  failedAdminLogins.set(address, record);
}

function setAdminSessionCookie(request, response, token) {
  const secure = request.socket.encrypted ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    adminSessionCookie +
      "=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      Math.floor(adminSessionLifetime / 1000) +
      secure,
  );
}

function clearAdminSessionCookie(request, response) {
  const secure = request.socket.encrypted ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    adminSessionCookie + "=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" + secure,
  );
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

function normalizeProduct(product) {
  return {
    ...product,
    description: typeof product.description === "string" ? product.description : "",
    about: typeof product.about === "string" ? product.about : "",
  };
}

async function readProducts() {
  const contents = await fs.readFile(productsFile, "utf8");
  let products;

  try {
    products = JSON.parse(contents);
  } catch (error) {
    throw new Error("The shared product data file contains invalid JSON.", {
      cause: error,
    });
  }

  if (!Array.isArray(products) || !products.every(isProduct)) {
    throw new Error("The shared product data file has an invalid format.");
  }

  return products.map(normalizeProduct);
}

async function writeProducts(products) {
  const temporaryFile = productsFile + "." + process.pid + ".tmp";
  await fs.writeFile(temporaryFile, JSON.stringify(products, null, 2) + "\n");
  await fs.rename(temporaryFile, productsFile);
}

let writeQueue = Promise.resolve();

function updateProducts(update) {
  const operation = writeQueue.then(async function () {
    const products = await readProducts();
    const result = update(products);
    await writeProducts(products);
    return result;
  });
  writeQueue = operation.then(
    function () {},
    function () {},
  );
  return operation;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request, maxBytes = 1024 * 1024) {
  if (!request.headers["content-type"]?.includes("application/json")) {
    throw new HttpError(415, "Send product data as JSON.");
  }

  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > maxBytes) {
      throw new HttpError(413, "The request body is too large.");
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "The request body contains invalid JSON.");
  }
}

async function serveStatic(request, response, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    throw new HttpError(405, "This method is not allowed.");
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, "The requested path is invalid.");
  }

  const relativePath = decodedPath === "/" ? "modacious.html" : decodedPath;
  const filePath = path.resolve(root, "." + relativePath);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    throw new HttpError(404, "The requested file was not found.");
  }

  let file;
  try {
    file = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      throw new HttpError(404, "The requested file was not found.");
    }
    throw error;
  }

  const types = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
  };
  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Length": file.length,
    "Content-Type": types[path.extname(filePath)] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(request.method === "HEAD" ? undefined : file);
}

function broadcastProductsChanged() {
  for (const client of eventClients) {
    client.write("event: products-updated\ndata: {}\n\n");
  }
}

function serveProductEvents(request, response) {
  if (request.method !== "GET") {
    throw new HttpError(405, "This method is not allowed.");
  }

  response.writeHead(200, {
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Content-Type": "text/event-stream; charset=utf-8",
    "X-Accel-Buffering": "no",
  });
  response.write("retry: 3000\n\n");
  eventClients.add(response);
  response.on("close", function () {
    eventClients.delete(response);
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost");
  const pathname = url.pathname;

  if (pathname === "/api/admin/session") {
    if (request.method !== "GET") {
      throw new HttpError(405, "This method is not allowed.");
    }
    sendJson(response, 200, {
      configured: Boolean(adminPassword),
      authenticated: Boolean(adminPassword) && hasAdminSession(request),
    });
    return;
  }

  if (pathname === "/api/admin/login") {
    if (request.method !== "POST") {
      throw new HttpError(405, "This method is not allowed.");
    }
    if (!adminPassword) {
      throw new HttpError(
        503,
        "Admin access is disabled. Configure ADMIN_PASSWORD and restart the server.",
      );
    }
    requireLoopback(request);
    requireSameOrigin(request);

    const address = request.socket.remoteAddress || "unknown";
    if (isLoginLocked(address)) {
      throw new HttpError(429, "Too many sign-in attempts. Try again in 15 minutes.");
    }

    const body = await readJsonBody(request, 4096);
    const candidate =
      body !== null && typeof body === "object" && !Array.isArray(body)
        ? body.password
        : "";
    if (typeof candidate !== "string" || !passwordMatches(candidate)) {
      recordFailedLogin(address);
      throw new HttpError(401, "The admin password is incorrect.");
    }

    failedAdminLogins.delete(address);
    const now = Date.now();
    for (const [token, expiresAt] of adminSessions) {
      if (expiresAt <= now) {
        adminSessions.delete(token);
      }
    }
    const token = crypto.randomBytes(32).toString("hex");
    adminSessions.set(token, now + adminSessionLifetime);
    setAdminSessionCookie(request, response, token);
    sendJson(response, 200, { authenticated: true });
    return;
  }

  if (pathname === "/api/admin/logout") {
    if (request.method !== "POST") {
      throw new HttpError(405, "This method is not allowed.");
    }
    requireLoopback(request);
    requireSameOrigin(request);
    adminSessions.delete(readCookie(request, adminSessionCookie));
    clearAdminSessionCookie(request, response);
    sendJson(response, 200, { authenticated: false });
    return;
  }

  if (pathname === "/api/events") {
    serveProductEvents(request, response);
    return;
  }

  if (pathname === "/api/products") {
    if (request.method !== "GET") {
      throw new HttpError(405, "This method is not allowed.");
    }
    sendJson(response, 200, await readProducts());
    return;
  }

  const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch) {
    if (request.method === "PUT" || request.method === "DELETE") {
      requireAdmin(request);
    }

    let id;
    try {
      id = decodeURIComponent(productMatch[1]);
    } catch {
      throw new HttpError(400, "The product ID is invalid.");
    }
    if (!id) {
      throw new HttpError(400, "The product ID is required.");
    }

    if (request.method === "PUT") {
      const product = await readJsonBody(request);
      if (!isProduct(product) || product.id !== id) {
        throw new HttpError(400, "The product data is invalid.");
      }

      const savedProduct = normalizeProduct(product);
      await updateProducts(function (products) {
        const index = products.findIndex(function (item) {
          return item.id === id;
        });
        if (index === -1) {
          products.push(savedProduct);
        } else {
          products[index] = savedProduct;
        }
      });
      broadcastProductsChanged();
      sendJson(response, 200, savedProduct);
      return;
    }

    if (request.method === "DELETE") {
      await updateProducts(function (products) {
        const index = products.findIndex(function (item) {
          return item.id === id;
        });
        if (index === -1) {
          throw new HttpError(404, "The selected product no longer exists.");
        }
        products.splice(index, 1);
      });
      broadcastProductsChanged();
      sendJson(response, 200, { deleted: true });
      return;
    }

    throw new HttpError(405, "This method is not allowed.");
  }

  if (pathname.startsWith("/api/")) {
    throw new HttpError(404, "The requested API route was not found.");
  }

  await serveStatic(request, response, pathname);
}

const server = http.createServer(function (request, response) {
  handleRequest(request, response).catch(function (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status >= 500) {
      console.error("Request failed.", error);
    }
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    sendJson(response, status, {
      error: status === 500 ? "The server could not complete the request." : error.message,
    });
  });
});

server.listen(port, host, function () {
  console.log("Modacios is running at http://" + host + ":" + port);
});
