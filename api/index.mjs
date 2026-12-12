import { handler as productApiHandler } from "../netlify/functions/api.mjs";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const routedPath = url.searchParams.get("path");
    const pathname = routedPath === null ? url.pathname : "/api/" + routedPath;
    const rawUrl = new URL(pathname, url.origin).toString();
    const headers = Object.fromEntries(request.headers.entries());
    const body =
      request.method === "GET" || request.method === "HEAD"
        ? ""
        : await request.text();

    const result = await productApiHandler({
      rawUrl,
      path: pathname,
      httpMethod: request.method,
      headers,
      body,
    });

    return new Response(result.body, {
      status: result.statusCode,
      headers: result.headers,
    });
  },
};
