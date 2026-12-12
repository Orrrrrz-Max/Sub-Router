import React, { createContext, useContext, useState, useEffect } from "react";
import { getSiteInfo } from "../api";
import { resolveThemeName } from "../config/themeOverride";

const SiteContext = createContext(null);
const SITE_CACHE_KEY = "dist-site-info";
const SITE_CACHE_TTL = 24 * 60 * 60 * 1000;
/* The full site payload expires, but the theme name must not: resolving it
   late means the first paint uses the starter layout, its chunk downloads,
   and then the real theme's chunk downloads and replaces it — two layout
   loads and a visible flash. One string, kept forever. */
const THEME_HINT_KEY = "dist-theme-name";

/* Returns { site, stale } or null.
 *
 * `stale` marks a payload older than SITE_CACHE_TTL. Callers treat it
 * differently: a stale payload is good enough to paint with (the flags it
 * carries change on the order of a deployment, not a page view) but the
 * refresh still runs. The distinction exists because of the network this site
 * is served on: requests to the LAX edge from CN failed outright in roughly
 * one sample in three, and when the payload was rejected the gated routes
 * (`FullModeRoute`, `SharedSubscriptionsRoute`) had no site to test against
 * and redirected a signed-in user to the home page — the user reads that as
 * being logged out. A day-old answer beats a wrong redirect.
 */
function readCachedSiteWithAge() {
  if (typeof window === "undefined") return null;
  try {
    const cached = JSON.parse(localStorage.getItem(SITE_CACHE_KEY) || "null");
    if (!cached?.site || typeof cached.cachedAt !== "number") return null;
    // Country is request-specific; do not trust a value cached by another network.
    const site = { ...cached.site };
    delete site.client_country;
    return { site, stale: Date.now() - cached.cachedAt > SITE_CACHE_TTL };
  } catch (e) {
    return null;
  }
}

function readCachedSite() {
  const cached = readCachedSiteWithAge();
  return cached && !cached.stale ? cached.site : null;
}

/* When the full payload is stale, the theme name alone is still true — themes
   change maybe once per deployment, while the payload carries flags that go
   stale with the site settings. Reusing the name keeps the first paint on the
   right layout without trusting a day-old payload. */
function readThemeHint() {
  if (typeof window === "undefined") return null;
  try {
    const name = localStorage.getItem(THEME_HINT_KEY);
    return name ? { theme_template: name } : null;
  } catch (e) {
    return null;
  }
}

function writeCachedSite(site) {
  if (typeof window === "undefined" || !site) return;
  try {
    // Country is request-specific; never reuse it for another network.
    const cacheableSite = { ...site };
    delete cacheableSite.client_country;
    localStorage.setItem(
      SITE_CACHE_KEY,
      JSON.stringify({ site: cacheableSite, cachedAt: Date.now() }),
    );
  } catch (e) {}
}

// Map theme template name → CSS class(es) to apply on <body>
const themeClassMap = {
  starter: "theme-light theme-starter",
  default: "theme-light theme-starter",
  dark: "theme-dark",
  minimal: "theme-minimal",
  clean: "theme-light",
  corporate: "theme-light",
  claude: "theme-light theme-claude",
  aurora: "theme-light theme-aurora",
  terminal: "theme-terminal",
  market: "theme-light theme-market",
  maoqiu: "theme-light theme-maoqiu",
  bai: "theme-light theme-bai",
};

function applyThemeClass(backendTheme) {
  const themeName = resolveThemeName(backendTheme);
  const cls = themeClassMap[themeName] || "";
  document.body.className = cls + (cls ? " " : "") + "antialiased";
  try {
    localStorage.setItem("dist-theme-class", cls);
    if (themeName) localStorage.setItem(THEME_HINT_KEY, themeName);
  } catch (e) {}
}

