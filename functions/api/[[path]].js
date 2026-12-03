const UPSTREAM_ORIGIN = "https://ai.orbitlink.me";
const SITE_HOST = "wetoken.lol";

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const upstream = new URL(incoming.pathname + incoming.search, UPSTREAM_ORIGIN);
  const headers = new Headers(context.request.headers);
  headers.set("X-Forwarded-Host", SITE_HOST);
  headers.set("X-Original-Host", SITE_HOST);
  headers.set("X-Forwarded-Proto", incoming.protocol.slice(0, -1));
  headers.delete("host");

  const init = {
    method: context.request.method,
    headers,
    redirect: "manual",
  };
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    init.body = context.request.body;
  }

  const response = await fetch(upstream, init);
  const outputHeaders = new Headers(response.headers);
  outputHeaders.delete("content-encoding");
  outputHeaders.delete("content-length");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: outputHeaders,
  });
}
