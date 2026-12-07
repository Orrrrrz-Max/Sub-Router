const UPSTREAM_ORIGIN = "https://ai.orbitlink.me";
// The backend resolves the site from the forwarded site domain, and the two
// families of endpoints expect different answers: /api/dist/* wants the
// distributor domain, everything else (login, user, tokens) wants the main
// site. Using wetoken.lol for both is what made login answer 403
// "该接口不能通过当前站点域名访问".
const DIST_SITE_HOST = "wetoken.lol";
const MAIN_SITE_HOST = "www.wetoken.lol";

// The upstream derives `client_country` from the geo headers Cloudflare puts on
// the incoming request, then reports mainland_china_access_block_enabled. A
// Pages Function forwards the real visitor IP, so a CN visitor gets tagged CN
// and the site renders its "not available" screen. Nothing server-side is
// actually blocked, so drop the hints and let the edge IP stand in.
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
  const siteHost = incoming.pathname.startsWith("/api/dist/")
    ? DIST_SITE_HOST
    : MAIN_SITE_HOST;
  headers.set("X-Forwarded-Host", siteHost);
  headers.set("X-Original-Host", siteHost);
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
