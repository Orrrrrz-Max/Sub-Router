/**
 * Local ledger for consumption records.
 *
 * ── CURRENT STATUS: NOT MOUNTED ─────────────────────────────
 * As of the 2026-12-11 console rework the usage panel renders the real
 * /logs page instead of its own table, so nothing imports this module any
 * more. It is kept deliberately, not forgotten:
 *
 *   1. The relay behaviour it works around is still true. `/user/logs`
 *      answers from a rolling window, so records older than the window stop
 *      being returned even though nothing deleted them. /logs sends explicit
 *      date ranges to stay inside that window (see the form's start/end
 *      inputs), which is why the page does not need this cache.
 *   2. If a future surface ever needs offline history again, this is the
 *      working implementation of the IndexedDB + date-walk scheme, already
 *      hardened against private-mode and quota failures.
 *
 * Adding it back means: import it, call putLogs() on every successful
 * /user/logs read, and read from here before the wire. Until then it ships
 * as dead code that the bundler drops.
 *
 * The relay only answers `/user/logs` with a rolling window — the older
 * records stop being returned once the window slides past them, which is why
 * the detail table looked like "data keeps only one day". Nothing in the
 * frontend deletes them; they simply are no longer in the response.
 *
 * So each time the panel does get records, they are written here. The panel
 * reads this store first (instant paint, and it survives a window slide) and
 * merges whatever the relay still returns on top. localStorage is the wrong
 * home: a few hundred records with `other` blobs blow the ~5 MB quota, so the
 * bytes live in IndexedDB and the thread keeps nothing.
 *
 * Every call is expected to be wrapped in try/catch by the caller — private
 * modes and some embedded webviews refuse to open a database, and the panel
 * must still work (unpersisted) when that happens.
 */
const DB_NAME = 'wetoken_usage';
const DB_VERSION = 1;
const STORE = 'logs';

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
        store.createIndex('created_at', 'created_at');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexeddb-open-failed'));
    req.onblocked = () => reject(new Error('indexeddb-blocked'));
  }).catch((err) => {
    /* A failed open must not be cached: the next call gets a fresh chance. */
    dbPromise = null;
    throw err;
  });
  return dbPromise;
};

/* The relay's own `id` is the natural key. A record without one still needs a
   stable key, otherwise every merge would insert a duplicate and the table
   would grow by eight rows per visit. */
const keyOf = (log) =>
  String(log?.id ?? `${log?.created_at ?? 0}-${log?.model_name ?? ''}-${log?.type ?? 0}`);

const normalize = (log) => ({
  ...log,
  id: keyOf(log),
  created_at: Number(log?.created_at || 0),
});

/** Upsert relay records and report how many rows the store now holds. */
export async function putLogs(items) {
  const list = (items || []).filter(Boolean).map(normalize);
  if (!list.length) return 0;
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    list.forEach((record) => store.put(record));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return countLogs();
}

/** Newest first, one page at a time. */
export async function readLogs({ offset = 0, limit = 8 } = {}) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const rows = [];
    let skipped = 0;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let tx;
    try {
      tx = db.transaction(STORE, 'readonly');
    } catch (e) {
      finish([]);
      return;
    }
    const req = tx.objectStore(STORE).index('created_at').openCursor(null, 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        finish(rows);
        return;
      }
      if (skipped < offset) {
        skipped += 1;
        cursor.continue();
        return;
      }
      if (rows.length < limit) {
        rows.push(cursor.value);
        cursor.continue();
        return;
      }
      finish(rows);
    };
    req.onerror = () => finish([]);
    tx.onerror = () => finish(rows);
    tx.onabort = () => finish(rows);
  });
}

/** Timestamp of the oldest row, or 0 when the store is empty. Used as the
    anchor for walking further back through the relay's date-range query. */
export async function oldestLogTs() {
  const db = await openDB();
  return new Promise((resolve) => {
    let req;
    try {
      req = db
        .transaction(STORE, 'readonly')
        .objectStore(STORE)
        .index('created_at')
        .openCursor(null, 'next');
    } catch (e) {
      resolve(0);
      return;
    }
    req.onsuccess = () => {
      const cursor = req.result;
      resolve(cursor ? Number(cursor.value?.created_at || 0) : 0);
    };
    req.onerror = () => resolve(0);
  });
}

export async function countLogs() {
  const db = await openDB();
  return new Promise((resolve) => {
    let req;
    try {
      req = db.transaction(STORE, 'readonly').objectStore(STORE).count();
    } catch (e) {
      resolve(0);
      return;
    }
    req.onsuccess = () => resolve(Number(req.result || 0));
    req.onerror = () => resolve(0);
  });
}

/** Oldest first, capped — used when the store grows past a sane ceiling. */
export async function trimLogs(keep = 4000) {
  const total = await countLogs();
  if (total <= keep) return total;
  const db = await openDB();
  const excess = total - keep;
  await new Promise((resolve, reject) => {
    let removed = 0;
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.index('created_at').openCursor(null, 'next');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || removed >= excess) {
        resolve();
        return;
      }
      cursor.delete();
      removed += 1;
      cursor.continue();
    };
    req.onerror = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return countLogs();
}

export async function clearLogs() {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return 0;
}

/* ---------------------------------------------------------------------------
   Curve cache
   ---------------------------------------------------------------------------
   Twelve monthly aggregation calls are the slowest part of the panel (one
   relay round-trip each). The numbers for a finished month never change, and
   the current month only grows, so a short per-year cache makes the second
   visit paint from memory while a background refresh replaces it. Kept in
   localStorage because the payload is exactly twelve numbers.
--------------------------------------------------------------------------- */
const STAT_CACHE_PREFIX = 'wetoken_usage_stat_v1';

export function readStatCache(year, maxAgeMs) {
  try {
    const raw = localStorage.getItem(`${STAT_CACHE_PREFIX}_${year}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.months) || parsed.months.length !== 12) return null;
    if (typeof parsed.cachedAt !== 'number') return null;
    if (Date.now() - parsed.cachedAt > maxAgeMs) return null;
    return parsed.months.map((value) => Number(value) || 0);
  } catch (e) {
    return null;
  }
}

export function writeStatCache(year, months) {
  try {
    localStorage.setItem(
      `${STAT_CACHE_PREFIX}_${year}`,
      JSON.stringify({ months: months.map((v) => Number(v) || 0), cachedAt: Date.now() }),
    );
  } catch (e) {
    /* quota — the curve still works, it just re-fetches next time */
  }
}