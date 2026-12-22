/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */
import { createBookmark, getBookmarkTree, getManifest, removeBookmark } from '../platform/browser-api.js';
import { STORAGE_KEYS } from '../core/constants.js';
import { loadTagsMap, normaliseTagList, updateTagsMap } from './tag-service.js';
import { getLocalStorage, setLocalStorage, withStorageLock } from './storage-service.js';
import { ACTIVE_RECORD_BUDGET, compactOperation, pruneOperations } from './recovery-journal.js';
import { writableFolders } from './maintenance-preview-service.js';

export async function createSnapshot() {
  const [tree,tags]=await Promise.all([getBookmarkTree(),loadTagsMap()]);
  // Firefox separators (type 'separator', url "data:") are layout markers, not bookmarks or folders; the snapshot omits them.
  const keep=nodes=>(nodes||[]).filter(node=>node.type!=='separator');
  const copy=node=>({sourceId:String(node.id),title:String(node.title||''),dateAdded:Number(node.dateAdded||0),...(node.url ? {type:'bookmark',url:node.url,tags:tags[node.id]||[]} : {type:'folder',children:keep(node.children).map(copy)})});
  return {format:'bookmark-scope-snapshot',version:1,createdAt:new Date().toISOString(),extensionVersion:getManifest().version,roots:keep(tree[0]?.children).map(copy)};
}
export const SNAPSHOT_MAX_BYTES=10*1024*1024;
const byteLength=text=>new TextEncoder().encode(text).length;

/**
 * Text of a snapshot file and the reason why it could not be restored, if any.
 * The text is indented only when it still fits the size a restore accepts.
 */
export function serializeSnapshot(snapshot) {
  const indented=JSON.stringify(snapshot,null,2);
  const text=byteLength(indented)<=SNAPSHOT_MAX_BYTES?indented:JSON.stringify(snapshot);
  try{validateSnapshot(snapshot);return {text,problem:''};}catch(error){return {text,problem:error.message};}
}
export function validateSnapshot(value) {
  if(value?.format!=='bookmark-scope-snapshot' || value.version!==1 || !Array.isArray(value.roots))throw new Error('Unsupported snapshot format/version.');
  if(typeof value.createdAt!=='string' || Number.isNaN(Date.parse(value.createdAt)) || byteLength(JSON.stringify(value))>SNAPSHOT_MAX_BYTES)throw new Error('Invalid timestamp or oversized snapshot.');
  const ids=new Set();let bookmarks=0,folders=0;const excluded=[];
  function visit(nodes,depth){
    if(depth>100)throw new Error('Snapshot exceeds maximum folder depth.');
    for(const node of nodes){
      if(!node || typeof node.sourceId!=='string' || !node.sourceId || ids.has(node.sourceId) || typeof node.title!=='string' || node.title.length>10000)throw new Error('Invalid or duplicate snapshot node.');
      ids.add(node.sourceId);if(ids.size>50000)throw new Error('Snapshot exceeds 50,000 nodes.');
      if(node.type==='folder') {if(!Array.isArray(node.children))throw new Error('Invalid folder.');folders++;visit(node.children,depth+1);}
      else if(node.type==='bookmark'){
        if(typeof node.url!=='string' || !Array.isArray(node.tags) || node.tags.length>20 || node.tags.some(tag=>typeof tag!=='string') || normaliseTagList(node.tags).length!==new Set(node.tags).size)throw new Error('Invalid bookmark metadata.');
        try{if(!['http:','https:'].includes(new URL(node.url).protocol))throw Error();bookmarks++;}catch{excluded.push(node.sourceId);}
      }else throw new Error('Invalid node type.');
    }
  }visit(value.roots,0);return {bookmarks,folders,excluded,total:ids.size};
}
// Nodes are created in chunks. The nodes of a chunk are saved as "pending" before
// the first one is created, together with the results of the chunk before it.
export const RESTORE_INTENT_CHUNK = 25;

/** Newest first. The restore in progress, or one that was cut off, comes first. */
export async function loadRestoreJournal() {
  const stored = await getLocalStorage([STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL, STORAGE_KEYS.SNAPSHOT_RESTORE_ACTIVE]);
  const journal = stored[STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL] || [];
  const active = stored[STORAGE_KEYS.SNAPSHOT_RESTORE_ACTIVE];
  return active ? [active, ...journal.filter(item => item.id !== active.id)] : journal;
}
async function saveActive(record) {
  await withStorageLock(() => setLocalStorage({ [STORAGE_KEYS.SNAPSHOT_RESTORE_ACTIVE]: record }));
}
async function archiveOperation(operation) {
  await withStorageLock(async () => {
    const journal = (await loadRestoreJournal()).filter(item => item.id !== operation.id);
    await setLocalStorage({ [STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL]: pruneOperations([operation, ...journal]), [STORAGE_KEYS.SNAPSHOT_RESTORE_ACTIVE]: null });
  });
}
// Runs inside the restore lock, so a record that still says "running" was cut off.
// Its pending nodes may or may not exist; the container folder shows which.
async function settleCutOff() {
  const running = (await loadRestoreJournal()).filter(item => item.status === 'running');
  for (const operation of running) await archiveOperation({ ...operation, status: 'interrupted' });
}

