import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  History,
  Home,
  ImageOff,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Package,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Square,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  deleteImages,
  getImage,
  pruneImages,
  putImage,
  srcToBlob,
} from '../lib/imageStore';
import { Q, getSiteModels, getTokens } from '../api';
import {
  generateImage,
  getApiKey,
  normalizeKey,
  readImageResult,
  saveApiKey,
} from '../api/generation';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/SiteContext';
import ModelIcon from '../components/chat/modelIcons';
import { AttachChips, useAttachments } from '../components/chat/Attach';
import ConsolePanel from '../components/chat/console/ConsolePanel';
import InvitePanel from '../components/chat/console/InvitePanel';
import UsagePanel from '../components/chat/console/UsagePanel';
import { groupByVendor, vendorOf } from '../lib/modelVendors';
import {
  dropAttachmentText,
  persistAttachment,
  toRequestMessage,
} from '../lib/attachments';
import '../styles/chat.css';

/* The console rail carries six surfaces. Three of them are whole site pages
   reused as-is, so they load on demand: importing Tokens / Topup / Pricing up
   front would put ~4k lines of billing UI on the console's cold start. */
const KeysView = React.lazy(() => import('./Tokens'));
const TopupView = React.lazy(() => import('./Topup'));
const PricingView = React.lazy(() => import('./Pricing'));
const PackagesView = React.lazy(() => import('../components/PackageCarousel'));

const RAIL_VIEWS = ['usage', 'keys', 'topup', 'packages', 'invite', 'models'];

/* Warm the console's lazy chunks while the thread is still idle. Clicking a
   rail item used to start a network fetch at that moment, so the first click
   on each surface always landed on a spinner; prefetching turns it into a
   cache hit. Failures are ignored — the lazy import will retry on demand. */
const warmConsoleChunks = () => {
  [
    () => import('./Tokens'),
    () => import('./Topup'),
    () => import('./Pricing'),
    () => import('../components/PackageCarousel'),
  ].forEach((load) => {
    try {
      load().catch(() => {});
    } catch (e) {
      /* nothing to do — the click will reload it */
    }
  });
};

/* ── Image mode ────────────────────────────────────────────────────────────
   The composer can drive either a chat model or an image model. Option
   values are translated into a plain `size` string at submit time, because
   that is the only sizing knob the OpenAI-compatible image endpoint agrees
   on across providers — ratio/resolution are our own vocabulary. */
/* Image mode is a per-conversation choice, not a sticky preference: the
   console always opens in chat mode and the composer's + menu turns image
   generation on for the current thread only. Only the sizing options are
   remembered between visits. */
const IMAGE_OPTS_KEY = 'wetoken_chat_image_opts_v1';

const RATIOS = [
  { id: 'smart', key: 'chat.ratioAuto', w: 0, h: 0 },
  { id: '16:9', label: '16:9', w: 16, h: 9 },
  { id: '4:3', label: '4:3', w: 4, h: 3 },
  { id: '1:1', label: '1:1', w: 1, h: 1 },
  { id: '3:4', label: '3:4', w: 3, h: 4 },
  { id: '9:16', label: '9:16', w: 9, h: 16 },
];

const RES_STEPS = [
  { id: '1k', label: '1K', base: 1024 },
  { id: '2k', key: 'chat.res2k', base: 2048 },
  { id: '4k', key: 'chat.res4k', base: 4096 },
];

const DEFAULT_IMAGE_OPTS = { ratio: 'smart', res: '2k', count: 1 };

/* Providers want dimensions that divide by 8 (and many prefer 64). */
const snap = (n) => Math.max(64, Math.round(n / 8) * 8);

export function buildImageSize(opts) {
  if (opts.ratio === 'custom') {
    const w = Number(opts.width);
    const h = Number(opts.height);
    return w > 0 && h > 0 ? `${snap(w)}x${snap(h)}` : '';
  }
  const ratio = RATIOS.find((r) => r.id === opts.ratio);
  if (!ratio || ratio.id === 'smart') return '';
  const base = (RES_STEPS.find((s) => s.id === opts.res) || RES_STEPS[1]).base;
  return ratio.w >= ratio.h
    ? `${base}x${snap((base * ratio.h) / ratio.w)}`
    : `${snap((base * ratio.w) / ratio.h)}x${base}`;
}

const readImageOpts = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(IMAGE_OPTS_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return DEFAULT_IMAGE_OPTS;
    return {
      ratio: RATIOS.some((r) => r.id === parsed.ratio) ? parsed.ratio : 'smart',
      res: RES_STEPS.some((s) => s.id === parsed.res) ? parsed.res : '2k',
      count: Math.min(10, Math.max(1, Number(parsed.count) || 1)),
    };
  } catch (e) {
    return DEFAULT_IMAGE_OPTS;
  }
};

/* ── Local persistence ─────────────────────────────────────────────────────
   Conversations never leave the browser: the console only keeps an id, a
   title and the message pairs, so a refreshed tab can restore the thread
   without a new backend endpoint.

   Threads are kept for RETENTION_DAYS and then dropped from both stores —
   a shared machine should not accumulate someone else's prompts forever. */
const SESSIONS_KEY = 'wetoken_chat_sessions_v1';
const ACTIVE_KEY = 'wetoken_chat_active_v1';
const MODEL_KEY = 'wetoken_chat_model_v1';
const MAX_SESSIONS = 60;
const RETENTION_DAYS = 7;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

/* Which model a fresh session lands on.
   The relay's own order is whatever its aggregate happened to return, so
   `pool[0]` used to be an arbitrary older generation while the picker showed
   the newest one first — the composer said one thing and the list another.
   Read the first entry of the same vendor-grouped, tier-sorted list the
   picker renders, so the default is literally the first row a user sees
   (currently `gpt-6.2-sol`). Falls back to the raw first entry if grouping
   somehow yields nothing. */
const firstModelInPickerOrder = (pool) => {
  if (!pool?.length) return '';
  const groups = groupByVendor(pool, '');
  const head = groups[0]?.models?.[0]?.model_name;
  return head || pool[0]?.model_name || '';
};

/* A picture in a message is `{ id, url }` while the tab is open: `id` points
   at the blob in IndexedDB, `url` is the live object URL used by <img>.
   Older threads (and relays that hand back an http link instead of base64)
   can still hold a bare string — every reader goes through imageSrc(). */
const imageSrc = (img) =>
  typeof img === 'string' ? img : img?.url || '';

/* Only the durable half is written to localStorage. */
const persistImage = (img) => {
  if (!img) return null;
  if (typeof img === 'string') return img;
  if (img.id) return { id: img.id };
  if (img.url && !img.url.startsWith('blob:')) return { url: img.url };
  return null;
};

const readSessions = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - RETENTION_MS;
    return parsed
      .filter((s) => s && s.id)
      .filter((s) => (s.updatedAt || 0) >= cutoff)
      .map((s) => ({ ...s, messages: Array.isArray(s.messages) ? s.messages : [] }));
  } catch (e) {
    return [];
  }
};

/* Base64 images can be megabytes each. They now go to IndexedDB, so this
   budget only guards against legacy threads that still carry inline data. */
const SAVE_BUDGET = 3_800_000;

/* Attachments ride along with the message so follow-up turns still see the
   file. The base64 of an image (and, when the budget is tight, the extracted
   text) is dropped before it reaches localStorage — 3.8MB fills up fast. */
const stripAttachments = (list, { keepText }) =>
  list.map((s) => ({
    ...s,
    messages: s.messages.map((m) => {
      if (!m.attachments || !m.attachments.length) return m;
      const next = m.attachments.map(keepText ? persistAttachment : dropAttachmentText);
      return { ...m, attachments: next };
    }),
  }));

