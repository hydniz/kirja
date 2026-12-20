import { compareHlc } from './hlc';

export interface SyncedRow {
  id: string;
  createdAt: number;
  updatedAt: number;
  hlc: string;
  fieldHlc: Record<string, string> | null;
  deletedAt: number | null;
  serverRev: number;
  [field: string]: unknown;
}

export type MergeStrategy = 'append' | 'row' | 'field';

/** Set by the write layer, never decided field by field. */
const bookkeeping = new Set(['id', 'createdAt', 'updatedAt', 'hlc', 'fieldHlc', 'serverRev']);

/**
 * Merges an incoming copy of a row into the current one. The result does not depend on the order
 * in which copies arrive, so all devices end up with the same row.
 */
export function mergeRows<R extends SyncedRow>(
  current: R | null,
  incoming: R,
  strategy: MergeStrategy,
): R {
  if (!current) return incoming;
  if (strategy === 'field') return mergeFields(current, incoming);
  if (strategy === 'append') return mergeAppendOnly(current, incoming);
  return compareHlc(incoming.hlc, current.hlc) >= 0 ? incoming : current;
}

/** The content never changes after the first write. A delete can be added and stays. */
function mergeAppendOnly<R extends SyncedRow>(current: R, incoming: R): R {
  if (current.deletedAt !== null || incoming.deletedAt === null) return current;
  return {
    ...current,
    deletedAt: incoming.deletedAt,
    updatedAt: incoming.updatedAt,
    hlc: incoming.hlc,
  };
}

function mergeFields<R extends SyncedRow>(current: R, incoming: R): R {
  const merged: SyncedRow = { ...current };
  const clocks: Record<string, string> = {};
  for (const field of new Set([...Object.keys(current), ...Object.keys(incoming)])) {
    if (bookkeeping.has(field)) continue;
    const ours = clockOf(current, field);
    const theirs = clockOf(incoming, field);
    const takeTheirs = field in incoming && compareHlc(theirs, ours) > 0;
    merged[field] = takeTheirs ? incoming[field] : current[field];
    clocks[field] = takeTheirs ? theirs : ours;
  }
  merged.fieldHlc = clocks;
  if (compareHlc(incoming.hlc, current.hlc) > 0) {
    merged.hlc = incoming.hlc;
    merged.updatedAt = incoming.updatedAt;
  }
  return merged as R;
}

function clockOf(row: SyncedRow, field: string): string {
  // A row written before its first merge has no clocks per field yet.
  return row.fieldHlc?.[field] ?? row.hlc;
}

/** Clocks per field after a local write that changed `changed`. */
export function stampFields(
  previous: SyncedRow | null,
  row: Record<string, unknown>,
  changed: Iterable<string>,
  hlc: string,
): Record<string, string> {
  const clocks: Record<string, string> = {};
  for (const field of Object.keys(row)) {
    if (!bookkeeping.has(field)) clocks[field] = previous ? clockOf(previous, field) : hlc;
  }
  for (const field of changed) if (!bookkeeping.has(field)) clocks[field] = hlc;
  return clocks;
}
