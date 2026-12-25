import {
  entityByKey,
  rowSchema,
  type EntityKey,
  type Mutation,
  type PushResult,
} from '@kirja/contracts';
import { MAX_CLOCK_DRIFT_MS, mergeRows, parseHlc, type SyncedRow } from '@kirja/core';
import { eq, sql } from 'drizzle-orm';
import type { Db, Tx } from '../db/database';
import { tableFor } from '../db/entity-tables';
import { mediaFiles } from '../db/schema';
import { ApiError } from '../errors';
import { serverClock } from '../ids';
import {
  audienceOf,
  canSee,
  loadAccess,
  recipeTreeKeys,
  requireWrite,
  type Access,
} from '../policy';
import { loadRow, reserveRevisions, revoke, storeRow } from './store';

/** Known only to the server, whatever a device sends. */
const serverOwnedMediaFields = ['uploadedAt', 'width', 'height', 'blurhash'] as const;

export async function push(db: Db, userId: string, mutations: Mutation[]): Promise<PushResult[]> {
  return db.transaction(async (tx) => {
    const access = await loadAccess(tx, userId);
    const results: PushResult[] = [];
    for (const { table: key, row } of mutations) {
      results.push(await applyMutation(tx, access, key, row));
    }
    return results;
  });
}

async function applyMutation(
  tx: Tx,
  access: Access,
  key: EntityKey,
  raw: Record<string, unknown>,
): Promise<PushResult> {
  const id = typeof raw.id === 'string' ? raw.id : '';
  try {
    // A nested transaction is a savepoint: one bad row must not undo the rest of the batch.
    const row = await tx.transaction((inner) => writeRow(inner, access, key, raw));
    return { id, status: 'accepted', row };
  } catch (error) {
    const code = rejectionCode(error);
    if (!code) throw error;
    const current = id && (await canSee(tx, access, key, id)) ? await loadRow(tx, key, id) : null;
    return { id, status: 'rejected', code, row: current };
  }
}

function rejectionCode(error: unknown): PushResult['code'] | null {
  if (error instanceof ApiError) return error.code;
  // Class 23 are violated constraints, for example a link to a row that does not exist.
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const sqlState = (cause as { code?: unknown }).code;
  return typeof sqlState === 'string' && sqlState.startsWith('23') ? 'conflict' : null;
}

async function writeRow(
  tx: Tx,
  access: Access,
  key: EntityKey,
  raw: Record<string, unknown>,
): Promise<SyncedRow> {
  const parsed = rowSchema(entityByKey(key)).safeParse(raw);
  if (!parsed.success) {
    throw new ApiError('validation_failed', `Invalid row for ${key}`);
  }
  const incoming = withSaneClock(parsed.data as SyncedRow);
  const current = await loadRow(tx, key, incoming.id);
  // An older app does not know every field. What it leaves out stays as it is.
  for (const field of Object.keys(incoming)) {
    if (current && !(field in raw)) incoming[field] = current[field];
  }
  if (key === 'media') {
    for (const field of serverOwnedMediaFields) incoming[field] = current?.[field] ?? null;
  }
  await requireWrite(tx, access, key, current, incoming);

  const merged = mergeRows(current, incoming, entityByKey(key).merge);
  serverClock.receive(incoming.hlc);
  if (merged === current) return current;

  const stored = await storeRow(tx, key, merged);
  if (key === 'recipes' && current && current.libraryId !== stored.libraryId) {
    await recipeMoved(tx, stored.id, String(current.libraryId), String(stored.libraryId));
  }
  if (key === 'media' && !current && stored.copiedFromMediaId) {
    return linkCopiedFile(tx, stored);
  }
  return stored;
}

/** Stamps from a device with a wrong clock would win forever, so they are replaced. */
function withSaneClock(row: SyncedRow): SyncedRow {
  const limit = Date.now() + MAX_CLOCK_DRIFT_MS;
  const isSane = (stamp: string) => (parseHlc(stamp)?.time ?? Infinity) <= limit;
  const stamps = [row.hlc, ...Object.values(row.fieldHlc ?? {})];
  if (stamps.every(isSane)) return row;
  const now = serverClock.next();
  return {
    ...row,
    hlc: isSane(row.hlc) ? row.hlc : now,
    updatedAt: Math.min(row.updatedAt, Date.now()),
    fieldHlc:
      row.fieldHlc &&
      Object.fromEntries(
        Object.entries(row.fieldHlc).map(([field, stamp]) => [field, isSane(stamp) ? stamp : now]),
      ),
  };
}

/** People who can see the recipe from now on need all of it, the others must forget it. */
async function recipeMoved(tx: Tx, recipeId: string, from: string, to: string): Promise<void> {
  const [before, after] = [await audienceOf(tx, from), await audienceOf(tx, to)];
  if (before && after) {
    await revoke(
      tx,
      [...before].filter((id) => !after.has(id)),
      'recipe',
      recipeId,
    );
  }
  for (const key of recipeTreeKeys) {
    const table = tableFor(key);
    const rows = await tx
      .select({ id: table.id! })
      .from(table)
      .where(eq(table.recipeId!, recipeId));
    if (rows.length === 0) continue;
    const base = await reserveRevisions(tx, rows.length);
    await tx.execute(sql`
      update ${table} set server_rev = ${base} + numbered.position
      from (
        select id, row_number() over (order by server_rev) as position
        from ${table} where recipe_id = ${recipeId}
      ) as numbered
      where ${table}.id = numbered.id
    `);
  }
}

async function linkCopiedFile(tx: Tx, copy: SyncedRow): Promise<SyncedRow> {
  const sourceId = String(copy.copiedFromMediaId);
  const [file] = await tx.select().from(mediaFiles).where(eq(mediaFiles.mediaId, sourceId));
  if (!file) return copy;
  await tx.insert(mediaFiles).values({ mediaId: copy.id, fileKey: file.fileKey });
  const source = (await loadRow(tx, 'media', sourceId))!;
  const known = Object.fromEntries(serverOwnedMediaFields.map((field) => [field, source[field]]));
  return storeRow(tx, 'media', { ...copy, ...known });
}