function getDevPreviewTheme() {
  if (!import.meta.env.DEV || typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("preview_theme") || "";
}

function upsertMeta(name, content) {
  if (!content) return;
  let meta = document.querySelector(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = name;
    document.head.appendChild(meta);
  }
  meta.content = content;
}

function upsertLink(rel, href, attrs = {}) {
  if (!href) return;
  const sizesSelector = attrs.sizes
    ? `[sizes="${attrs.sizes}"]`
    : ":not([sizes])";
  let link = document.querySelector(`link[rel="${rel}"]${sizesSelector}`);
  if (!link) {
    link = document.createElement("link");
    document.head.appendChild(link);
  }
  link.rel = rel;
  link.href = href;
  Object.entries(attrs).forEach(([key, value]) => {
    if (value) link.setAttribute(key, value);
  });
}

function applySiteDocumentMeta(site) {
  const siteName = site?.name;
  const iconUrl = site?.favicon || site?.logo;

  if (siteName) {
    document.title = siteName;
    upsertMeta("application-name", siteName);
    upsertMeta("apple-mobile-web-app-title", siteName);
  }

  if (iconUrl) {
    upsertLink("icon", iconUrl);
    upsertLink("shortcut icon", iconUrl);
    upsertLink("apple-touch-icon", iconUrl);
    upsertLink("apple-touch-icon", iconUrl, { sizes: "180x180" });
  }

  upsertLink("manifest", "/site.webmanifest");
}

export function SiteProvider({ children }) {
  /* Seed with the freshest thing we have, including an expired payload. The
     expiry only governs whether we re-fetch, not whether the flags are usable:
     a visitor returning after a day would otherwise get a null `site` while
     the request is in flight (or if it never lands), and `site?.show_*` checks
     read undefined → the route guards treat the visitor as unauthorised.

     `cachedPayload` is a real payload (possibly expired) and is enough to
     render. `themeHint` is only a theme name: it fixes the layout early but
     says nothing about the flags, so it must NOT clear `loading` — that is
     what the two variables keep separate here. */
  const [cachedPayload] = useState(() => {
    const cached = readCachedSiteWithAge();
    return cached ? cached.site : null;
  });
  const [initialSite] = useState(() => cachedPayload || readThemeHint());
  const [site, setSite] = useState(initialSite);
  const [loading, setLoading] = useState(() => !cachedPayload);
  const [siteResolved, setSiteResolved] = useState(false);

  useEffect(() => {
    const previewTheme = getDevPreviewTheme();
    if (previewTheme) {
      const previewSite = {
        name: "API Preview",
        theme_template: previewTheme,
        enable_topup: true,
        top_up_link: "https://example.com/redeem-codes",
        top_up_link_name: "Redeem Code Shop",
        allow_sub_dist: true,
        show_app_market: true,
        show_official_channels: true,
        has_official_channels: true,
        show_shared_subscriptions: true,
        can_view_providers: true,
        currency: {
          code: "CNY",
          symbol: "¥",
          exchange_rate: 7,
          usd_exchange_rate: 7,
        },
      };
      setSite(previewSite);
      applyThemeClass(previewTheme);
      applySiteDocumentMeta({
        ...previewSite,
        name: `${previewSite.name} · ${previewTheme}`,
      });
      setLoading(false);
      setSiteResolved(true);
      return;
    }

    if (initialSite) {
      applyThemeClass(initialSite.theme_template);
      applySiteDocumentMeta(initialSite);
    }

    // The site request is deliberately background work. A cached site (or the
    // starter theme fallback) lets the first route paint without waiting for it.
    const refreshSite = () => {
      getSiteInfo()
        .then((res) => {
          if (res.data.success) {
            setSite(res.data.data);
            writeCachedSite(res.data.data);
            applyThemeClass(res.data.data?.theme_template);
            applySiteDocumentMeta(res.data.data);
          }
        })
        .catch(() => {
          /* The request failed — timeout, reset, or the edge dropping the
             connection, all of which are common on this route. Keep whatever
             payload we already have on screen rather than flipping `site` to
             null, which would make every `site?.show_*` test read undefined
             and bounce gated routes home. If there was no cache at all, the
             starter theme is still a coherent site; the next load retries. */
        })
        .finally(() => {
          setLoading(false);
          setSiteResolved(true);
        });
    };

    let idleId;
    let timerId;
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(refreshSite, { timeout: 1200 });
    } else {
      timerId = window.setTimeout(refreshSite, 0);
    }

    return () => {
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  return (
    <SiteContext.Provider value={{ site, loading, siteResolved }}>
      {children}
    </SiteContext.Provider>
  );
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite must be used within SiteProvider");
  return ctx;
}

/**
 * useCurrency - 获取分站货币配置
 * 返回 { symbol, rate, code, fmt(usdValue) }
 * fmt() 将 USD 值转换为显示货币并格式化
 */
export function useCurrency() {
  const { site } = useSite();
  const currency = site?.currency;
  const symbol = currency?.symbol || "¥";
  const rate = currency?.exchange_rate || 7;
  const code = currency?.code || "CNY";
  const usdRate = currency?.usd_exchange_rate || 7;

  const fmt = (usdValue, decimals = 4) => {
    if (usdValue == null || isNaN(usdValue)) return "-";
    const converted = Number(usdValue) * rate;
    return symbol + converted.toFixed(decimals);
  };

  const fmtCNY = (cnyValue, decimals = 2) => {
    if (cnyValue == null || isNaN(cnyValue)) return "-";
    const v = Number(cnyValue);
    const converted = code === "CNY" ? v : v / usdRate;
    return symbol + converted.toFixed(decimals);
  };

  return { symbol, rate, code, fmt, fmtCNY, usdRate };
}