/** Closes a restore that was cut off and applies the size limits to older records. */
export async function trimRestoreJournal() {
  await navigator.locks.request('bookmark-scope-restore', { ifAvailable: true }, async lock => {
    if (!lock) return;
    await settleCutOff();
    await withStorageLock(async () => {
      const before = await loadRestoreJournal();
      const after = pruneOperations(before);
      if (JSON.stringify(after) !== JSON.stringify(before)) await setLocalStorage({ [STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL]: after });
    });
  });
}
export async function deleteRestoreRecords(ids) {
  await withStorageLock(async () => {
    const stored = await getLocalStorage([STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL]);
    await setLocalStorage({ [STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL]: (stored[STORAGE_KEYS.SNAPSHOT_RESTORE_JOURNAL] || []).filter(item => item.status === 'running' || !ids.includes(item.id)) });
  });
}

// Parents come before their children, siblings keep their order.
function restorePlan(roots, excluded) {
  const plan = [];
  const visit = (nodes, parentSourceId) => {
    for (const node of nodes) {
      if (excluded.has(node.sourceId)) continue;
      plan.push({ node, parentSourceId });
      if (node.type === 'folder') visit(node.children, node.sourceId);
    }
  };
  visit(roots, null);
  return plan;
}

// One write for the tags of a chunk. If it fails, the bookmarks it was for are removed again.
async function saveChunkTags(tagged, mapping) {
  if (!tagged.length) return;
  try {
    await updateTagsMap(map => {
      const next = { ...map };
      for (const { node, entry } of tagged) next[entry.id] = normaliseTagList(node.tags);
      return next;
    });
    for (const { entry } of tagged) entry.status = 'completed';
  } catch (error) {
    for (const { node, entry } of tagged) {
      entry.error = error.message;
      try { await removeBookmark(entry.id); entry.status = 'rolled-back'; delete mapping[node.sourceId]; }
      catch (rollbackError) { entry.status = 'metadata-failed'; entry.rollbackError = rollbackError.message; }
    }
  }
}

export async function restoreSnapshot(snapshot,parentId) {
  snapshot=structuredClone(snapshot);
  const preview=validateSnapshot(snapshot);
  return navigator.locks.request('bookmark-scope-restore',async()=>{
    if(!(await writableFolders()).some(folder=>folder.id===parentId))throw new Error('Destination is unavailable or managed.');
    await settleCutOff();
    const operation={id:crypto.randomUUID(),startedAt:Date.now(),status:'running',items:[],excludedCount:preview.excluded.length,failed:0};
    let record={...operation,items:[]};
    await saveActive(record);
    const mapping=Object.create(null);let storageError='';
    try{
      const container=await createBookmark({parentId,title:'Bookmark Scope snapshot '+snapshot.createdAt?.slice(0,10)});
      operation.containerId=record.containerId=container.id;
      const plan=restorePlan(snapshot.roots,new Set(preview.excluded));
      const parentOf=step=>step.parentSourceId===null?container.id:mapping[step.parentSourceId];
      let position=0;
      while(position<plan.length){
        // `planned` holds nodes of this chunk that may still become parents.
        const chunk=[],planned=new Set();
        for(;position<plan.length && chunk.length<RESTORE_INTENT_CHUNK;position++){
          const step=plan[position];
          // Children of a folder that was not created are not attempted.
          if(!parentOf(step) && !planned.has(step.parentSourceId))continue;
          planned.add(step.node.sourceId);
          chunk.push({...step,entry:{sourceId:step.node.sourceId,type:step.node.type,status:'pending'}});
        }
        if(!chunk.length)break;
        await saveActive({...record,items:[...record.items,...chunk.map(step=>step.entry)]});
        const done=[],tagged=[];
        for(const step of chunk){
          const {node,entry}=step,parent=parentOf(step);
          if(!parent)continue;
          done.push(entry);
          try{
            const created=await createBookmark({parentId:parent,title:node.title,...(node.type==='bookmark'?{url:node.url}:{})});
            entry.id=created.id;mapping[node.sourceId]=created.id;
            if(node.type==='bookmark' && node.tags.length){entry.status='created';tagged.push(step);}
            else entry.status='completed';
          }catch(error){entry.error=error.message;entry.status='failed';}
        }
        await saveChunkTags(tagged,mapping);
        operation.items.push(...done);
        operation.failed+=done.filter(entry=>entry.status!=='completed').length;
        record=compactOperation({...record,failed:operation.failed,items:[...record.items,...done]},ACTIVE_RECORD_BUDGET);
      }
    }catch(error){storageError=error.message;}
    operation.status=storageError?'interrupted':operation.failed?'partial':'completed';
    try{await archiveOperation(operation);}catch(error){storageError ||= error.message;operation.status='interrupted';}
    return {operation,mapping,created:operation.items.filter(item=>item.id && item.status!=='rolled-back').length,failed:operation.failed,excluded:preview.excluded.length,storageError,notAttempted:preview.total-preview.excluded.length-operation.items.length};
  });
}
