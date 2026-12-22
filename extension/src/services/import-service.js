/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */
import { createBookmark, removeBookmark, getBookmark } from '../platform/browser-api.js';
import { getLocalStorage, setLocalStorage, withStorageLock } from './storage-service.js';
import { updateTagsMap, normaliseTagList, normaliseTag } from './tag-service.js';
import { STORAGE_KEYS, TAG_MAX_PER_BOOKMARK } from '../core/constants.js';
import { ACTIVE_RECORD_BUDGET, compactOperation, pruneOperations } from './recovery-journal.js';
import { flattenLiveTree, urlIdentity, writableFolders } from './maintenance-preview-service.js';
import { getBookmarkTree } from '../platform/browser-api.js';

/*
 * Import journal.
 *
 * Creating a bookmark and writing extension storage are two separate steps that
 * cannot be made atomic, so the journal is built to be reconciled, not to be a
 * transaction:
 *   - Items are handled in chunks of IMPORT_INTENT_CHUNK. Before a chunk starts,
 *     its entries are saved as "pending" (the intent), together with the results
 *     of the chunk before it. A chunk is only started when that save worked, so no
 *     bookmark is created without a durable record that it may exist.
 *   - The running operation has its own storage key and a size limit
 *     (recovery-journal.js). It moves to the journal when it ends. If the page or
 *     worker ends earlier, it stays "running" with "pending" entries.
 *   - Tags of a chunk are saved in one write after its bookmarks are created.
 *   - reconcileImportJournal compares those entries with the live tree and marks
 *     each one "not-created", "unverified" (one candidate bookmark, no proof) or
 *     "ambiguous" (several or unreliable candidates). It runs before every import,
 *     which does not start if the check fails, and can be called on its own.
 *
 * Entry statuses: pending, created (made, tags not yet saved), completed,
 * skipped, merged, failed, rolled-back (made, tags failed, removed again),
 * metadata-failed (made, tags failed, removal failed; the ID is kept),
 * journal-failed (made, but the journal could not be saved), unverified,
 * ambiguous, not-created. Operation statuses: running, completed (also when items were
 * skipped on purpose), partial (some entries failed), interrupted (the journal
 * could not be saved, or the operation was cut off and reconciled).
 */

export const IMPORT_INTENT_CHUNK = 25;
// The duplicate index is rebuilt from the live tree after this many items, so a
// bookmark added elsewhere during a long import is noticed within one window.
export const IMPORT_INDEX_REFRESH_ITEMS = 250;
const RECONCILE_CLOCK_SLACK_MS = 5000;

export async function loadImportJournal() {
  const stored = await getLocalStorage([STORAGE_KEYS.IMPORT_JOURNAL, STORAGE_KEYS.IMPORT_ACTIVE]);
  const journal = stored[STORAGE_KEYS.IMPORT_JOURNAL] || {};
  const active = stored[STORAGE_KEYS.IMPORT_ACTIVE];
  return active ? { ...journal, [active.id]: active } : journal;
}

async function saveActive(record) {
  await withStorageLock(() => setLocalStorage({ [STORAGE_KEYS.IMPORT_ACTIVE]: record }));
}

const byId = operations => Object.fromEntries(operations.map(operation => [operation.id, operation]));

// Moves an ended operation from its own key to the journal, in one write.
async function archiveOperation(operation) {
  await withStorageLock(async () => {
    const journal = await loadImportJournal();
    journal[operation.id] = operation;
    await setLocalStorage({ [STORAGE_KEYS.IMPORT_JOURNAL]: byId(pruneOperations(Object.values(journal))), [STORAGE_KEYS.IMPORT_ACTIVE]: null });
  });
}

// Changes finished operations only; a running one is never touched.
async function updateFinished(change) {
  return withStorageLock(async () => {
    const stored = await getLocalStorage([STORAGE_KEYS.IMPORT_JOURNAL]);
    const before = Object.values(stored[STORAGE_KEYS.IMPORT_JOURNAL] || {});
    const running = before.filter(operation => operation.status === 'running');
    const after = [...running, ...pruneOperations(change(before.filter(operation => operation.status !== 'running')))];
    if (JSON.stringify(byId(after)) !== JSON.stringify(byId(before))) await setLocalStorage({ [STORAGE_KEYS.IMPORT_JOURNAL]: byId(after) });
  });
}

/** Applies the size limits to records written by older versions. */
export const trimImportJournal = () => updateFinished(operations => operations);
/** Marks records the user has saved to a file, so the recovery notice stays away. */
export const markImportRecordsReviewed = ids => updateFinished(operations => operations.map(operation => ids.includes(operation.id) ? { ...operation, reviewed: true } : operation));
export const deleteImportRecords = ids => updateFinished(operations => operations.filter(operation => !ids.includes(operation.id)));

