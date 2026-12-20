import {
  entityByKey,
  type Entities,
  type EntityKey,
  type NewRow,
  type Row,
} from '@kirja/contracts';
import { stampFields, type SyncedRow } from '@kirja/core';
import { eq, sql } from 'drizzle-orm';
import type { Tx } from '../db/database';
import { tableFor } from '../db/entity-tables';
import { revocations, syncState } from '../db/schema';
import { newId, serverClock } from '../ids';

/** Reserves `count` revisions and returns the one before the first. Serializes all writers. */
export async function reserveRevisions(tx: Tx, count = 1): Promise<number> {
  const [state] = await tx
    .update(syncState)
    .set({ rev: sql`${syncState.rev} + ${count}` })
    .returning({ rev: syncState.rev });
  return state!.rev - count;
}

export async function loadRow(tx: Tx, key: EntityKey, id: string): Promise<SyncedRow | null> {
  const table = tableFor(key);
  const [row] = await tx.select().from(table).where(eq(table.id!, id)).for('update');
  return (row as SyncedRow | undefined) ?? null;
}

/** Writes a row exactly as given, with a new revision. Access has been checked before. */
export async function storeRow(tx: Tx, key: EntityKey, row: SyncedRow): Promise<SyncedRow> {
  const table = tableFor(key);
  const stored = { ...row, serverRev: (await reserveRevisions(tx)) + 1 };
  await tx
    .insert(table)
    .values(stored as never)
    .onConflictDoUpdate({ target: table.id!, set: stored as never });
  return stored;
}

/** For rows the server creates itself, such as the first library of a new user. */
export async function createRow<K extends EntityKey>(
  tx: Tx,
  key: K,
  values: NewRow<Entities[K]>,
): Promise<Row<Entities[K]>> {
  const hlc = serverClock.next();
  const now = Date.now();
  const row: SyncedRow = {
    ...values,
    id: values.id ?? newId(),
    createdAt: now,
    updatedAt: now,
    hlc,
    fieldHlc: null,
    deletedAt: null,
    serverRev: 0,
  };
  if (entityByKey(key).merge === 'field') row.fieldHlc = stampFields(null, row, [], hlc);
  return (await storeRow(tx, key, row)) as unknown as Row<Entities[K]>;
}

/** Changes some fields of a row on behalf of the server. */
export async function updateRow<K extends EntityKey>(
  tx: Tx,
  key: K,
  id: string,
  changes: Partial<NewRow<Entities[K]>> & { deletedAt?: number | null },
): Promise<void> {
  const current = await loadRow(tx, key, id);
  if (!current) return;
  const hlc = serverClock.next();
  const row: SyncedRow = { ...current, ...changes, id, hlc, updatedAt: Date.now() };
  if (entityByKey(key).merge === 'field') {
    row.fieldHlc = stampFields(current, row, Object.keys(changes), hlc);
  }
  await storeRow(tx, key, row);
}

export async function revoke(
  tx: Tx,
  userIds: Iterable<string>,
  scope: 'household' | 'library' | 'recipe',
  scopeId: string,
): Promise<void> {
  const ids = [...userIds];
  if (ids.length === 0) return;
  const base = await reserveRevisions(tx, ids.length);
  await tx
    .insert(revocations)
    .values(ids.map((userId, i) => ({ serverRev: base + i + 1, userId, scope, scopeId })));
}
