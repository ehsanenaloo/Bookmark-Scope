/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */

/*
 * Size limits shared by the import and restore journals.
 *
 * Extension storage is limited, and every write stores a whole key again. So the
 * operation in progress has its own small record, and finished operations keep a
 * limited number of entries. `omitted` counts the entries left out, by status, so
 * the totals of an operation stay known.
 */

// Largest size of the entries of one record, in JSON characters.
export const ACTIVE_RECORD_BUDGET = 32 * 1024;
export const COMPLETED_RECORD_BUDGET = 10 * 1024;
export const UNFINISHED_RECORD_BUDGET = 100 * 1024;
export const COMPLETED_RECORD_LIMIT = 20;
export const UNFINISHED_RECORD_LIMIT = 10;

const SETTLED = new Set(['completed', 'created', 'skipped', 'merged']);
const rank = (entry) => entry.status === 'pending' ? 0 : SETTLED.has(entry.status) ? 2 : 1;

/**
 * Returns a copy of the operation whose entries fit the budget, in their original
 * order. Pending entries always stay; entries with a problem go before entries
 * that ended well.
 */
export function compactOperation(operation, budget) {
  const items = operation.items || [];
  const omitted = { ...(operation.omitted || {}) };
  const kept = new Set();
  let used = 0;
  for (const wanted of [0, 1, 2]) {
    let full = false;
    items.forEach((entry, index) => {
      if (rank(entry) !== wanted) return;
      if (!full && wanted > 0) {
        const size = JSON.stringify(entry).length;
        if (used + size > budget) full = true;
        else used += size;
      }
      if (full) omitted[entry.status] = (omitted[entry.status] || 0) + 1;
      else kept.add(index);
    });
  }
  const { omitted: _previous, ...rest } = operation;
  return { ...rest, items: items.filter((_, index) => kept.has(index)), ...(Object.keys(omitted).length ? { omitted } : {}) };
}

/**
 * Limits finished operations: the newest completed ones, and the newest
 * unfinished ones. Unfinished records the user has already saved go first.
 */
export function pruneOperations(operations) {
  const newestFirst = [...operations].sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  const completed = newestFirst.filter((operation) => operation.status === 'completed').slice(0, COMPLETED_RECORD_LIMIT);
  const unfinished = newestFirst.filter((operation) => operation.status !== 'completed')
    .sort((a, b) => Number(Boolean(a.reviewed)) - Number(Boolean(b.reviewed)))
    .slice(0, UNFINISHED_RECORD_LIMIT);
  const keep = new Set([...completed, ...unfinished]);
  return newestFirst.filter((operation) => keep.has(operation))
    .map((operation) => compactOperation(operation, operation.status === 'completed' ? COMPLETED_RECORD_BUDGET : UNFINISHED_RECORD_BUDGET));
}
