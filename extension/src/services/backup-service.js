/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */

/*
 * Local backups: compressed snapshots kept on this device. They live in IndexedDB,
 * because extension storage is small and shared with settings and tags. Off by
 * default. The newest BACKUP_LIMIT are kept, and a scheduled backup is skipped
 * when nothing changed since the newest one.
 */

import { STORAGE_KEYS } from '../core/constants.js';
import { clearAlarm, createAlarm } from '../platform/browser-api.js';
import { now } from '../platform/time.js';
import { createSnapshot } from './snapshot-service.js';
import { getLocalStorage, setLocalStorage } from './storage-service.js';

export const BACKUP_ALARM = 'bookmark-scope-backup';
export const BACKUP_LIMIT = 7;
export const BACKUP_INTERVALS = Object.freeze([0, 1, 7, 30]);
const DAY_MS = 24 * 60 * 60 * 1000;
const DATABASE = 'bookmark-scope-backups';

// Two object stores, so a list does not load the snapshots themselves.
const STORES = ['info', 'data'];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => { for (const name of STORES) request.result.createObjectStore(name, { keyPath: 'id' }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The backup store is busy.'));
  });
}

// Runs one transaction and resolves after it is written.
async function transaction(mode, run) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const work = database.transaction(STORES, mode);
      const request = run(...STORES.map((name) => work.objectStore(name)));
      work.oncomplete = () => resolve(request?.result);
      work.onabort = () => reject(work.error || new Error('The backup was not saved.'));
      work.onerror = () => reject(work.error);
    });
  } finally { database.close(); }
}

const indexedDbStore = {
  list: () => transaction('readonly', (info) => info.getAll()),
  read: (id) => transaction('readonly', (_info, data) => data.get(id)),
  add: (info, bytes) => transaction('readwrite', (infoStore, dataStore) => { infoStore.put(info); dataStore.put({ id: info.id, bytes }); }),
  remove: (ids) => transaction('readwrite', (infoStore, dataStore) => { for (const id of ids) { infoStore.delete(id); dataStore.delete(id); } })
};
let store = indexedDbStore;
export function setBackupStoreForTesting(value) { store = value || indexedDbStore; }

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

async function fingerprint(snapshot) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(snapshot.roots)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function countNodes(roots) {
  let bookmarks = 0;
  let folders = 0;
  const visit = (nodes) => { for (const node of nodes) { if (node.type === 'folder') { folders += 1; visit(node.children); } else bookmarks += 1; } };
  visit(roots);
  return { bookmarks, folders };
}

/** Newest first, without the snapshots. */
export async function listBackups() {
  return (await store.list()).sort((a, b) => b.createdAt - a.createdAt);
}

/** Returns the new backup, or null when a scheduled one is not needed. */
export async function createBackup({ scheduled = false } = {}) {
  return navigator.locks.request('bookmark-scope-backup', async () => {
    const snapshot = await createSnapshot();
    const counts = countNodes(snapshot.roots);
    const existing = await listBackups();
    const hash = await fingerprint(snapshot);
    // An empty library is never saved on a schedule: it could push out the good backups after a loss.
    if (scheduled && (!counts.bookmarks || existing[0]?.hash === hash)) return null;
    const bytes = await pipe(new TextEncoder().encode(JSON.stringify(snapshot)), new CompressionStream('gzip'));
    const info = { id: crypto.randomUUID(), createdAt: now(), scheduled, hash, size: bytes.length, ...counts };
    await store.add(info, bytes);
    // Older backups go only after the new one is stored.
    const surplus = [info, ...existing].slice(BACKUP_LIMIT).map((backup) => backup.id);
    if (surplus.length) await store.remove(surplus);
    return info;
  });
}

export async function loadBackup(id) {
  const record = await store.read(id);
  if (!record) throw new Error('This backup no longer exists.');
  return JSON.parse(new TextDecoder().decode(await pipe(record.bytes, new DecompressionStream('gzip'))));
}

export async function deleteBackup(id) { await store.remove([id]); }

export async function loadBackupSettings() {
  const stored = await getLocalStorage([STORAGE_KEYS.BACKUP_INTERVAL_DAYS, STORAGE_KEYS.BACKUP_LAST_RUN_AT]);
  const intervalDays = Number(stored[STORAGE_KEYS.BACKUP_INTERVAL_DAYS] || 0);
  return { intervalDays: BACKUP_INTERVALS.includes(intervalDays) ? intervalDays : 0, lastRunAt: Number(stored[STORAGE_KEYS.BACKUP_LAST_RUN_AT] || 0) };
}

export async function saveBackupInterval(intervalDays) {
  if (!BACKUP_INTERVALS.includes(intervalDays)) throw new Error('Invalid backup interval.');
  await setLocalStorage({ [STORAGE_KEYS.BACKUP_INTERVAL_DAYS]: intervalDays });
}

export async function scheduleBackups() {
  const { intervalDays, lastRunAt } = await loadBackupSettings();
  await clearAlarm(BACKUP_ALARM);
  if (!intervalDays) return;
  await createAlarm(BACKUP_ALARM, { when: Math.max(now() + 60 * 1000, lastRunAt + intervalDays * DAY_MS), periodInMinutes: intervalDays * 24 * 60 });
}

export async function runScheduledBackup() {
  try {
    if (!(await loadBackupSettings()).intervalDays) return null;
    // Saved first, so an error waits for the next interval instead of repeating every minute.
    await setLocalStorage({ [STORAGE_KEYS.BACKUP_LAST_RUN_AT]: now() });
    return await createBackup({ scheduled: true });
  } finally { await scheduleBackups(); }
}
