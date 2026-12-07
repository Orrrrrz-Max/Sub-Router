const UPSTREAM_ORIGIN = "https://ai.orbitlink.me";
// /v1 is an API-key surface, so the backend wants the main site here, not the
// distributor domain (see the note in functions/api).
const SITE_HOST = "www.wetoken.lol";

// Same geo-header scrub as functions/api: keep the upstream from tagging the
// visitor by country (see the note there).
const GEO_HEADERS = [
  "cf-ipcountry",
  "cf-connecting-ip",
  "x-forwarded-for",
  "x-real-ip",
  "true-client-ip",
  "forwarded",
];

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const upstream = new URL(incoming.pathname + incoming.search, UPSTREAM_ORIGIN);
  const headers = new Headers(context.request.headers);
  for (const name of GEO_HEADERS) headers.delete(name);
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
