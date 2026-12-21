const HF_SPACE_ORIGIN = "https://keralatimetable-ktu-papers-api.hf.space";

const ALLOWED_ORIGINS = [
  "https://keralatimetable.in",
  "https://www.keralatimetable.in",
  "https://account.keralatimetable.in",
  "http://localhost:5500"
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const isAllowed = !origin || ALLOWED_ORIGINS.includes(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": isAllowed ? (origin || "https://keralatimetable.in") : "null",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    if (!isAllowed) {
      return new Response(JSON.stringify({ detail: "Forbidden origin" }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    }

    const url = new URL(request.url);
    const targetPath = url.pathname.replace(/^\/api/, "") || "/";
    const targetUrl = `${HF_SPACE_ORIGIN}${targetPath}${url.search}`;

    const headers = new Headers(request.headers);
    headers.set("Authorization", `Bearer ${env.HF_TOKEN}`);
    headers.set("Origin", "https://keralatimetable.in");
    headers.delete("Host");

    const upstreamRes = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body
    });

    const resHeaders = new Headers(upstreamRes.headers);
    resHeaders.set("Access-Control-Allow-Origin", origin || "https://keralatimetable.in");
    resHeaders.delete("x-powered-by");

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: resHeaders
    });
  }
};
