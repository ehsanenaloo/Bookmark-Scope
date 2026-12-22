/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */

/*
 * Keeps the browser's bookmark tree for a page that shows the whole library.
 * Reading all of it is slow in a large library, so after a change only the
 * folders that a browser event named are read again. What such a folder holds
 * always comes from the browser, never from the event. The whole tree is read
 * when the change is not known exactly.
 */

import { addBookmarkEventListeners, getBookmarkChildren, getBookmarkSubTree, getBookmarkTree } from '../platform/browser-api.js';

// Above this many changed folders one full read is cheaper.
const DIRTY_LIMIT = 20;

export function createBookmarkTreeReader() {
  let roots = null;
  let byId = new Map();
  let dirty = new Set();
  let reading = Promise.resolve();

  function forget() {
    roots = null;
    byId = new Map();
    dirty = new Set();
  }

  function mark(...folderIds) {
    if (!roots) return;
    for (const id of folderIds) {
      if (id === undefined || id === null) { forget(); return; }
      dirty.add(String(id));
    }
    if (dirty.size > DIRTY_LIMIT) forget();
  }

  function index(node) {
    byId.set(node.id, node);
    for (const child of node.children || []) index(child);
  }

  async function readAll() {
    // A change that arrives during the read marks its folder in the new set.
    dirty = new Set();
    roots = [];
    const tree = await getBookmarkTree();
    if (!roots) return tree;
    byId = new Map();
    tree.forEach(index);
    roots = tree;
    return tree;
  }

  async function readFolder(id) {
    const parent = byId.get(id);
    if (!parent) throw new Error('Unknown bookmark folder.');
    const children = [];
    for (const child of await getBookmarkChildren(id)) {
      if (child.url || child.type === 'separator') { byId.set(child.id, child); children.push(child); continue; }
      const known = byId.get(child.id);
      if (known?.children) {
        // The same object stays, because another changed folder may be this one.
        Object.assign(known, child, { children: known.children });
        children.push(known);
      } else {
        const [added] = await getBookmarkSubTree(child.id);
        index(added);
        children.push(added);
      }
    }
    parent.children = children;
  }

  async function read() {
    if (!roots?.length) return readAll();
    const changed = [...dirty];
    dirty = new Set();
    const tree = roots;
    try {
      // Folders that were added come with their content, so the known ones are read first.
      changed.sort((a, b) => Number(byId.has(b)) - Number(byId.has(a)));
      for (const id of changed) await readFolder(id);
      if (roots === tree) return tree;
    } catch { /* A folder that is gone or not known: read everything. */ }
    forget();
    return readAll();
  }

  addBookmarkEventListeners({
    created: (_id, node) => mark(node?.parentId),
    removed: (_id, info) => mark(info?.parentId),
    moved: (_id, info) => mark(info?.parentId, info?.oldParentId),
    reordered: (id) => mark(id),
    changed: (id) => mark(byId.get(String(id))?.parentId),
    importEnded: forget
  });

  return {
    /** Call after a change made by this page. When its event is not here yet, everything is read. */
    expectChange() {
      if (!dirty.size) forget();
    },
    /** The current tree. Reads run one after another. */
    read() {
      const next = reading.catch(() => {}).then(read);
      reading = next;
      return next;
    }
  };
}
