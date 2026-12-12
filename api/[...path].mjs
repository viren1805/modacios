import { handler as productApiHandler } from "../netlify/functions/api.mjs";

function serializeBody(body) {
  if (body === undefined || body === null) {
    return "";
  }
  if (typeof body === "string") {
    return body;
  }
  if (Buffer.isBuffer(body)) {
    return body.toString("utf8");
  }
  return JSON.stringify(body);
}

export default async function handler(request, response) {
  const host = request.headers.host || "vercel.local";
  const rawUrl = new URL(request.url, "https://" + host).toString();
  const result = await productApiHandler({
    rawUrl,
    path: request.url,
    httpMethod: request.method,
    headers: request.headers,
    body: serializeBody(request.body),
  });

  response.statusCode = result.statusCode;
  for (const [name, value] of Object.entries(result.headers || {})) {
    response.setHeader(name, value);
  }
  response.end(result.body);
}
