'use strict';

/**
 * A tiny HTTPS-over-HTTP-CONNECT agent.
 *
 * The desktop shell talks to wetoken through Node sockets, which ignore the
 * system proxy that Chromium (and therefore the rest of the app) obeys. Rather
 * than pull in a dependency that has to be repackaged into resources/app, the
 * CONNECT tunnel is small enough to keep here — and it means the shipped app
 * has no runtime node_modules at all.
 */

const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

/**
 * @param {string} proxyUrl e.g. http://127.0.0.1:7890 or http://user:pass@host:port
 * @returns {https.Agent|undefined} undefined when the URL isn't usable
 */
function createProxyAgent(proxyUrl) {
  if (!proxyUrl) return undefined;

  let proxy;
  try {
    proxy = new URL(proxyUrl);
  } catch {
    return undefined;
  }
  if (!/^https?:$/.test(proxy.protocol)) return undefined;

  const secureProxy = proxy.protocol === 'https:';
  const proxyPort = Number(proxy.port) || (secureProxy ? 443 : 80);
  const authorization = proxy.username
    ? `Basic ${Buffer.from(
        `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`
      ).toString('base64')}`
    : '';

  class TunnelAgent extends https.Agent {
    createConnection(options, callback) {
      const connect = (secureProxy ? https : http).request({
        host: proxy.hostname,
        port: proxyPort,
        method: 'CONNECT',
        path: `${options.host}:${options.port}`,
        headers: {
          host: `${options.host}:${options.port}`,
          ...(authorization ? { 'proxy-authorization': authorization } : {}),
        },
        agent: false,
      });

      connect.once('connect', (response, socket) => {
        if (response.statusCode !== 200) {
          socket.destroy();
          callback(new Error(`proxy CONNECT 失败：${response.statusCode}`));
          return;
        }
        const secure = tls.connect({
          socket,
          servername: options.servername || options.host,
          ALPNProtocols: ['http/1.1'],
        });
        secure.once('secureConnect', () => callback(null, secure));
        secure.once('error', (error) => callback(error));
      });

      connect.once('error', (error) => callback(error));
      connect.end();
    }
  }

  return new TunnelAgent({ keepAlive: true, maxSockets: 16 });
}

module.exports = { createProxyAgent };
