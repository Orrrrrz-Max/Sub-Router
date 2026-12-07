'use strict';

/**
 * The desktop shell serves the already-built SPA from disk and forwards the
 * API to the live site. Doing it through a local origin (instead of loading
 * https://wetoken.lol directly) keeps three things working the way the web app
 * expects them:
 *
 *   - relative axios URLs (`baseURL: ''`) resolve to something that answers,
 *   - the SPA owns every route, so /agent, /dashboard, /pricing all just work,
 *   - session cookies land on our own origin, so login survives a restart.
 */

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

// WA_UPSTREAM lets a self-hosted backend (or a test double) stand in for the
// public site without rebuilding the shell.
const UPSTREAM = new URL(process.env.WA_UPSTREAM || 'https://ai.orbitlink.me');
const UPSTREAM_HTTP = UPSTREAM.protocol === 'http:';
const UPSTREAM_PORT = Number(UPSTREAM.port) || (UPSTREAM_HTTP ? 80 : 443);
// The backend decides which site a request belongs to from the forwarded site
// domain, and the two families expect different answers: /api/dist/* wants the
// distributor domain, everything else (login, user, tokens, /v1) wants the main
// site. Mismatch it and the reply is 403 "该接口不能通过当前站点域名访问" — which
// is exactly what happened while both used wetoken.lol.
const DIST_SITE_HOST = 'wetoken.lol';
const MAIN_SITE_HOST = 'www.wetoken.lol';
const siteHostFor = (url) =>
  String(url || '').startsWith('/api/dist/') ? DIST_SITE_HOST : MAIN_SITE_HOST;
const PROXY_PREFIXES = ['/api/', '/v1/'];
// The app's own assets are content-hashed, so they can be cached hard.
const IMMUTABLE_PREFIX = '/assets/';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
]);

/** Country/geolocation headers the upstream would read as "this is a CN IP". */
const GEO_HEADERS = new Set([
  'cf-ipcountry',
  'cf-connecting-ip',
  'x-forwarded-for',
  'x-real-ip',
  'true-client-ip',
  'forwarded',
]);

/** Strip the bits of a Set-Cookie that can't survive a 127.0.0.1 origin. */
function cleanCookie(cookie) {
  return cookie
    .replace(/;\s*domain=[^;]*/gi, '')
    .replace(/;\s*secure/gi, '')
    // SameSite=None demands Secure, which we just removed; Lax is the sane
    // default for a single-origin desktop shell.
    .replace(/;\s*samesite=[^;]*/gi, '');
}

