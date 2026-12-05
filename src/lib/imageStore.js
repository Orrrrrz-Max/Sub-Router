/**
 * Local blob store for generated pictures.
 *
 * localStorage is the wrong home for base64 images: a handful of 2K renders
 * blows past the ~5 MB quota and every later write (including plain text
 * messages) starts failing silently. IndexedDB has no such limit, so the
 * thread keeps only a short id per picture and the bytes live here.
 *
 * Everything is wrapped in try/catch by the caller — private modes and some
 * embedded webviews refuse to open a database, and the console still needs to
 * work (unpersisted) when that happens.
 */
const DB_NAME = 'wetoken_chat';
const DB_VERSION = 1;
const STORE = 'images';

let dbPromise = null;

const openDB = () => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('indexeddb-unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexeddb-open-failed'));
    req.onblocked = () => reject(new Error('indexeddb-blocked'));
  }).catch((err) => {
    /* Never cache a failed open: the next call should get a fresh chance. */
    dbPromise = null;
    throw err;
  });
  return dbPromise;
};

const uid = () =>
  `img_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Decode a data: URL into a Blob without touching the network. */
export function srcToBlob(src) {
  const value = String(src || '');
  const comma = value.indexOf(',');
  if (!value.startsWith('data:') || comma < 0) {
    throw new Error('not-a-data-url');
  }
  const header = value.slice(5, comma);
  const isBase64 = /;base64/i.test(header);
  const mime = header.split(';')[0] || 'image/png';
  const body = value.slice(comma + 1);

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }

  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function putImage(blob, meta = {}) {
  const db = await openDB();
  const record = {
    id: uid(),
    blob,
    createdAt: Date.now(),
    ...meta,
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return record.id;
}

export async function getImage(id) {
  const db = await openDB();
  return new Promise((resolve) => {
    let req;
    try {
      req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    } catch (e) {
      resolve(null);
      return;
    }
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => resolve(null);
  });
}

export async function deleteImages(ids) {
  const list = (ids || []).filter(Boolean);
  if (!list.length) return;
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    list.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Drop every picture older than `before` (epoch ms). */
export async function pruneImages(before) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const cursorReq = store.index('createdAt').openCursor(IDBKeyRange.upperBound(before));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Bookkeeping for the "N pictures stored locally" style messaging. */
export async function countImages() {
  const db = await openDB();
  return new Promise((resolve) => {
    let req;
    try {
      req = db.transaction(STORE, 'readonly').objectStore(STORE).count();
    } catch (e) {
      resolve(0);
      return;
    }
    req.onsuccess = () => resolve(req.result || 0);
    req.onerror = () => resolve(0);
  });
}