const dropInlineImages = (list) =>
  stripAttachments(
    list.map((s) => ({
      ...s,
      messages: s.messages.map((m) => {
        if (!m.images || !m.images.length) return m;
        const keep = m.images.map(persistImage).filter(Boolean);
        if (keep.length === m.images.length) return m;
        return { ...m, images: keep, trimmed: true };
      }),
    })),
    { keepText: false },
  );

const writeSessions = (list) => {
  const cutoff = Date.now() - RETENTION_MS;
  const trimmed = list
    .filter((s) => (s.updatedAt || 0) >= cutoff)
    .slice(0, MAX_SESSIONS)
    .map((s) => ({
      ...s,
      messages: s.messages.map((m) =>
        m.images && m.images.length
          ? { ...m, images: m.images.map(persistImage).filter(Boolean) }
          : m,
      ),
    }));
  try {
    const payload = JSON.stringify(stripAttachments(trimmed, { keepText: true }));
    if (payload.length <= SAVE_BUDGET) {
      localStorage.setItem(SESSIONS_KEY, payload);
      return;
    }
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(dropInlineImages(trimmed)));
  } catch (e) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(dropInlineImages(trimmed)));
    } catch (e2) {
      /* private mode: keep working without persistence */
    }
  }
};

const readActive = () => {
  try {
    return localStorage.getItem(ACTIVE_KEY) || '';
  } catch (e) {
    return '';
  }
};

const readModel = () => {
  try {
    return localStorage.getItem(MODEL_KEY) || '';
  } catch (e) {
    return '';
  }
};

const uid = (prefix) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The relay returns the bare token; the Authorization header wants sk-. */
const withPrefix = (raw) => {
  const value = normalizeKey(raw);
  return /^sk-/i.test(value) ? value : `sk-${value}`;
};

/* Show enough to recognise a key, never enough to reuse it. */
const maskKey = (raw) => {
  const value = normalizeKey(raw);
  if (!value) return '';
  const head = value.slice(0, value.startsWith('sk-') ? 6 : 3);
  return `${head}…${value.slice(-4)}`;
};

/* ── Streaming request ─────────────────────────────────────────────────────
   The /v1 proxy is a pass-through (Response body is not buffered), so SSE
   arrives incrementally. Lines are parsed one at a time because upstreams
   differ on \n vs \r\n framing. */
async function streamChat({ key, model, messages, signal, onDelta }) {
  const res = await fetch('/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    const raw = await res.text();
    let message = `HTTP ${res.status}`;
    try {
      const json = JSON.parse(raw);
      message = json?.error?.message || json?.message || message;
    } catch (e) {
      if (raw) message = raw.slice(0, 240);
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  const type = res.headers.get('content-type') || '';
  if (!type.includes('event-stream')) {
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content) onDelta(content);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let cut = buffer.indexOf('\n');
    while (cut >= 0) {
      const line = buffer.slice(0, cut).replace(/\r$/, '');
      buffer = buffer.slice(cut + 1);
      if (line.startsWith('data:')) {
        const payload = line.slice(5).trim();
        if (payload && payload !== '[DONE]') {
          try {
            const json = JSON.parse(payload);
            const delta = json?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta) onDelta(delta);
          } catch (e) {
            /* keep-alive or partial frame */
          }
        }
      }
      cut = buffer.indexOf('\n');
    }
  }
}