const FOLDER_DEPTH_LIMIT = 100;

/** Folder names of an imported item, outermost first. */
export function importFolders(item) {
  const names = Array.isArray(item?.folders) ? item.folders : String(item?.path || '').split(' / ');
  return names.map(name => String(name ?? '').trim()).filter(Boolean).slice(0, FOLDER_DEPTH_LIMIT);
}

// Finds or makes the folder of an item below the destination. A folder that has the
// same name there already is used, so a second import does not make a second tree.
async function createFolderResolver(parentId) {
  const children = new Map();
  const childrenOf = id => { if (!children.has(id)) children.set(id, new Map()); return children.get(id); };
  for (const node of flattenLiveTree(await getBookmarkTree())) {
    if (node.url || node.type === 'separator' || node.managed) continue;
    const siblings = childrenOf(node.parentId);
    if (!siblings.has(node.title)) siblings.set(node.title, node.id);
  }
  let created = 0;
  return {
    get created() { return created; },
    async resolve(names) {
      let current = parentId;
      for (const name of names) {
        const known = childrenOf(current).get(name);
        if (known) { current = known; continue; }
        const folder = await createBookmark({ parentId: current, title: name });
        created += 1;
        childrenOf(current).set(name, folder.id);
        current = folder.id;
      }
      return current;
    }
  };
}

function buildUrlIndex(tree, parseOptions) {
  const index = new Map();
  for (const node of flattenLiveTree(tree)) {
    if (!node.url) continue;
    const key = urlIdentity(node.url, parseOptions);
    if (!index.has(key)) index.set(key, node);
  }
  return index;
}

/**
 * Settles operations that were cut off. A cut-off entry has no bookmark ID, so
 * a live bookmark with the same address in the same folder is only a candidate,
 * never proof: the user or a sync could have added the same address. Candidates
 * must carry a valid dateAdded at or after the operation start.
 *   - no candidate: not-created
 *   - as many candidates as entries for that address: unverified (candidateId)
 *   - anything else, or a candidate without a usable dateAdded: ambiguous
 *     (candidateIds)
 * No entry gets an id, so nothing later removes or edits a candidate as if it
 * belonged to the import. Returns counts.
 */
async function reconcileLocked() {
  const journal = await loadImportJournal();
  const stale = Object.values(journal).filter(operation => operation.status === 'running');
  const summary = { operations: stale.length, unverified: 0, ambiguous: 0, notCreated: 0 };
  if (!stale.length) return summary;
  const byParentAndUrl = new Map();
  for (const node of flattenLiveTree(await getBookmarkTree())) {
    if (!node.url) continue;
    const key = `${node.parentId}
${node.url}`;
    if (!byParentAndUrl.has(key)) byParentAndUrl.set(key, []);
    byParentAndUrl.get(key).push(node);
  }
  const claimed = new Set(Object.values(journal).flatMap(operation => [...(operation.earlierIds || []), ...operation.items.flatMap(entry => [entry.id, entry.candidateId, ...(entry.candidateIds || [])])].filter(Boolean)));
  const now = Date.now();
  for (const operation of stale) {
    const pendingByUrl = new Map();
    for (const entry of operation.items) {
      if (entry.status !== 'pending' && !(entry.status === 'created' && !entry.id)) continue;
      const key = `${entry.parentId || operation.parentId}\n${entry.url}`;
      if (!pendingByUrl.has(key)) pendingByUrl.set(key, []);
      pendingByUrl.get(key).push(entry);
    }
    for (const [key, entries] of pendingByUrl) {
      const live = (byParentAndUrl.get(key) || []).filter(node => !claimed.has(node.id));
      const dated = live.filter(node => Number.isFinite(node.dateAdded) && node.dateAdded >= operation.startedAt && node.dateAdded <= now + RECONCILE_CLOCK_SLACK_MS);
      const undated = live.filter(node => !Number.isFinite(node.dateAdded));
      if (!dated.length && !undated.length) {
        for (const entry of entries) { entry.status = 'not-created'; summary.notCreated += 1; }
      } else if (dated.length === entries.length && !undated.length) {
        entries.forEach((entry, position) => { entry.status = 'unverified'; entry.candidateId = dated[position].id; claimed.add(dated[position].id); });
        summary.unverified += entries.length;
      } else {
        const ids = [...dated, ...undated].map(node => node.id);
        for (const entry of entries) { entry.status = 'ambiguous'; entry.candidateIds = ids; }
        ids.forEach(id => claimed.add(id));
        summary.ambiguous += entries.length;
      }
    }
    operation.status = 'interrupted';
    operation.reconciledAt = now;
    delete operation.earlierIds;
    await archiveOperation(operation);
  }
  return summary;
}

