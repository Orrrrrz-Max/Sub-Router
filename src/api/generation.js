/**
 * Direct calls to the OpenAI-compatible relay.
 *
 * These bypass the site's axios instance on purpose: /v1 is a different
 * contract (Bearer API key, not session cookie) and its errors carry a
 * different shape ({ error: { message } }), so reusing the global
 * interceptors would surface confusing toasts.
 *
 * The key belongs to the user and is kept in localStorage only — the site
 * never proxies or stores it server-side.
 */
const KEY_STORAGE = 'dist_api_key';

/**
 * A pasted key often arrives wrapped in "Bearer ", quotes, or a trailing
 * newline. Strip all of it — otherwise the request looks authorised but the
 * relay rejects it as invalid.
 */
export const normalizeKey = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']|["']$/g, '')
    .trim();

/* localStorage is unavailable in some private modes; keep a session fallback
   so the studio still works for the current tab. */
let memoryKey = '';

export const getApiKey = () => {
  try {
    const stored = localStorage.getItem(KEY_STORAGE);
    if (stored) return stored;
  } catch (e) {}
  return memoryKey;
};

/** Returns false when the key only survives in memory (storage blocked). */
export const saveApiKey = (key) => {
  const value = normalizeKey(key);
  memoryKey = value;
  try {
    localStorage.setItem(KEY_STORAGE, value);
    return true;
  } catch (e) {
    return false;
  }
};

export const clearApiKey = () => {
  memoryKey = '';
  try {
    localStorage.removeItem(KEY_STORAGE);
  } catch (e) {}
};

const TIMEOUT_MS = 180000;

class RelayError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = 'RelayError';
    this.status = status;
    this.payload = payload;
  }
}

async function post(path, body, { contentType = 'application/json', signal } = {}) {
  const key = getApiKey();
  if (!key) {
    throw new RelayError('NO_KEY', 0, null);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  /* Requests started from the chat composer can be cancelled by the user;
     keep the timeout as an independent reason to give up. */
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
      },
      body,
      signal: controller.signal,
    });

    const raw = await res.text();
    let json = null;
    try {
      json = raw ? JSON.parse(raw) : null;
    } catch (e) {
      json = null;
    }

    if (!res.ok) {
      const msg =
        json?.error?.message ||
        json?.message ||
        raw.slice(0, 300) ||
        `HTTP ${res.status}`;
      throw new RelayError(msg, res.status, json);
    }

    return json;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new RelayError('TIMEOUT', 0, null);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function chatCompletion({ model, messages, maxTokens = 2048 }) {
  return post(
    '/v1/chat/completions',
    JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      stream: false,
    }),
  );
}

export async function generateImage({ model, prompt, size, n = 1, signal }) {
  const payload = { model, prompt, n };
  if (size) payload.size = size;
  return post('/v1/images/generations', JSON.stringify(payload), { signal });
}

/** Image-to-image / edit. Uses multipart because that is what the endpoint expects. */
export async function editImage({ model, prompt, file }) {
  const form = new FormData();
  form.append('model', model);
  form.append('prompt', prompt);
  form.append('n', '1');
  form.append('image', file, file.name || 'upload.png');
  // Let the browser set the multipart boundary.
  return post('/v1/images/edits', form, { contentType: null });
}

/** Normalise both response shapes: { data: [{ url }] } and { data: [{ b64_json }] }. */
export function readImageResult(json) {
  const item = json?.data?.[0];
  if (!item) return null;
  if (item.b64_json) return { src: `data:image/png;base64,${item.b64_json}`, revised: item.revised_prompt };
  if (item.url) return { src: item.url, revised: item.revised_prompt };
  return null;
}

export function readTextResult(json) {
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
  }
  return '';
}

export { RelayError };
