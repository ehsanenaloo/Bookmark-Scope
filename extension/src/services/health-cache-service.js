/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */
import { getLocalStorage, setLocalStorage, withStorageLock } from './storage-service.js';
import { STORAGE_KEYS, HEALTH_CACHE_MAX_ENTRIES, HEALTH_CACHE_MAX_SIZE, HEALTH_CACHE_EVICTION_BATCH, HEALTH_CACHE_TTL_MS, HEALTH_STATUSES } from '../core/constants.js';

let _writeChain = Promise.resolve();
function enqueue(operation) {
  const result = _writeChain.then(operation, operation);
  _writeChain = result;
  // Prevent an unhandled rejection when a fire-and-forget caller defers its
  // explicit drain; awaitPendingHealthWrites still rejects on that failure.
  result.catch(error => console.warn('[BookmarkScope:health-cache]', error));
  return result;
}

// Writes that arrive while another storage write is in flight are merged into
// one read-modify-write of the record map. Each caller still gets its own
// result, generation fencing is checked per caller, and a delete or clear acts
// as a barrier: writes made after it are never applied before it.
let _seq = 0;
let _pending = [];
let _openFlush = null;

function closeOpenFlush() {
  if (!_openFlush) return;
  _openFlush.limit = _seq;
  _openFlush = null;
}

function queueWrite(entries, token) {
  return new Promise((resolve, reject) => {
    _pending.push({ seq: ++_seq, entries, token, resolve, reject });
    if (_openFlush) return;
    const flush = { limit: Infinity };
    _openFlush = flush;
    enqueue(() => runFlush(flush)).catch(() => {});
  });
}

async function runFlush(flush) {
  if (_openFlush === flush) _openFlush = null;
  const batch = _pending.filter(item => item.seq <= flush.limit);
  _pending = _pending.filter(item => item.seq > flush.limit);
  const groups = new Map();
  for (const item of batch) {
    let expected;
    try { expected = await item.token; } catch (error) { item.reject(error); continue; }
    if (!groups.has(expected)) groups.set(expected, []);
    groups.get(expected).push(item);
  }
  let firstError = null;
  for (const [expected, items] of groups) {
    try {
      const written = await withStorageLock(async () => {
        const stored = await getLocalStorage([STORAGE_KEYS.HEALTH_RESULTS, STORAGE_KEYS.HEALTH_CACHE, STORAGE_KEYS.HEALTH_CACHE_GENERATION]);
        if (expected !== Number(stored[STORAGE_KEYS.HEALTH_CACHE_GENERATION] || 0)) return false;
        const current = _readRecords(stored);
        for (const item of items) {
          for (const { key, record } of item.entries) {
            // The newer observation wins when two scans race for the same address.
            if (Number(current[key]?.checkedAt || 0) > Number(record.checkedAt || 0)) continue;
            const keepUntil = Math.max(Number(current[key]?.keepUntil || 0), Number(record.keepUntil || 0));
            current[key] = { ..._compactRecord(record), ...(keepUntil ? { keepUntil } : {}) };
          }
        }
        await setLocalStorage({ ..._storedValues(limitHealthRecords(current)), [STORAGE_KEYS.HEALTH_CACHE_KEY_VERSION]: 2 });
        return true;
      });
      for (const item of items) item.resolve(written);
    } catch (error) {
      firstError = firstError || error;
      for (const item of items) item.reject(error);
    }
  }
  if (firstError) throw firstError;
}

// Reads the stored text and, until the first write, the object of older versions.
function _readRecords(stored) {
  let records = null;
  try { records = JSON.parse(stored[STORAGE_KEYS.HEALTH_RESULTS] || 'null'); } catch { /* unreadable results are checked again */ }
  return { ...(stored[STORAGE_KEYS.HEALTH_CACHE] || {}), ...(records || {}) };
}

function _storedValues(records) {
  return { [STORAGE_KEYS.HEALTH_RESULTS]: JSON.stringify(records), [STORAGE_KEYS.HEALTH_CACHE]: {} };
}

// Empty fields are not stored. A healthy result needs neither its final address
// (it is the saved one) nor the request method.
function _compactRecord(record) {
  const result = {};
  for (const [field, value] of Object.entries(record)) {
    if (value === null || value === undefined || value === '' || value === false) continue;
    if (record.status === HEALTH_STATUSES.HEALTHY && (field === 'finalUrl' || field === 'method')) continue;
    result[field] = value;
  }
  return result;
}

/**
 * Keeps the records within the entry and size limits. Expired results go first,
 * then healthy ones, then links with a problem; the oldest go first in each group.
 */