export async function reconcileImportJournal() {
  return navigator.locks.request('bookmark-scope-import', { ifAvailable: true }, async lock => {
    if (!lock) return { operations: 0, unverified: 0, ambiguous: 0, notCreated: 0, skipped: true };
    return reconcileLocked();
  });
}

function isImportableUrl(value) {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

const PROBLEMS = new Set(['failed', 'rolled-back', 'metadata-failed']);

/**
 * Saves the tags of one chunk in a single write. When that fails, each bookmark
 * made for a tagged entry is removed again, and entries that matched a removed
 * bookmark are reported as failed.
 */
async function saveChunkTags(entries, tagged, forget) {
  const tooMany = new Set();
  try {
    await updateTagsMap(map => {
      const next = { ...map };
      for (const entry of tagged) {
        const target = entry.id || entry.targetId;
        const tags = [...new Set([...(entry.id ? [] : next[target] || []), ...entry.tags].map(normaliseTag).filter(Boolean))];
        if (!entry.id && tags.length > TAG_MAX_PER_BOOKMARK) tooMany.add(entry);
        else if (tags.length) next[target] = normaliseTagList(tags);
      }
      return next;
    });
    for (const entry of tagged) {
      if (tooMany.has(entry)) { entry.status = 'failed'; entry.error = 'Merged tags exceed the bookmark limit.'; }
      else if (entry.id) entry.status = 'completed';
    }
  } catch (error) {
    const removed = new Set();
    for (const entry of tagged) {
      entry.error = error.message;
      if (!entry.id) { entry.status = 'failed'; continue; }
      try { await removeBookmark(entry.id); entry.status = 'rolled-back'; removed.add(entry.id); forget(entry); }
      catch (rollbackError) { entry.status = 'metadata-failed'; entry.rollbackError = rollbackError.message; }
    }
    for (const entry of entries) {
      if (!removed.has(entry.targetId) || !['skipped', 'merged'].includes(entry.status)) continue;
      entry.status = 'failed';
      entry.error = 'The matching bookmark of this import was removed again.';
    }
  }
}

// `keepFolders` puts each item in the folder named in the file, below the destination;
// otherwise all items go into the destination. See the header for the journal contract.
export async function importBookmarks(items, parentId, {policy='keep',parseOptions={},validateDestination=false,keepFolders=false}={}) {
  if(!['keep','skip','merge'].includes(policy))throw new Error('Invalid duplicate policy.');
  return navigator.locks.request('bookmark-scope-import', async () => {
    if(validateDestination && !(await writableFolders()).some(folder=>folder.id===parentId))throw new Error('Destination is unavailable or managed.');
    // An interrupted import that cannot be checked blocks a new one: its entries stay
    // pending in the journal and are settled by the next successful check.
    try { await reconcileLocked(); }
    catch (error) { throw new Error(`An earlier interrupted import could not be checked, so no new import was started: ${error.message}`); }
    const operation = { id: crypto.randomUUID(), startedAt: Date.now(), status: 'running', parentId, policy, items: [], failed: 0 };
    // What is stored while the import runs: the same operation with a size limit.
    let record = { ...operation, items: [] };
    await saveActive(record);
    let storageFailure = null;
    // IDs made earlier in this run, by address: a check after a cut-off must not
    // take one of them for the bookmark of a repeated address.
    const createdByUrl = new Map();

    // One read of the tree per window of items, not one per item.
    let index = policy === 'keep' ? null : buildUrlIndex(await getBookmarkTree(), parseOptions);
    const folders = keepFolders ? await createFolderResolver(parentId) : null;
    let sinceRefresh = 0;
    async function findExisting(key) {
      if (!index) return null;
      if (sinceRefresh >= IMPORT_INDEX_REFRESH_ITEMS) {
        index = buildUrlIndex(await getBookmarkTree(), parseOptions);
        sinceRefresh = 0;
      }
      const hit = index.get(key);
      if (!hit) return null;
      // A match is confirmed against the browser before it is used.
      const node = await getBookmark(hit.id).catch(() => null);
      if (!node || !node.url || urlIdentity(node.url, parseOptions) !== key) {
        index.delete(key);
        return null;
      }
      return hit;
    }

    for (let start = 0; start < items.length && !storageFailure; start += IMPORT_INTENT_CHUNK) {
      const chunk = items.slice(start, start + IMPORT_INTENT_CHUNK);
      const entries = chunk.map(item => ({ title: item.title || item.url, url: item.url, tags: Array.isArray(item.tags) ? item.tags : [], status: 'pending' }));
      if (folders) {
        // The folder is part of the intent, so a check after a cut-off knows where to look.
        // Items that will be matched need no folder, and none is made for them.
        const planned = new Set();
        for (const [position, entry] of entries.entries()) {
          const key = urlIdentity(entry.url, parseOptions);
          if (!isImportableUrl(entry.url) || (index && (index.has(key) || planned.has(key)))) continue;
          planned.add(key);
          try { entry.parentId = await folders.resolve(importFolders(chunk[position])); }
          catch (error) { entry.folderError = error.message; }
        }
      }
      const earlierIds = [...new Set(chunk.map(item => item.url))].flatMap(url => createdByUrl.get(url) || []);
      try { await saveActive({ ...record, earlierIds, items: [...record.items, ...entries] }); }
      catch (error) {
        // Nothing of this chunk was created, so it is not part of the operation.
        storageFailure = error;
        break;
      }
      operation.items.push(...entries);
      const entrySource = new Map(entries.map((entry, position) => [entry, chunk[position]]));
      const tagged = [];
      for (const entry of entries) {
        sinceRefresh += 1;
        try {
          if (!isImportableUrl(entry.url)) throw new Error('Unsupported import URL.');
          if (entry.folderError) throw new Error(`The folder could not be created: ${entry.folderError}`);
          if(policy!=='keep'){
            const existing=await findExisting(urlIdentity(entry.url,parseOptions));
            if(existing){
              entry.targetId=existing.id;
              if(policy==='merge'){
                if(existing.managed)throw new Error('Matched bookmark is managed.');
                if(entry.tags.length)tagged.push(entry);
              }
              entry.status=policy==='skip'?'skipped':'merged';
              continue;
            }
          }
          const created = await createBookmark({ parentId: entry.parentId || (folders ? await folders.resolve(importFolders(entrySource.get(entry))) : parentId), title: entry.title, url: entry.url });
          entry.id = created.id;
          entry.status = 'created';
          if (index) index.set(urlIdentity(entry.url, parseOptions), { ...created, url: entry.url, managed: false });
          if (entry.tags.length) tagged.push(entry);
          else entry.status = 'completed';
        } catch (error) {
          entry.error = error.message;
          entry.status = 'failed';
        }
      }
      if (tagged.length) await saveChunkTags(entries, tagged, entry => index?.delete(urlIdentity(entry.url, parseOptions)));
      for (const entry of entries) {
        if (PROBLEMS.has(entry.status)) operation.failed++;
        if (entry.id && entry.status !== 'rolled-back') createdByUrl.set(entry.url, [...(createdByUrl.get(entry.url) || []), entry.id]);
      }
      record = compactOperation({ ...record, failed: operation.failed, items: [...record.items, ...entries] }, ACTIVE_RECORD_BUDGET);
    }
    operation.status = storageFailure ? 'interrupted' : operation.failed ? 'partial' : 'completed';
    // The bookmarks exist even when this write fails; only their final status is missing.
    try { await archiveOperation(operation); } catch (error) { storageFailure = storageFailure || error; operation.status = 'interrupted'; }
    return {
      operation,
      foldersCreated: folders?.created || 0,
      created: operation.items.filter(item => item.id && item.status !== 'rolled-back').length,
      failed: operation.failed,
      skipped: operation.items.filter(item=>item.status==='skipped').length,
      merged: operation.items.filter(item=>item.status==='merged').length,
      notAttempted: items.length - operation.items.length,
      storageFailure: storageFailure?.message || ''
    };
  });
}

export function buildImportPreview(items,bookmarks,parseOptions={}) {
  const existing=new Map();for(const node of bookmarks)if(node.url){const key=urlIdentity(node.url,parseOptions);if(!existing.has(key))existing.set(key,node);}
  const seen=new Set();const rows=[],excludedRows=[];let excluded=0,matches=0,repeated=0;
  for(const item of items){
    if(!isImportableUrl(item.url)){excluded++;excludedRows.push({...item});continue;}
    const key=urlIdentity(item.url,parseOptions);const match=existing.get(key),again=seen.has(key);
    if(match)matches++;if(again)repeated++;seen.add(key);
    rows.push({...item,tags:normaliseTagList(item.tags),key,existingId:match?.id||'',repeated:again});
  }return {rows,excludedRows,excluded,matches,repeated,total:items.length};
}