/** Upstream absolute URLs become local ones so redirects stay in the shell. */
function toLocal(value, port) {
  const hosts = [UPSTREAM.host, `www.${UPSTREAM.host}`, 'ai.orbitlink.me', 'wetoken.lol', 'www.wetoken.lol']
    .map((host) => host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  return String(value).replace(new RegExp(`https?://(?:${hosts})`, 'gi'), `http://127.0.0.1:${port}`);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function proxy(req, res, port, agent) {
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) continue;
    // Let the upstream see its own host; drop the dataless ones entirely.
    if (lower === 'host' || lower === 'origin' || lower === 'referer') continue;
    // Geo hints would tag the shell's traffic with the local network's country.
    // The app no longer gates on that, but keeping the header set clean means a
    // future backend rule can't turn this into a second block screen.
    if (GEO_HEADERS.has(lower)) continue;
    // Ask for identity encoding: the body is streamed straight through SSE and
    // we don't want to inflate gzip on the way.
    if (lower === 'accept-encoding') continue;
    headers[lower] = value;
  }
  headers.host = UPSTREAM.host;
  headers['accept-encoding'] = 'identity';
  // Tell the backend which site this shell is acting for (see siteHostFor).
  const siteHost = siteHostFor(req.url);
  headers['x-forwarded-host'] = siteHost;
  headers['x-original-host'] = siteHost;
  headers['x-forwarded-proto'] = 'https';

  const upstream = (UPSTREAM_HTTP ? http : https).request(
    {
      protocol: UPSTREAM.protocol,
      hostname: UPSTREAM.hostname,
      port: UPSTREAM_PORT,
      method: req.method,
      path: req.url,
      headers,
      agent,
    },
    (upstreamRes) => {
      const outHeaders = {};
      for (const [key, value] of Object.entries(upstreamRes.headers)) {
        const lower = key.toLowerCase();
        if (HOP_BY_HOP.has(lower)) continue;
        if (lower === 'set-cookie') {
          outHeaders['set-cookie'] = [].concat(value).map(cleanCookie);
          continue;
        }
        if (lower === 'location') {
          outHeaders.location = toLocal(value, port);
          continue;
        }
        outHeaders[lower] = value;
      }
      // Streaming responses must not be buffered or length-locked.
      delete outHeaders['content-length'];
      outHeaders['cache-control'] = outHeaders['cache-control'] || 'no-store';

      res.writeHead(upstreamRes.statusCode || 502, outHeaders);
      res.flushHeaders?.();
      upstreamRes.pipe(res);
      upstreamRes.on('error', () => res.destroy());
    }
  );

  upstream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    sendJson(res, 502, {
      success: false,
      message: `无法连接 wetoken 服务：${error.code || error.message}`,
    });
  });

  // No idle timeout: a long generation can stay quiet between tokens.
  upstream.setTimeout(0);
  req.pipe(upstream);
  req.on('aborted', () => upstream.destroy());
}

async function serveStatic(req, res, rawRoot, urlPath) {
  // Normalise once so mixed separators (posix vs win32) can't fail the
  // "inside the build directory" check below.
  const root = path.resolve(rawRoot);
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    sendJson(res, 400, { success: false, message: 'bad path' });
    return;
  }

  const normalized = path.normalize(decoded).replace(/^([/\\])+/, '');
  const target = path.join(root, normalized);
  // Never escape the build directory.
  if (target !== root && !target.startsWith(root + path.sep)) {
    sendJson(res, 403, { success: false, message: 'forbidden' });
    return;
  }

  let file = target;
  try {
    const stat = await fsp.stat(file);
    if (stat.isDirectory()) file = path.join(file, 'index.html');
  } catch {
    // Unknown paths belong to the SPA router; only requests that look like a
    // file (have an extension) should 404 for real.
    if (path.extname(normalized)) {
      sendJson(res, 404, { success: false, message: 'not found' });
      return;
    }
    file = path.join(root, 'index.html');
  }

  try {
    const stat = await fsp.stat(file);
    if (!stat.isFile()) throw new Error('not a file');
    const ext = path.extname(file).toLowerCase();
    const immutable = decoded.startsWith(IMMUTABLE_PREFIX);
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': immutable
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  } catch {
    sendJson(res, 404, { success: false, message: 'not found' });
  }
}

/**
 * Start the shell's origin. Tries each port in order and resolves with the one
 * that was actually taken, so the window can load the right URL.
 */
async function startServer({ root, agent, ports = [43117, 43118, 43119, 43120] }) {
  const handler = (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const port = req.socket.localPort;

    if (PROXY_PREFIXES.some((prefix) => urlPath === prefix.replace(/\/$/, '') || urlPath.startsWith(prefix))) {
      proxy(req, res, port, agent);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { success: false, message: 'method not allowed' });
      return;
    }
    serveStatic(req, res, root, urlPath);
  };

  let lastError = null;
  for (const port of ports) {
    const server = http.createServer(handler);
    server.keepAliveTimeout = 65000;
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          server.removeListener('error', reject);
          resolve();
        });
      });
      return { port, server, close: () => new Promise((r) => server.close(r)) };
    } catch (error) {
      lastError = error;
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw lastError || new Error('no free port');
}

module.exports = { startServer, UPSTREAM };