export function limitHealthRecords(records, currentTime = Date.now()) {
  const entries = Object.entries(records).map(([key, record]) => ({ key, record, size: key.length + JSON.stringify(record).length + 4 }));
  let count = entries.length;
  let size = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (count <= HEALTH_CACHE_MAX_ENTRIES && size <= HEALTH_CACHE_MAX_SIZE) return records;

  // Some room is made at once, so the next writes do not have to sort again.
  const maxCount = HEALTH_CACHE_MAX_ENTRIES - HEALTH_CACHE_EVICTION_BATCH;
  const maxSize = HEALTH_CACHE_MAX_SIZE * (maxCount / HEALTH_CACHE_MAX_ENTRIES);
  const value = ({ record }) => _isExpired(record, HEALTH_CACHE_TTL_MS, currentTime) ? 0 : !record?.status || record.status === HEALTH_STATUSES.HEALTHY ? 1 : 2;
  const order = entries.map((entry) => ({ ...entry, value: value(entry) }))
    .sort((a, b) => a.value - b.value || Number(a.record?.checkedAt || 0) - Number(b.record?.checkedAt || 0));
  const dropped = new Set();
  for (const entry of order) {
    if (count <= maxCount && size <= maxSize) break;
    dropped.add(entry.key);
    count -= 1;
    size -= entry.size;
  }
  return Object.fromEntries(entries.filter((entry) => !dropped.has(entry.key)).map((entry) => [entry.key, entry.record]));
}

// `keepUntil` is set by the scheduled scan, whose next check of an address can be weeks away.
function _isExpired(record, ttlMs, currentTime) {
  return Number(record?.checkedAt || 0) < currentTime - ttlMs && Number(record?.keepUntil || 0) < currentTime;
}

function _stripExpired(records, ttlMs = HEALTH_CACHE_TTL_MS, currentTime = Date.now()) {
  const result = {};
  for (const [key, record] of Object.entries(records || {})) {
    if (!_isExpired(record, ttlMs, currentTime)) result[key] = record;
  }
  return result;
}


export async function getHealthCacheGeneration() {
  const stored = await getLocalStorage([STORAGE_KEYS.HEALTH_CACHE_GENERATION]);
  return Number(stored[STORAGE_KEYS.HEALTH_CACHE_GENERATION] || 0);
}

export async function loadHealthCache(ttlMs = HEALTH_CACHE_TTL_MS) {
  const stored = await getLocalStorage([STORAGE_KEYS.HEALTH_RESULTS, STORAGE_KEYS.HEALTH_CACHE, STORAGE_KEYS.HEALTH_CACHE_KEY_VERSION]);
  if (stored[STORAGE_KEYS.HEALTH_CACHE_KEY_VERSION] !== 2) return {};
  return _stripExpired(_readRecords(stored), ttlMs);
}

function validEntry(key, record) {
  return Boolean(key) && typeof key === 'string' && Boolean(record) && typeof record === 'object';
}

/** Writes one record. Resolves false when the cache generation changed (a clear happened), true otherwise. */
export function writeHealthRecord(key, record, generation) {
  return writeHealthRecords([{ key, record }], generation);
}

/**
 * Writes several records in one storage update. Entries that are not valid are
 * ignored; if none is valid the result is false. A record older than the one
 * already stored for the same address is skipped without error.
 */
export function writeHealthRecords(entries, generation) {
  const valid = (entries || []).filter(entry => validEntry(entry?.key, entry?.record));
  if (!valid.length) return Promise.resolve(false);
  const token = generation === undefined ? getHealthCacheGeneration() : Promise.resolve(generation);
  return queueWrite(valid, token);
}

export function deleteHealthRecord(key) {
  if (!key || typeof key !== 'string') return Promise.resolve();
  closeOpenFlush();
  return enqueue(() => withStorageLock(async () => {
    const current = _readRecords(await getLocalStorage([STORAGE_KEYS.HEALTH_RESULTS, STORAGE_KEYS.HEALTH_CACHE]));
    delete current[key];
    await setLocalStorage(_storedValues(current));
  }));
}

export function clearHealthCache() {
  closeOpenFlush();
  return enqueue(() => withStorageLock(async () => {
    const generation = await getHealthCacheGeneration();
    await setLocalStorage({ ..._storedValues({}), [STORAGE_KEYS.HEALTH_CACHE_GENERATION]: generation + 1, [STORAGE_KEYS.HEALTH_CACHE_KEY_VERSION]: 2 });
  }));
}

export async function awaitPendingHealthWrites() { await _writeChain; }
export function _resetHealthCacheServiceForTesting() { _writeChain = Promise.resolve(); _pending = []; _openFlush = null; }
export const _internals = Object.freeze({ _compactRecord, _stripExpired });