export default function Chat() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { symbol, rate } = useCurrency();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [models, setModels] = useState([]);
  const [model, setModel] = useState(readModel);
  const [modelOpen, setModelOpen] = useState(false);
  const [modelQuery, setModelQuery] = useState('');
  const [modelPane, setModelPane] = useState('');

  const [sessions, setSessions] = useState(readSessions);
  const [activeId, setActiveId] = useState(readActive);

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [needKey, setNeedKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  /* Switching keys used to be impossible once a key existed: the paste card
     only rendered for `needKey`, i.e. when the account had none. `keyEdit`
     opens the same card on demand and remembers which key is in force. */
  const [keyEdit, setKeyEdit] = useState(false);
  const [keyNow, setKeyNow] = useState('');
  const [notice, setNotice] = useState(null);
  const [railOpen, setRailOpen] = useState(false);

  /* One route, several surfaces: `?view=` swaps the main column without
     touching the path, so BrandLayout keeps stripping the site chrome and the
     transcript survives every switch. Unknown values fall back to the chat. */
  const requestedView = searchParams.get('view') || '';
  const view = RAIL_VIEWS.includes(requestedView) ? requestedView : 'chat';
  const openView = useCallback(
    (next) => {
      setRailOpen(false);
      const params = new URLSearchParams(searchParams);
      if (!next || next === 'chat') params.delete('view');
      else params.set('view', next);
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const [imageMode, setImageMode] = useState(false);
  const [imageOpts, setImageOpts] = useState(readImageOpts);
  const [plusOpen, setPlusOpen] = useState(false);
  const [paramOpen, setParamOpen] = useState(false);
  const [plusPos, setPlusPos] = useState(null);
  const [paramPos, setParamPos] = useState(null);
  const [modelPos, setModelPos] = useState(null);
  const [viewer, setViewer] = useState(null);
  const [dragging, setDragging] = useState(false);

  /* Files are parsed in the browser: text-ish → inlined into the prompt,
     images → `image_url` parts. See lib/attachments.js. */
  const {
    items: attachments,
    reading: attachReading,
    addFiles,
    removeOne: removeAttachment,
    clearAll: clearAttachments,
    openPicker: openAttachPicker,
    inputRef: attachInputRef,
  } = useAttachments(t, (text) => setNotice({ kind: 'error', text }));
  const readyAttachments = useMemo(
    () => attachments.filter((a) => a.status === 'ready'),
    [attachments],
  );

  const shellRef = useRef(null);
  const listRef = useRef(null);
  const areaRef = useRef(null);
  const abortRef = useRef(null);
  const stickRef = useRef(true);
  const modelBoxRef = useRef(null);
  const plusBoxRef = useRef(null);
  const paramBoxRef = useRef(null);
  const boxRef = useRef(null);
  const consumedRef = useRef(false);
  const hydratedRef = useRef(false);
  const objectUrlsRef = useRef([]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || null,
    [sessions, activeId],
  );
  const messages = activeSession?.messages || [];
  const hasThread = messages.length > 0;

  const activeModel = useMemo(
    () => models.find((m) => m.model_name === model) || null,
    [models, model],
  );

  const balance = ((user?.quota ?? 0) / Q) * rate;

  const hasImageModels = useMemo(
    () => models.some((m) => m.category === 'image'),
    [models],
  );

  /* ── Boot: models, key probe, viewport fit ─────────────────────────── */
  /* Console chunks are fetched while the thread is idle, so the first click on
     a rail item does not begin a download. */
  useEffect(() => {
    let idleId;
    let timerId;
    if ('requestIdleCallback' in window) {
      idleId = window.requestIdleCallback(warmConsoleChunks, { timeout: 2500 });
    } else {
      timerId = window.setTimeout(warmConsoleChunks, 1200);
    }
    return () => {
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    getSiteModels()
      .then((res) => {
        if (!alive) return;
        const list = (res?.data?.data || []).filter(
          (m) => ['chat', 'image'].includes(m.category) && m.enabled !== false,
        );
        setModels(list);
        const pool = list.filter((m) => m.category === 'chat');
        setModel((prev) => {
          if (prev && pool.some((m) => m.model_name === prev)) return prev;
          return firstModelInPickerOrder(pool);
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  /* Switching modes changes which models are legal — carry the selection
     across instead of leaving a chat model picked for an image request. */
  useEffect(() => {
    const pool = models.filter(
      (m) => m.category === (imageMode ? 'image' : 'chat'),
    );
    if (!pool.length) return;
    setModel((prev) =>
      pool.some((m) => m.model_name === prev)
        ? prev
        : firstModelInPickerOrder(pool),
    );
  }, [imageMode, models]);

  useEffect(() => {
    try {
      localStorage.setItem(IMAGE_OPTS_KEY, JSON.stringify(imageOpts));
    } catch (e) {}
  }, [imageOpts]);

  useEffect(() => {
    if (!model) return;
    try {
      localStorage.setItem(MODEL_KEY, model);
    } catch (e) {}
  }, [model]);

  /* While a reply is being painted the session list changes every few dozen
     milliseconds. Serialising the whole list that often would block the main
     thread, so coalesce writes and flush once the typing settles. */
  useEffect(() => {
    const id = setTimeout(() => writeSessions(sessions), 400);
    return () => clearTimeout(id);
  }, [sessions]);

  /* Pictures are stored as blobs; the saved thread only knows their ids.
     Rehydrate on boot so a refresh shows yesterday's render instead of an
     empty frame. Threads written before the blob store still carry inline
     data: URLs — those are moved into IndexedDB here, otherwise the next
     save would drop them once the thread crossed the localStorage budget. */
  useEffect(() => {
    if (hydratedRef.current) return undefined;
    hydratedRef.current = true;
    let alive = true;

    const ids = new Set();
    let hasLegacy = false;
    sessions.forEach((s) => {
      s.messages.forEach((m) => {
        (m.images || []).forEach((img) => {
          if (typeof img === 'string') {
            if (img.startsWith('data:')) hasLegacy = true;
          } else if (img?.id && !img.url) {
            ids.add(img.id);
          }
        });
      });
    });

    if (ids.size || hasLegacy) {
      (async () => {
        const byId = new Map();
        for (const id of Array.from(ids)) {
          try {
            const record = await getImage(id);
            if (record?.blob) byId.set(id, URL.createObjectURL(record.blob));
          } catch (e) {
            /* one missing blob should not stop the rest */
          }
        }

        const migrated = new Map();
        if (hasLegacy) {
          for (const s of sessions) {
            for (const m of s.messages) {
              const list = m.images || [];
              for (let i = 0; i < list.length; i += 1) {
                const img = list[i];
                if (typeof img !== 'string' || !img.startsWith('data:')) continue;
                try {
                  const blob = srcToBlob(img);
                  const id = await putImage(blob, { prompt: m.prompt || '' });
                  const url = URL.createObjectURL(blob);
                  migrated.set(`${s.id}|${m.id}|${i}`, { id, url });
                } catch (e) {
                  /* no IndexedDB: leave the inline copy alone */
                }
              }
            }
          }
        }

        const extra = Array.from(migrated.values()).map((item) => item.url);
        if (!alive || (!byId.size && !extra.length)) return;
        objectUrlsRef.current.push(...byId.values(), ...extra);

        setSessions((prev) =>
          prev.map((s) => ({
            ...s,
            messages: s.messages.map((m) => {
              if (!m.images || !m.images.length) return m;
              let touched = false;
              const images = m.images.map((img, i) => {
                if (img && img.id && !img.url && byId.has(img.id)) {
                  touched = true;
                  return { ...img, url: byId.get(img.id) };
                }
                const moved = migrated.get(`${s.id}|${m.id}|${i}`);
                if (moved) {
                  touched = true;
                  return moved;
                }
                return img;
              });
              return touched ? { ...m, images, trimmed: false } : m;
            }),
          })),
        );
      })();
    }

    /* Anything past the retention window goes, bytes included. */
    pruneImages(Date.now() - RETENTION_MS).catch(() => {});

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];
    },
    [],
  );

  useEffect(() => {
    try {
      if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch (e) {}
  }, [activeId]);

  /* Fill the space between the sticky chrome and the viewport bottom.
     getBoundingClientRect + scrollY gives the document-absolute top, which
     stays correct even when the page is scrolled (offsetTop is relative to
     the nearest positioned ancestor, which is the main wrapper here).

     On a phone the software keyboard does not resize the layout viewport, so
     innerHeight is still the full screen and the composer would sit behind
     the keys. visualViewport is the only thing that shrinks; it is used when
     it has dropped by more than a keyboard's worth, so the URL bar sliding
     away (a few dozen px) does not make the console jump. */
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return undefined;
    const vv = window.visualViewport;
    const fit = () => {
      const top = el.getBoundingClientRect().top;
      const shrunk = vv ? vv.height < window.innerHeight * 0.82 : false;
      const viewH = shrunk ? vv.height : window.innerHeight;
      const viewTop = shrunk ? vv.offsetTop : 0;
      const height = Math.max(320, Math.round(viewH - (top - viewTop)));
      el.style.setProperty('--chat-h', `${height}px`);
    };
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
    };
  }, []);

  /* Model dropdown closes on outside click / Escape. */
  useEffect(() => {
    if (!modelOpen) return undefined;
    const onDown = (e) => {
      if (modelBoxRef.current && !modelBoxRef.current.contains(e.target)) {
        setModelOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setModelOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [modelOpen]);

  const pinBottom = useCallback(() => {
    if (!stickRef.current) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  /* ── Key resolution: saved key → any enabled token on the account ──── */
  const ensureKey = useCallback(async () => {
    const direct = getApiKey();
    if (direct) return direct;
    try {
      const res = await getTokens();
      const list = res?.data?.data || [];
      const usable = list.find((tk) => tk.status === 1 && tk.key);
      if (usable) {
        saveApiKey(withPrefix(usable.key));
        return getApiKey();
      }
    } catch (e) {
      /* fall through to the paste prompt */
    }
    return '';
  }, []);

  const patchMessage = useCallback((sessionId, messageId, patch) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          updatedAt: Date.now(),
          messages: s.messages.map((m) =>
            m.id === messageId ? { ...m, ...patch } : m,
          ),
        };
      }),
    );
  }, []);

  const describeError = useCallback(
    (err) => {
      const status = err?.status;
      const raw = (err?.message || '').trim();
      if (status === 401 || status === 403) return `${t('chat.invalidKey')}（${status}）`;
      if (status === 402) return `${t('chat.noQuota')}（402）`;
      if (status === 429) return `${t('chat.rateLimited')}（429）`;
      return raw ? `${t('chat.upstream')}：${raw.slice(0, 220)}` : t('chat.upstream');
    },
    [t],
  );

  /* Image mode: one request per picture, appended as each one lands. Serial
     calls are slower than asking for n>1 at once, but many relays silently
     ignore `n` or reject anything above 1, so this works everywhere. */
  const runImageGeneration = useCallback(
    async ({ sessionId, messageId, prompt, model: imageModel, opts, signal }) => {
      const size = buildImageSize(opts);
      const count = Math.min(10, Math.max(1, Number(opts.count) || 1));
      const srcs = [];
      const patch = (extra) => patchMessage(sessionId, messageId, extra);

      /* base64 → IndexedDB blob, so the thread stays small enough to save and
         the picture survives a refresh. Relays that answer with an http link
         are kept as-is. */
      const keep = async (src) => {
        if (!/^data:/i.test(src)) return { url: src };
        try {
          const blob = srcToBlob(src);
          const id = await putImage(blob, { prompt, size });
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current.push(url);
          return { id, url };
        } catch (e) {
          /* No IndexedDB (private mode): keep it inline for this tab. */
          return { url: src };
        }
      };

      try {
        for (let i = 0; i < count; i += 1) {
          if (signal.aborted) break;
          const json = await generateImage({
            model: imageModel,
            prompt,
            size,
            n: 1,
            signal,
          });
          const image = readImageResult(json);
          if (!image) throw new Error(t('chat.imageEmpty'));
          srcs.push(await keep(image.src));
          patch({
            images: [...srcs],
            loading: i + 1 < count,
            revised: image.revised || '',
          });
          pinBottom();
        }
        patch({ images: [...srcs], loading: false, done: true, trimmed: false });
      } catch (err) {
        if (signal.aborted) {
          patch({ images: [...srcs], loading: false, done: true, aborted: true });
        } else {
          const message = describeError(err);
          if (err?.status === 401 || err?.status === 403) setNeedKey(false);
          setNotice({ kind: 'error', text: message });
          patch({ images: [...srcs], loading: false, done: true, error: message });
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
        pinBottom();
      }
    },
    [describeError, patchMessage, pinBottom, t],
  );

  const send = useCallback(
    async (raw) => {
      const text = String(raw ?? input).trim();
      const files = attachments.filter((a) => a.status === 'ready');
      const stillReading = attachments.some((a) => a.status === 'reading');
      if ((!text && !files.length) || busy) return;
      if (stillReading) {
        setNotice({ kind: 'error', text: t('chat.attachReading') });
        return;
      }

      const key = await ensureKey();
      if (!key) {
        setNeedKey(true);
        setNotice(null);
        return;
      }

      setNeedKey(false);
      setNotice(null);
      setInput('');
      clearAttachments();
      setRailOpen(false);
      stickRef.current = true;

      const now = Date.now();
      let session = sessions.find((s) => s.id === activeId) || null;
      let sessionId = session?.id;
      /* A file with no question is still a question — some models refuse an
         empty user turn, so give it one. */
      const body = text || (files.length ? t('chat.attachPrompt') : '');
      const userMsg = {
        id: uid('m'),
        role: 'user',
        content: body,
        ...(files.length ? { attachments: files } : {}),
      };
      const pendingId = uid('m');
      const pendingMsg = imageMode
        ? {
            id: pendingId,
            role: 'assistant',
            kind: 'image',
            content: '',
            prompt: text,
            images: [],
            loading: true,
          }
        : { id: pendingId, role: 'assistant', content: '' };
      const history = [...(session?.messages || []), userMsg].map((m) =>
        m.role === 'user'
          ? toRequestMessage(m)
          : { role: m.role, content: m.content },
      );

      if (!session) {
        sessionId = uid('c');
        const created = {
          id: sessionId,
          title: text.slice(0, 40),
          model,
          updatedAt: now,
          messages: [userMsg, pendingMsg],
        };
        setSessions((prev) => [created, ...prev].slice(0, MAX_SESSIONS));
        setActiveId(sessionId);
      } else {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: now,
                  messages: [...s.messages, userMsg, pendingMsg],
                }
              : s,
          ),
        );
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);

      if (imageMode) {
        await runImageGeneration({
          sessionId,
          messageId: pendingId,
          prompt: text,
          model,
          opts: imageOpts,
          signal: controller.signal,
        });
        return;
      }

      let acc = '';
      let shown = 0;
      let ended = false;
      let tail = '';
      let failMsg = null;
      let timer = null;

      /* Paint in small steps instead of dumping whatever arrived. A real SSE
         stream trickles in and this just follows it; if the link is buffered
         somewhere (proxy or a non-streaming upstream) the whole answer lands
         at once, and stepping it out keeps the answer readable rather than
         appearing as a wall of text. */
      const paint = () => {
        timer = null;
        if (shown < acc.length) {
          const rest = acc.length - shown;
          shown = Math.min(acc.length, shown + Math.min(60, Math.max(3, Math.ceil(rest / 20))));
          patchMessage(sessionId, pendingId, {
            content: acc.slice(0, shown) + (shown >= acc.length ? tail : ''),
          });
          pinBottom();
        }
        if (shown >= acc.length && ended) {
          patchMessage(sessionId, pendingId, {
            content: acc + tail,
            done: true,
            ...(failMsg ? { error: failMsg } : {}),
          });
          return;
        }
        if (!timer) timer = setTimeout(paint, 36);
      };
      const schedule = () => {
        if (!timer) timer = setTimeout(paint, 36);
      };

      try {
        await streamChat({
          key,
          model,
          messages: history,
          signal: controller.signal,
          onDelta: (delta) => {
            acc += delta;
            schedule();
          },
        });
        ended = true;
      } catch (err) {
        ended = true;
        if (err?.name === 'AbortError') {
          tail = acc ? `\n\n${t('chat.stopHint')}` : t('chat.stopHint');
        } else {
          const message = describeError(err);
          if (err?.status === 401 || err?.status === 403) setNeedKey(false);
          setNotice({ kind: 'error', text: message });
          failMsg = message;
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
        schedule();
      }
    },
    [
      activeId,
      attachments,
      busy,
      clearAttachments,
      describeError,
      ensureKey,
      imageMode,
      imageOpts,
      input,
      model,
      patchMessage,
      pinBottom,
      runImageGeneration,
      sessions,
      t,
    ],
  );

  const stop = () => {
    abortRef.current?.abort();
  };

  /* The hero composer hands its text over via ?q=. Drop it into the box and
     focus it — the visitor came to the console to finish the thought, not to
     fire it off blind. */
  useEffect(() => {
    const q = searchParams.get('q');
    if (!q || consumedRef.current) return;
    consumedRef.current = true;
    navigate('/dashboard', { replace: true });
    setInput(q);
    /* setTimeout, not rAF: the tab can be throttled and the caret would
       never land in the box. */
    setTimeout(() => {
      const el = areaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 0);
  }, [searchParams, navigate]);

  const newChat = () => {
    setActiveId('');
    setInput('');
    setNotice(null);
    setRailOpen(false);
    setImageMode(false);
    /* Pending files belong to the draft you were writing, not to the next
       conversation — carrying them over silently would attach the wrong PDF. */
    clearAttachments();
    /* "New chat" also has to leave a console panel: pressing it while looking
       at usage should land back on the composer, not on an empty usage view. */
    if (view !== 'chat') openView('chat');
    areaRef.current?.focus();
  };

  const pickSession = (id) => {
    setActiveId(id);
    setRailOpen(false);
    setNotice(null);
    clearAttachments();
    requestAnimationFrame(() => {
      stickRef.current = true;
      pinBottom();
    });
  };

  const removeSession = (id) => {
    const target = sessions.find((s) => s.id === id);
    if (target) {
      const ids = [];
      target.messages.forEach((m) =>
        (m.images || []).forEach((img) => {
          if (img && typeof img === 'object') {
            if (img.id) ids.push(img.id);
            if (img.url && img.url.startsWith('blob:')) URL.revokeObjectURL(img.url);
          }
        }),
      );
      if (ids.length) deleteImages(ids).catch(() => {});
      if (viewer?.sessionId === id) setViewer(null);
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (id === activeId) setActiveId('');
  };

  const openKeyEdit = () => {
    setKeyNow(getApiKey());
    setKeyDraft('');
    setKeyEdit(true);
    setNeedKey(false);
    setNotice(null);
  };

  const cancelKeyEdit = () => {
    setKeyEdit(false);
    setKeyDraft('');
    areaRef.current?.focus();
  };

  const applyDraftKey = () => {
    const value = normalizeKey(keyDraft);
    if (!value) return;
    const wasEdit = keyEdit;
    saveApiKey(withPrefix(value));
    setKeyDraft('');
    setNeedKey(false);
    setKeyEdit(false);
    setKeyNow('');
    setNotice(null);
    if (wasEdit) {
      areaRef.current?.focus();
      return;
    }
    /* The prompt that triggered the key prompt is still in the box — send it
       now instead of making the user press Enter twice. */
    if (input.trim()) {
      send(input);
    } else {
      areaRef.current?.focus();
    }
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  /* Auto-grow the composer, capped like the hero box. */
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  const visibleModels = useMemo(() => {
    const pool = models.filter(
      (m) => m.category === (imageMode ? 'image' : 'chat'),
    );
    const q = modelQuery.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((m) => String(m.model_name).toLowerCase().includes(q));
  }, [models, modelQuery, imageMode]);

  const modelGroups = useMemo(
    () => groupByVendor(visibleModels, t('chat.otherModels')),
    [visibleModels, t],
  );

  /* Two-pane picker: the left column lists brands, the right one the models of
     the selected brand. The pane follows the current model unless the operator
     clicks another brand; a brand filtered out by the search box falls back to
     the first remaining group. */
  const activeGroup =
    modelGroups.find((g) => g.id === modelPane) || modelGroups[0] || null;

  const groupedSessions = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const today = [];
    const earlier = [];
    sessions.forEach((s) => {
      (s.updatedAt >= startOfToday.getTime() ? today : earlier).push(s);
    });
    return { today, earlier };
  }, [sessions]);

  const suggestions = [
    t('chat.suggest1'),
    t('chat.suggest2'),
    t('chat.suggest3'),
  ];

  const modelLabel = activeModel?.model_name || model || t('chat.model');

  const imageSummary = useMemo(() => {
    const ratio = RATIOS.find((r) => r.id === imageOpts.ratio);
    const ratioLabel =
      !ratio || ratio.id === 'smart' || ratio.id === 'custom'
        ? t('chat.ratioAuto')
        : ratio.label;
    const res = RES_STEPS.find((s) => s.id === imageOpts.res);
    const resLabel = res ? (res.key ? t(res.key) : res.label) : '2K';
    return `${ratioLabel} · ${resLabel} · ${imageOpts.count}${t('chat.imageUnit')}`;
  }, [imageOpts, t]);

  const activeSize = buildImageSize(imageOpts);

  const setOpt = (patch) => setImageOpts((prev) => ({ ...prev, ...patch }));

  /* Both popovers are fixed-positioned from the trigger's rectangle. The
     cold-start composer lives inside the scrolling column, whose overflow
     would otherwise clip anything that opens upward out of its box.
     The vertical anchor is the whole composer, not the little button inside
     its footer — measuring the button would let the panel overlap the text
     field above it. The model pill sits at the right edge, so its panel
     opens leftward from that edge instead of overflowing the viewport. */
  const placeAbove = (elRef, width, gap = 10, align = 'left') => {
    const anchor = elRef.current;
    if (!anchor) return null;
    const r = anchor.getBoundingClientRect();
    const box = boxRef.current?.getBoundingClientRect();
    const w = Math.min(width, window.innerWidth - 24);
    const raw = align === 'right' ? r.right - w : r.left;
    const left = Math.max(12, Math.min(raw, window.innerWidth - w - 12));
    const top = box ? box.top : r.top;
    return { left, bottom: window.innerHeight - top + gap, width: w };
  };

  const toggleModel = () => {
    if (modelOpen) {
      setModelOpen(false);
      return;
    }
    const pool = models.filter(
      (m) => m.category === (imageMode ? 'image' : 'chat'),
    );
    const multiBrand = new Set(pool.map((m) => vendorOf(m.model_name))).size > 1;
    setModelPos(placeAbove(modelBoxRef, multiBrand ? 452 : 322, 10, 'right'));
    setModelPane(vendorOf(model || activeModel?.model_name));
    setModelQuery('');
    setPlusOpen(false);
    setParamOpen(false);
    setModelOpen(true);
  };

  const togglePlus = () => {
    if (plusOpen) {
      setPlusOpen(false);
      return;
    }
    setPlusPos(placeAbove(plusBoxRef, 316));
    setParamOpen(false);
    setModelOpen(false);
    setPlusOpen(true);
  };

  const toggleParams = () => {
    if (paramOpen) {
      setParamOpen(false);
      return;
    }
    setParamPos(placeAbove(paramBoxRef, 384));
    setPlusOpen(false);
    setModelOpen(false);
    setParamOpen(true);
  };

  /* Custom dimensions take the ratio out of the driver's seat; picking a
     preset ratio hands it back. */
  const onDimension = (side, raw) => {
    const value = Math.min(8192, Math.max(0, Math.round(Number(raw) || 0)));
    const current = activeSize ? activeSize.split('x').map(Number) : [1024, 1024];
    const next =
      side === 'w'
        ? { width: value, height: imageOpts.height || current[1] }
        : { width: imageOpts.width || current[0], height: value };
    setImageOpts((prev) => ({ ...prev, ...next, ratio: 'custom' }));
  };

  /* Popovers close on outside click / Escape, and on resize because their
     coordinates were measured once against the viewport. */
  useEffect(() => {
    if (!plusOpen && !paramOpen && !modelOpen) return undefined;
    const closeAll = () => {
      setPlusOpen(false);
      setParamOpen(false);
      setModelOpen(false);
    };
    const onDown = (e) => {
      if (plusOpen && plusBoxRef.current && !plusBoxRef.current.contains(e.target)) {
        setPlusOpen(false);
      }
      if (paramOpen && paramBoxRef.current && !paramBoxRef.current.contains(e.target)) {
        setParamOpen(false);
      }
      if (modelOpen && modelBoxRef.current && !modelBoxRef.current.contains(e.target)) {
        setModelOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeAll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', closeAll);
    };
  }, [plusOpen, paramOpen, modelOpen]);

  /* One composer, two homes: centred with the empty state (b.ai's cold start)
     and docked to the bottom once a thread exists. */
  const composer = (
    <div className={`chat-compose ${hasThread ? 'is-docked' : 'is-inline'}`}>
      {(needKey || keyEdit) && (
        <div className="chat-keycard">
          <div className="chat-keycard__head">
            {keyEdit ? (
              <KeyRound className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            <strong>
              {keyEdit ? t('chat.keySwitchTitle') : t('chat.noKeyTitle')}
            </strong>
          </div>
          <p className="chat-keycard__note">
            {keyEdit
              ? t('chat.keySwitchNote', {
                  key: keyNow ? maskKey(keyNow) : t('chat.keyNone'),
                })
              : t('chat.noKeyNote')}
          </p>
          <div className="chat-keycard__row">
            <input
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyDraftKey();
                if (e.key === 'Escape') cancelKeyEdit();
              }}
              placeholder={t('chat.noKeyPaste')}
              spellCheck={false}
              autoFocus={keyEdit}
            />
            <button type="button" onClick={applyDraftKey} disabled={!keyDraft.trim()}>
              {t('chat.noKeySave')}
            </button>
            {keyEdit && (
              <button
                type="button"
                className="chat-keycard__ghost"
                onClick={cancelKeyEdit}
              >
                {t('chat.cancel')}
              </button>
            )}
            <Link to="/tokens">{t('chat.goKeys')}</Link>
          </div>
        </div>
      )}

      {notice?.kind === 'error' && (
        <div className="chat-notice">
          <AlertCircle className="h-4 w-4" />
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!hasThread && !needKey && (
        <div className="chat-suggests">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <div
        className={`chat-box ${imageMode ? 'is-image' : ''} ${dragging ? 'is-drop' : ''}`}
        ref={boxRef}
        onDragOver={(e) => {
          if (imageMode || !e.dataTransfer?.types?.includes('Files')) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setDragging(false);
        }}
        onDrop={(e) => {
          if (imageMode || !e.dataTransfer?.files?.length) return;
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={attachInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <AttachChips
          items={attachments}
          onRemove={removeAttachment}
          t={t}
        />

        <div className="chat-box__row">
          <div className="chat-plus" ref={plusBoxRef}>
            <button
              type="button"
              className={`chat-plus__btn ${plusOpen ? 'is-open' : ''}`}
              onClick={togglePlus}
              aria-label={t('chat.more')}
              title={t('chat.more')}
              aria-expanded={plusOpen}
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </button>

            {plusOpen && plusPos && (
              <div
                className="chat-pop chat-menu"
                role="menu"
                style={{ left: plusPos.left, bottom: plusPos.bottom, width: plusPos.width }}
              >
                {/* Files first: on a phone the row has no room for another
                    button (390px is already fully spoken for), so the menu is
                    the one entry point that fits every width. */}
                <button
                  type="button"
                  role="menuitem"
                  className="chat-menu__item"
                  disabled={imageMode}
                  onClick={() => {
                    if (imageMode) return;
                    setPlusOpen(false);
                    openAttachPicker();
                  }}
                >
                  <span className="chat-menu__ico">
                    <Paperclip className="h-[18px] w-[18px]" />
                  </span>
                  <span className="chat-menu__text">
                    <strong>{t('chat.attachFile')}</strong>
                    <em>{t('chat.attachFileNote')}</em>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={imageMode}
                  className={`chat-menu__item ${imageMode ? 'is-on' : ''}`}
                  disabled={!hasImageModels}
                  onClick={() => {
                    if (!hasImageModels) return;
                    setImageMode(true);
                    /* Image mode posts to the generation endpoint, which takes
                       no attachments — drop them rather than silently ignore. */
                    clearAttachments();
                    setPlusOpen(false);
                    setTimeout(() => areaRef.current?.focus(), 0);
                  }}
                >
                  <span className={`chat-menu__ico ${hasImageModels ? 'is-image' : ''}`}>
                    <ImagePlus className="h-[18px] w-[18px]" />
                  </span>
                  <span className="chat-menu__text">
                    <strong>{t('chat.imageOn')}</strong>
                    <em>{hasImageModels ? t('chat.imageOnNote') : t('chat.noImageModel')}</em>
                  </span>
                  {imageMode && <Check className="h-4 w-4 chat-menu__tick" />}
                </button>

                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!imageMode}
                  className={`chat-menu__item ${!imageMode ? 'is-on' : ''}`}
                  onClick={() => {
                    setImageMode(false);
                    setPlusOpen(false);
                    setTimeout(() => areaRef.current?.focus(), 0);
                  }}
                >
                  <span className="chat-menu__ico">
                    <ImageOff className="h-[18px] w-[18px]" />
                  </span>
                  <span className="chat-menu__text">
                    <strong>{t('chat.imageOff')}</strong>
                    <em>{t('chat.imageOffNote')}</em>
                  </span>
                  {!imageMode && <Check className="h-4 w-4 chat-menu__tick" />}
                </button>
              </div>
            )}
          </div>

          {/* Desktop affordance for the same action. Hidden below 1024px: at
              390px the row is already exactly full (see the mobile block in
              chat.css), so the menu carries it there. */}
          {!imageMode && (
            <button
              type="button"
              className="chat-plus__btn chat-attach"
              onClick={openAttachPicker}
              aria-label={t('chat.attachFile')}
              title={t('chat.attachFile')}
              disabled={attachReading > 0}
            >
              {attachReading > 0 ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Paperclip className="h-4 w-4" strokeWidth={2} />
              )}
            </button>
          )}

          {imageMode && (
            <div className="chat-params__anchor" ref={paramBoxRef}>
              <button
                type="button"
                className={`chat-params__pill ${paramOpen ? 'is-open' : ''}`}
                onClick={toggleParams}
                aria-expanded={paramOpen}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{imageSummary}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60" />
              </button>

              {paramOpen && paramPos && (
                <div
                  className="chat-pop chat-params"
                  role="dialog"
                  aria-label={t('chat.imageParams')}
                  style={{ left: paramPos.left, bottom: paramPos.bottom, width: paramPos.width }}
                >
                  <p className="chat-params__label">{t('chat.ratio')}</p>
                  <div className="chat-params__ratios">
                    {RATIOS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className={`chat-ratio ${imageOpts.ratio === r.id ? 'is-on' : ''}`}
                        onClick={() => setOpt({ ratio: r.id, width: 0, height: 0 })}
                      >
                        <span
                          className={`chat-ratio__shape ${r.id === 'smart' ? 'is-auto' : ''}`}
                          style={
                            r.id === 'smart'
                              ? undefined
                              : { aspectRatio: `${r.w} / ${r.h}` }
                          }
                        />
                        <span>{r.key ? t(r.key) : r.label}</span>
                      </button>
                    ))}
                  </div>

                  <p className="chat-params__label">{t('chat.resolution')}</p>
                  <div className="chat-params__seg">
                    {RES_STEPS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`chat-seg ${imageOpts.res === s.id ? 'is-on' : ''}`}
                        onClick={() => setOpt({ res: s.id })}
                        disabled={imageOpts.ratio === 'custom'}
                      >
                        {s.label || t(s.key)}
                        {s.id === '4k' && <span className="chat-seg__star">✦</span>}
                      </button>
                    ))}
                  </div>

                  <p className="chat-params__label">{t('chat.imageCount')}</p>
                  <div className="chat-params__count">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`chat-count ${imageOpts.count === n ? 'is-on' : ''}`}
                        onClick={() => setOpt({ count: n })}
                      >
                        {n}
                      </button>
                    ))}
                  </div>

                  <p className="chat-params__label">{t('chat.imageSize')}</p>
                  <div className="chat-params__dims">
                    <input
                      inputMode="numeric"
                      value={activeSize ? activeSize.split('x')[0] : ''}
                      placeholder={t('chat.dimAuto')}
                      onChange={(e) => onDimension('w', e.target.value)}
                      aria-label="width"
                    />
                    <Link2 className="h-4 w-4 chat-params__link" />
                    <input
                      inputMode="numeric"
                      value={activeSize ? activeSize.split('x')[1] : ''}
                      placeholder={t('chat.dimAuto')}
                      onChange={(e) => onDimension('h', e.target.value)}
                      aria-label="height"
                    />
                    <span className="chat-params__unit">PX</span>
                  </div>
                  <p className="chat-params__hint">{t('chat.dimHint')}</p>
                </div>
              )}
            </div>
          )}

          <textarea
            ref={areaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={(e) => {
              // Screenshot straight from the clipboard, no trip through a file.
              const pasted = e.clipboardData?.files;
              if (!imageMode && pasted && pasted.length) {
                e.preventDefault();
                addFiles(pasted);
              }
            }}
            placeholder={imageMode ? t('chat.imagePlaceholder') : t('chat.placeholder')}
            aria-label={t('chat.placeholder')}
            className="chat-box__input"
          />

          <span className="chat-box__spacer" />

          <div className="chat-model" ref={modelBoxRef}>
            <button
              type="button"
              className={`chat-model__pill ${modelOpen ? 'is-open' : ''}`}
              onClick={toggleModel}
              aria-expanded={modelOpen}
              title={modelLabel}
            >
              <ModelIcon
                vendor={vendorOf(modelLabel)}
                label={modelLabel}
                className="model-ico chat-model__pill-ico"
              />
              <span className="chat-model__pill-name">{modelLabel}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 chat-model__pill-chev ${modelOpen ? 'is-open' : ''}`}
              />
            </button>

            {modelOpen && modelPos && (
              <div
                className="chat-pop chat-model__panel"
                role="dialog"
                aria-label={t('chat.models')}
                style={{ left: modelPos.left, bottom: modelPos.bottom, width: modelPos.width }}
              >
                <div className="chat-model__search">
                  <Search className="h-3.5 w-3.5" />
                  <input
                    value={modelQuery}
                    onChange={(e) => setModelQuery(e.target.value)}
                    placeholder={t('chat.searchModel')}
                    autoFocus
                  />
                </div>
                <div className="chat-model__cols">
                  {/* One brand means one column: a lone "Claude" rail would just
                      be a label for the list next to it. */}
                  {modelGroups.length > 1 && (
                    <div className="chat-model__brands">
                      <div className="chat-model__brand-list">
                        {modelGroups.map((group) => {
                          const holdsCurrent = group.models.some(
                            (m) => m.model_name === model,
                          );
                          return (
                            <button
                              key={group.id}
                              type="button"
                              className={`chat-model__brand ${
                                group.id === activeGroup?.id ? 'is-open' : ''
                              }`}
                              onClick={() => setModelPane(group.id)}
                            >
                              <ModelIcon
                                vendor={group.id}
                                label={group.label}
                                className="model-ico chat-model__brand-ico"
                              />
                              <span className="chat-model__brand-name">
                                {group.label}
                                {holdsCurrent && <i className="chat-model__brand-dot" />}
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 chat-model__brand-chev" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="chat-model__list">
                    {(activeGroup?.models || []).length === 0 && (
                      <p className="chat-model__empty">{t('chat.noModel')}</p>
                    )}
                    {(activeGroup?.models || []).map((m) => (
                      <button
                        key={m.model_name}
                        type="button"
                        className={`chat-model__item ${m.model_name === model ? 'is-active' : ''}`}
                        onClick={() => {
                          setModel(m.model_name);
                          setModelOpen(false);
                          setModelQuery('');
                          setTimeout(() => areaRef.current?.focus(), 0);
                        }}
                      >
                        <ModelIcon
                          vendor={vendorOf(m.model_name)}
                          label={m.model_name}
                          className="model-ico chat-model__item-ico"
                        />
                        <span className="chat-model__item-name truncate">
                          {m.model_name}
                        </span>
                        {m.model_name === model && (
                          <Check className="h-3.5 w-3.5 chat-model__item-tick" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {busy ? (
            <button
              type="button"
              className="chat-send is-stop"
              onClick={stop}
              aria-label={t('chat.stop')}
              title={t('chat.stop')}
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              className={`chat-send ${input.trim() || readyAttachments.length ? 'is-armed' : ''}`}
              onClick={() => send()}
              disabled={!input.trim() && !readyAttachments.length}
              aria-label={t('chat.send')}
              title={t('chat.send')}
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="chat-page" ref={shellRef}>
      <aside className={`chat-rail ${railOpen ? 'is-open' : ''}`}>
        {/* The console hides the site header, so this is the only way back to
            the marketing site — keep it above everything, not buried at the
            bottom of the rail. */}
        <Link
          to="/"
          className="chat-rail__home"
          onClick={() => setRailOpen(false)}
        >
          <Home className="h-3.5 w-3.5" />
          {t('nav.backToHome')}
        </Link>
        <div className="chat-rail__top">
          <button type="button" className="chat-new" onClick={newChat}>
            <MessageSquarePlus className="h-4 w-4" />
            {t('chat.newChat')}
          </button>
          <button
            type="button"
            className="chat-rail__close"
            onClick={() => setRailOpen(false)}
            aria-label={t('chat.cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Console surfaces, flat like the reference layout: usage, keys,
            top-up, invites, model pricing. Each one swaps the main column in
            place — no route change — and the active row keeps a tint. */}
        <nav
          className="chat-rail__menu"
          aria-label={t('chat.consoleMenu', { defaultValue: '控制台' })}
        >
          {[
            {
              id: 'usage',
              icon: BarChart3,
              label: t('chat.usageEntry', { defaultValue: '用量信息' }),
            },
            {
              id: 'keys',
              icon: KeyRound,
              label: t('chat.apiEntry', { defaultValue: 'API' }),
            },
            {
              id: 'topup',
              icon: CreditCard,
              label: t('chat.topup'),
            },
            {
              id: 'packages',
              icon: Package,
              label: t('nav.packages'),
            },
            {
              id: 'invite',
              icon: Users,
              label: t('chat.inviteEntry', { defaultValue: '邀请' }),
            },
            {
              id: 'models',
              icon: Store,
              label: t('chat.modelsEntry', { defaultValue: '模型广场' }),
            },
          ].map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              className={`chat-rail__link chat-rail__menu-item ${view === id ? 'is-active' : ''}`}
              aria-current={view === id ? 'true' : undefined}
              onClick={() => openView(id)}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
          {/* The desktop-style agent client lives on its own full-screen route
              (`/agent`), but the owner asked for that entry to stay hidden
              until the client is finished. The route and `pages/AgentApp.jsx`
              are untouched: uncomment the link below to bring the entry back
              (it keeps the rail's view-swapping logic out of the picture). */}
          {/*
          <Link
            to="/agent"
            className="chat-rail__link chat-rail__menu-item"
            onClick={() => setRailOpen(false)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t('nav.agent')}
          </Link>
          */}
        </nav>

        <div className="chat-rail__list">
          {groupedSessions.today.length > 0 && (
            <>
              <p className="chat-rail__group">{t('chat.today')}</p>
              {groupedSessions.today.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  active={s.id === activeId}
                  onPick={() => pickSession(s.id)}
                  onRemove={() => removeSession(s.id)}
                  removeLabel={t('chat.deleteChat')}
                />
              ))}
            </>
          )}
          {groupedSessions.earlier.length > 0 && (
            <>
              <p className="chat-rail__group">{t('chat.earlier')}</p>
              {groupedSessions.earlier.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  active={s.id === activeId}
                  onPick={() => pickSession(s.id)}
                  onRemove={() => removeSession(s.id)}
                  removeLabel={t('chat.deleteChat')}
                />
              ))}
            </>
          )}
        </div>

        <div className="chat-rail__foot">
          <p className="chat-rail__note">{t('chat.retention')}</p>
        </div>
      </aside>

      {railOpen && (
        <button
          type="button"
          className="chat-rail__scrim"
          aria-label={t('chat.cancel')}
          onClick={() => setRailOpen(false)}
        />
      )}

      <main className={`chat-main ${view === 'chat' ? '' : 'chat-main--panel'}`}>
        <div className="chat-top">
          <div className="chat-top__lead">
            {view === 'chat' && hasThread && (
              <span className="chat-top__title" title={activeSession?.title || ''}>
                {activeSession?.title || t('chat.newChat')}
              </span>
            )}
          </div>

          <div className="chat-top__right">
            <button
              type="button"
              className="chat-balance"
              title={t('chat.usageEntry', { defaultValue: '用量信息' })}
              onClick={() => openView('usage')}
            >
              <span className="chat-balance__dot" />
              <span className="chat-balance__label">{t('chat.balance')}</span>
              {symbol}
              {balance.toFixed(2)}
            </button>
            <button
              type="button"
              className="chat-keybtn"
              onClick={openKeyEdit}
              aria-label={t('chat.keySwitch')}
              title={t('chat.keySwitch')}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t('chat.keySwitch')}</span>
            </button>
            <button
              type="button"
              className="chat-icon-btn chat-rail-toggle"
              onClick={() => setRailOpen(true)}
              aria-label={t('chat.history')}
            >
              <History className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="chat-icon-btn"
              onClick={newChat}
              aria-label={t('chat.newChat')}
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            {/* The console hides the site header, so this row is the only
                place a signed-in user can reach /account from. It opens the
                same menu the marketing header does, in console colours. */}
            {user ? (
              <Link
                to="/account"
                className="chat-account"
                aria-label={t('nav.account')}
                title={t('nav.account')}
              >
                <span className="chat-account__disc">
                  {String(
                    user.display_name || user.username || user.email || 'U',
                  )
                    .trim()
                    .slice(0, 1)
                    .toUpperCase() || 'U'}
                </span>
              </Link>
            ) : null}
          </div>
        </div>

        {view === 'chat' ? (
          <>
            <div className="chat-scroll" ref={listRef} onScroll={onListScroll}>
              {!hasThread ? (
                <div className="chat-empty">
                  <h1 className="chat-empty__title">{t('chat.emptyTitle')}</h1>
                  <p className="chat-empty__note">{t('chat.emptyNote')}</p>
                  {composer}
                </div>
              ) : (
                <div className="chat-thread">
                  {messages.map((m) => (
                    <Message
                      key={m.id}
                      message={m}
                      t={t}
                      onOpenImage={(list, index, prompt) =>
                        setViewer({ sessionId: activeId, images: list, index, prompt })
                      }
                    />
                  ))}
                  {busy && messages[messages.length - 1]?.role === 'assistant' && !messages[messages.length - 1]?.content && (
                    <WaitingHint key={messages[messages.length - 1].id} t={t} />
                  )}
                </div>
              )}
            </div>

            {hasThread && composer}
          </>
        ) : (
          <React.Suspense
            fallback={
              <div className="chat-panel-loading">
                <span className="chat-panel-loading__dot" />
              </div>
            }
          >
            {view === 'usage' && (
              <ConsolePanel
                title={t('chat.usageTitle', { defaultValue: '用量信息' })}
                note={t('chat.usageNote', {
                  defaultValue: '余额、每月消耗与每一笔调用记录',
                })}
              >
                <UsagePanel onTopup={() => openView('topup')} />
              </ConsolePanel>
            )}

            {view === 'keys' && (
              <ConsolePanel
                title={t('chat.keysTitle', { defaultValue: 'API 密钥' })}
                note={t('chat.keysNote', {
                  defaultValue: '创建与管理调用密钥，按模型分组授权',
                })}
              >
                <KeysView embedded />
              </ConsolePanel>
            )}

            {view === 'topup' && (
              <ConsolePanel
                title={t('chat.topupTitle', { defaultValue: '充值' })}
                note={t('chat.topupNote', {
                  defaultValue: '兑换码、在线支付与额度套餐',
                })}
              >
                <TopupView embedded />
              </ConsolePanel>
            )}

            {view === 'packages' && (
              <ConsolePanel
                title={t('nav.packages')}
                note={t('packages.subtitle')}
              >
                <PackagesView className="mb-0" />
              </ConsolePanel>
            )}

            {view === 'invite' && (
              <ConsolePanel
                title={t('chat.inviteTitle', { defaultValue: '邀请' })}
                note={t('chat.inviteNote', {
                  defaultValue: '邀请链接、佣金比例与提现',
                })}
              >
                <InvitePanel />
              </ConsolePanel>
            )}

            {view === 'models' && (
              <ConsolePanel
                title={t('chat.modelsTitle', { defaultValue: '模型广场' })}
                note={t('chat.modelsNote', {
                  defaultValue: '全部可用模型与实时价格',
                })}
              >
                <PricingView embedded />
              </ConsolePanel>
            )}
          </React.Suspense>
        )}
      </main>

      {viewer && (
        <Lightbox
          images={viewer.images}
          index={viewer.index}
          prompt={viewer.prompt}
          t={t}
          onChange={(index) => setViewer((prev) => (prev ? { ...prev, index } : prev))}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}

const downloadImage = async (src, name) => {
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error('fetch-failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    /* Cross-origin hosts without CORS still honour a plain download link. */
    const a = document.createElement('a');
    a.href = src;
    a.download = name;
    a.rel = 'noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
};

/* In-page viewer. The old behaviour opened the data: URL in a new tab, which
   Chrome blocks outright — the tab landed on a blank page and there was no way
   to keep the picture. Here it is one click to enlarge, one to save. */
function Lightbox({ images, index, prompt, t, onChange, onClose }) {
  const total = images.length;
  const current = Math.min(Math.max(0, index), total - 1);
  const src = images[current];
  const [saved, setSaved] = useState(false);
  const [zoom, setZoom] = useState(false);

  /* The parent hands down fresh closures on every render; holding them in a
     ref keeps the listener/scroll-lock effect from tearing down repeatedly. */
  const cb = useRef({ onChange, onClose });
  cb.current = { onChange, onClose };

  useEffect(() => {
    const onKey = (e) => {
      const { onChange: change, onClose: close } = cb.current;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft' && total > 1) change((current - 1 + total) % total);
      if (e.key === 'ArrowRight' && total > 1) change((current + 1) % total);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [current, total]);

  useEffect(() => setSaved(false), [current]);
  useEffect(() => setZoom(false), [current]);

  const onSave = async () => {
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    await downloadImage(src, `wetoken-${stamp}-${current + 1}.png`);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return createPortal(
    <div
      className="chat-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={t('chat.viewImage')}
      onClick={onClose}
    >
      <div className="chat-viewer__bar" onClick={(e) => e.stopPropagation()}>
        <span className="chat-viewer__count">
          {total > 1 ? `${current + 1} / ${total}` : t('chat.imagePreview')}
        </span>
        <div className="chat-viewer__actions">
          <button type="button" className="chat-viewer__btn" onClick={onSave}>
            {saved ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            {saved ? t('chat.saved') : t('chat.download')}
          </button>
          <button
            type="button"
            className="chat-viewer__btn is-icon"
            onClick={onClose}
            aria-label={t('chat.close')}
            title={t('chat.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className={`chat-viewer__stage ${zoom ? 'is-zoom' : ''}`}>
        {total > 1 && (
          <button
            type="button"
            className="chat-viewer__nav is-prev"
            onClick={(e) => {
              e.stopPropagation();
              onChange((current - 1 + total) % total);
            }}
            aria-label="Previous"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <img
          src={src}
          alt={prompt || ''}
          className="chat-viewer__img"
          onClick={(e) => {
            e.stopPropagation();
            setZoom((v) => !v);
          }}
          title={zoom ? t('chat.fitImage') : t('chat.zoomImage')}
        />
        {total > 1 && (
          <button
            type="button"
            className="chat-viewer__nav is-next"
            onClick={(e) => {
              e.stopPropagation();
              onChange((current + 1) % total);
            }}
            aria-label="Next"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {prompt && (
        <div className="chat-viewer__prompt" onClick={(e) => e.stopPropagation()}>
          <span>{prompt}</span>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(prompt).catch(() => {})}
          >
            {t('chat.copy')}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

function SessionRow({ session, active, onPick, onRemove, removeLabel }) {
  return (
    <div className={`chat-session ${active ? 'is-active' : ''}`}>
      <button type="button" className="chat-session__main" onClick={onPick}>
        <span className="chat-session__title">{session.title || '—'}</span>
        <span className="chat-session__meta">{session.model}</span>
      </button>
      <button
        type="button"
        className="chat-session__remove"
        onClick={onRemove}
        title={removeLabel}
        aria-label={removeLabel}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* A model that needs a few seconds before its first token would otherwise sit
   on "connecting" the whole time, which reads like a network problem. Switch
   the label once the wait is clearly generation, not handshaking. */
function WaitingHint({ t }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 1200);
    return () => clearTimeout(id);
  }, []);
  return (
    <p className="chat-hint">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      {slow ? t('chat.thinking') : t('chat.connecting')}
    </p>
  );
}

function Message({ message, t, onOpenImage }) {
  const isUser = message.role === 'user';
  const images = (message.images || []).map(imageSrc).filter(Boolean);
  return (
    <div className={`chat-msg ${isUser ? 'is-user' : 'is-bot'}`}>
      {!isUser && <span className="chat-msg__who">{t('chat.assistant')}</span>}
      {isUser && (message.attachments || []).length > 0 && (
        <AttachChips items={message.attachments} t={t} />
      )}
      {message.content && (
        <div className="chat-msg__body">{message.content}</div>
      )}

      {(images.length > 0 || message.loading) && (
        <div className="chat-msg__gallery">
          {images.map((src, i) => (
            <button
              key={`${message.id}-${i}`}
              type="button"
              className="chat-shot"
              onClick={() => onOpenImage?.(images, i, message.prompt || '')}
              aria-label={t('chat.viewImage')}
              title={t('chat.viewImage')}
            >
              <img src={src} alt={message.prompt || ''} loading="lazy" />
              <span className="chat-shot__zoom">
                <Maximize2 className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
          {message.loading && (
            <div className="chat-shot chat-shot--ghost">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t('chat.imageWorking')}</span>
            </div>
          )}
        </div>
      )}

      {message.trimmed && !images.length && message.prompt && (
        <p className="chat-hint">{t('chat.imageTrimmed')}</p>
      )}

      {message.aborted && (
        <p className="chat-hint">{t('chat.imageStopped')}</p>
      )}

      {message.error && (
        <p className="chat-msg__error">
          <AlertCircle className="h-3.5 w-3.5" />
          {message.error}
        </p>
      )}
    </div>
  );
}
