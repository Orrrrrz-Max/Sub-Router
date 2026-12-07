/**
 * wetoken agent — session store
 *
 * Everything lives in localStorage: this is a single-user browser client, and
 * the only thing worth persisting is the transcript. Attachments are stripped
 * of their base64 payload before writing (a handful of images would blow the
 * 5 MB budget), the same rule the console chat uses.
 */

import { persistAttachment, dropAttachmentText } from '../../lib/attachments';

const SESSIONS_KEY = 'wa_sessions_v1';
const ACTIVE_KEY = 'wa_active_v1';
const MODEL_KEY = 'wa_model_v1';
const THEME_KEY = 'wa_theme_v1';
const SEND_KEY = 'wa_send_mode_v1';
const MAX_SESSIONS = 80;
const MAX_MESSAGES = 80;
const MAX_CHARS = 24000;

export const uid = (prefix = 'id') =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const newSession = (model = '') => ({
  id: uid('s'),
  title: '',
  model,
  messages: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const safeParse = (raw, fallback) => {
  try {
    const value = JSON.parse(raw);
    return value ?? fallback;
  } catch (e) {
    return fallback;
  }
};

const read = (key, fallback) => {
  try {
    return safeParse(localStorage.getItem(key), fallback);
  } catch (e) {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* quota or private mode — the session simply lives in memory */
  }
};

export const loadSessions = () => {
  const list = read(SESSIONS_KEY, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && typeof s.id === 'string')
    .map((s) => ({
      ...s,
      messages: Array.isArray(s.messages) ? s.messages : [],
    }))
    .slice(0, MAX_SESSIONS);
};

export const saveSessions = (list) => {
  const trimmed = list.slice(0, MAX_SESSIONS).map((s) => {
    let budget = MAX_CHARS * 4;
    const messages = s.messages.slice(-MAX_MESSAGES).map((m) => {
      const content = String(m.content || '');
      const kept = budget > 0 ? content.slice(0, Math.min(MAX_CHARS, budget)) : '';
      budget -= kept.length;
      let attachments = m.attachments;
      if (attachments?.length) {
        attachments = attachments.map((a) => (budget > 2000 ? persistAttachment(a) : dropAttachmentText(a)));
      }
      return {
        id: m.id,
        role: m.role,
        content: kept,
        ...(m.ts ? { ts: m.ts } : {}),
        ...(attachments?.length ? { attachments } : {}),
        ...(m.stopped ? { stopped: true } : {}),
      };
    });
    return {
      id: s.id,
      title: s.title,
      model: s.model,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      messages,
    };
  });

  // Shed the oldest transcript first if storage is full.
  for (let i = 0; i < 4; i += 1) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(trimmed));
      return;
    } catch (e) {
      if (!trimmed.length) return;
      trimmed[trimmed.length - 1].messages = [];
      trimmed.pop();
    }
  }
};

export const loadActiveId = () => read(ACTIVE_KEY, '') || '';
export const saveActiveId = (id) => write(ACTIVE_KEY, id || '');
export const loadModel = () => read(MODEL_KEY, '') || '';
export const saveModel = (model) => write(MODEL_KEY, model || '');
export const loadTheme = () => read(THEME_KEY, 'system') || 'system';
export const saveTheme = (theme) => write(THEME_KEY, theme);
export const loadSendMode = () => read(SEND_KEY, 'enter') || 'enter';
export const saveSendMode = (mode) => write(SEND_KEY, mode);

export const titleFrom = (text, t) => {
  const flat = String(text || '')
    .replace(/<file[\s\S]*?<\/file>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return t?.('untitled') || 'Untitled';
  return flat.length > 26 ? `${flat.slice(0, 26)}…` : flat;
};

const dayStart = (ts) => {
  const d = new Date(ts || Date.now());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const groupSessions = (list, labels) => {
  const today = dayStart(Date.now());
  const day = 86400000;
  const buckets = [
    { key: 'today', label: labels.today, items: [] },
    { key: 'yesterday', label: labels.yesterday, items: [] },
    { key: 'earlier', label: labels.earlier, items: [] },
  ];
  const sorted = [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  for (const s of sorted) {
    const ts = dayStart(s.updatedAt || s.createdAt);
    if (ts >= today) buckets[0].items.push(s);
    else if (ts >= today - day) buckets[1].items.push(s);
    else buckets[2].items.push(s);
  }
  return buckets.filter((b) => b.items.length);
};

export const formatWhen = (ts) => {
  const d = new Date(ts || Date.now());
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
