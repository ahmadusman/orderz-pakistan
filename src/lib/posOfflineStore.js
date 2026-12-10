// IndexedDB persistence for the offline POS: the order queue, the menu
// snapshot, the server-clock offset and the cached print-bridge printers.
// IndexedDB (not localStorage) because it survives PWA restarts and Chrome
// updates (a browser update replaces the binary, not the on-disk profile) and
// handles multi-MB menu snapshots without blocking the UI thread.
//
// LOUD FAILURE CONTRACT: a till that silently stops queueing orders is the
// worst possible failure. Every write path throws a typed QueueStorageError
// on quota/permission failure — the POS surfaces it as a blocking banner and
// never hands back a "sale complete" the device could not persist.

const DB_NAME = 'of-pos-offline';
const DB_VERSION = 1;
const QUEUE = 'queue'; // keyPath 'id' — offline order records
const KV = 'kv'; // keyPath 'key' — snapshot, clock, printers, tables

export class QueueStorageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'QueueStorageError';
  }
}

const QUOTA_MESSAGE =
  'Device storage is full — the order could NOT be saved. Do not hand over food for an unqueued sale. Free up device storage or restore the connection.';

function storageFailure(e) {
  if (e instanceof QueueStorageError) return e;
  return new QueueStorageError(QUOTA_MESSAGE);
}

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      dbPromise = null;
      reject(storageFailure(null));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(storageFailure(req.error));
    };
  });
  return dbPromise;
}

function runTx(store, mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req?.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Transaction aborted'));
      })
  );
}

async function put(store, value) {
  try {
    return await runTx(store, 'readwrite', (s) => s.put(value));
  } catch (e) {
    throw storageFailure(e);
  }
}

async function get(store, key) {
  try {
    return await runTx(store, 'readonly', (s) => s.get(key));
  } catch {
    return null; // a read miss is never fatal — callers fall back to empty
  }
}

async function getAll(store) {
  try {
    return await runTx(store, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

// ── Order queue ──

export async function listQueue() {
  const rows = (await getAll(QUEUE)).filter(Boolean);
  return rows.sort((a, b) => String(a.queued_at).localeCompare(String(b.queued_at)));
}

export async function putQueueRecord(record) {
  // Ask the browser to mark this storage persistent so an OS storage-pressure
  // cleanup cannot evict unsynced sales. Best-effort, idempotent.
  try {
    navigator.storage?.persist?.();
  } catch {
    /* not supported — nothing to do */
  }
  return put(QUEUE, record);
}

export async function getQueueRecord(id) {
  return get(QUEUE, id);
}

export async function patchQueueRecord(id, patch) {
  const rec = await get(QUEUE, id);
  if (!rec) return null;
  return put(QUEUE, { ...rec, ...patch });
}

export async function deleteQueueRecord(id) {
  try {
    await runTx(QUEUE, 'readwrite', (s) => s.delete(id));
  } catch {
    // A delete failure leaves the record in the queue — the next sync sees a
    // duplicate (idempotent) or the vendor resolves it by hand. Never silent
    // data loss in the other direction.
  }
}

// ── Generic key/value cache (menu snapshot, tables, printers, clock) ──

export async function saveKv(key, value) {
  return put(KV, { key, ...value });
}

export async function readKv(key) {
  return get(KV, key);
}

export async function saveMenuSnapshot(snapshot) {
  return saveKv('menu_snapshot', { savedAt: Date.now(), ...snapshot });
}

export async function readMenuSnapshot() {
  const r = await readKv('menu_snapshot');
  return r || null;
}

export async function saveCachedTables(tables) {
  return saveKv('tables_snapshot', { savedAt: Date.now(), tables });
}

export async function readCachedTables() {
  const r = await readKv('tables_snapshot');
  return r?.tables || null;
}

// Cached Bluetooth/USB printers (from the last successful bridge poll) so an
// offline sale can still print straight to the paired device.
export async function saveCachedPrinters(printers) {
  return saveKv('bridge_printers', { savedAt: Date.now(), printers });
}

export async function readCachedPrinters() {
  const r = await readKv('bridge_printers');
  return r?.printers || [];
}

// ── Server-clock anchor ──
// A tablet with a wrong clock files offline orders into the wrong business
// day and corrupts Day End. get_pos_data returns server_now; the offset is
// kept in memory (fast) and on disk (survives restarts while offline).

let clockOffsetMs = 0;

export async function saveServerClock(serverNowIso) {
  const t = Date.parse(serverNowIso);
  if (!Number.isNaN(t)) {
    clockOffsetMs = t - Date.now();
    await saveKv('server_clock', { offset: clockOffsetMs, savedAt: Date.now() });
  }
}

export async function loadServerClock() {
  const r = await readKv('server_clock');
  if (r && typeof r.offset === 'number') clockOffsetMs = r.offset;
}

// Server-corrected "now" — every queued order is stamped with this so Day End
// sees the business day the server believes the sale happened in.
export function nowOnServer() {
  return new Date(Date.now() + clockOffsetMs);
}