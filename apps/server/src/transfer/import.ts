import { createHash } from 'node:crypto';
import {
  entityByKey,
  entityKeys,
  exportDataSchema,
  type EntityKey,
  type ImportResult,
  type Mutation,
} from '@kirja/contracts';
import { stampFields, type SyncedRow } from '@kirja/core';
import { and, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../db/database';
import { tableFor } from '../db/entity-tables';
import { ApiError } from '../errors';
import { serverClock } from '../ids';
import { storePhoto } from '../media/store-photo';
import type { MediaStorage } from '../media/storage';
import { isMember, loadAccess, visibleRows, type Access } from '../policy';
import { push } from '../sync/push';
import type { ZipContents } from './zip';

type AnyRow = Record<string, unknown> & { id: string };

/** Accounts, memberships and settings belong to the server the export comes from. */
const imported = entityKeys.filter(
  (key) => !['households', 'householdMembers', 'userSettings', 'timers', 'menus'].includes(key),
);
const BATCH = 100;
const MAX_DATA_BYTES = 256 * 1024 * 1024;
const PHOTO = /^media\/([0-9a-f-]{36})\.jpg$/;

interface ImportDeps {
  db: Db;
  storage: MediaStorage;
}

/**
 * Adds what an export holds and is missing here. Nothing that exists is changed, so the same file
 * can be read twice. All rows go through the same checks as changes from a device.
 */
export async function importExport(
  deps: ImportDeps,
  userId: string,
  householdId: string,
  zip: ZipContents,
  maxPhotoBytes: number,
): Promise<ImportResult> {
  const { db } = deps;
  const access = await loadAccess(db, userId);
  if (!isMember(access, householdId)) throw new ApiError('forbidden', 'Not a member');
  const { tables, author } = await readData(zip);

  const ids = new Map<string, string>([[author, userId]]);
  for (const { id } of tables.get('households') ?? []) {
    ids.set(id, isMember(access, id) ? id : householdId);
  }
  const fresh = new Map<EntityKey, AnyRow[]>();
  let existing = 0;
  for (const key of imported) {
    const added = await resolveIds(db, access, key, tables.get(key) ?? [], ids, author);
    existing += (tables.get(key)?.length ?? 0) - added.length;
    fresh.set(key, added);
  }

  const result: ImportResult = { recipes: 0, photos: 0, entries: 0, existing, failed: 0 };
  for (const key of imported) {
    const rows = fresh.get(key)!.map((row) => prepare(key, row, ids, userId));
    for (let start = 0; start < rows.length; start += BATCH) {
      const mutations = rows
        .slice(start, start + BATCH)
        .map((row): Mutation => ({ table: key, row }));
      const accepted = (await push(db, userId, mutations)).filter(
        ({ status }) => status === 'accepted',
      ).length;
      result.entries += accepted;
      result.failed += mutations.length - accepted;
      if (key === 'recipes') result.recipes += accepted;
    }
  }

  const photos = new Set(fresh.get('media')!.map(({ id }) => id));
  for (const name of zip.names) {
    const id = PHOTO.exec(name)?.[1];
    if (!id || !photos.has(id)) continue;
    try {
      const data = await zip.read(name, maxPhotoBytes);
      if (await storePhoto(deps, userId, ids.get(id)!, data)) result.photos += 1;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      result.failed += 1;
    }
  }
  return result;
}

async function readData(zip: ZipContents) {
  const invalid = () => new ApiError('validation_failed', 'Not an export of Kirja');
  if (!zip.names.includes('data.json')) throw invalid();
  const text = Buffer.from(await zip.read('data.json', MAX_DATA_BYTES)).toString('utf8');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw invalid();
  }
  const parsed = exportDataSchema.safeParse(json);
  if (!parsed.success) throw invalid();
  const tables = new Map<EntityKey, AnyRow[]>();
  for (const key of entityKeys) {
    const rows = (parsed.data.tables[key] ?? []).filter(
      (row): row is AnyRow => typeof row.id === 'string' && !row.deletedAt,
    );
    tables.set(key, rows);
  }
  return { tables, author: parsed.data.userId };
}

/** Notes in `ids` where every row ends up and returns the rows that have to be added. */
async function resolveIds(
  db: Db,
  access: Access,
  key: EntityKey,
  rows: readonly AnyRow[],
  ids: Map<string, string>,
  author: string,
): Promise<AnyRow[]> {
  const twinOf = await findTwins(db, access, key, ids, author);
  let open = rows.map((row) => ({ row, id: startId(key, row, ids) }));
  const added: AnyRow[] = [];
  while (open.length > 0) {
    const states = await stateOf(
      db,
      access,
      key,
      open.map(({ id }) => id),
    );
    const next: typeof open = [];
    for (const { row, id } of open) {
      const state = states.get(id);
      const twin = state === 'here' ? undefined : twinOf(row);
      if (state === 'here' || twin) ids.set(row.id, twin ?? id);
      else if (state === undefined) {
        ids.set(row.id, id);
        added.push(row);
      } else {
        // Deleted here, or it belongs to someone else on this server.
        next.push({ row, id: derivedId(id, access.userId) });
      }
    }
    open = next;
  }
  return added;
}

/** Something that moves to another parent becomes a new row, always with the same id. */
function startId(key: EntityKey, row: AnyRow, ids: ReadonlyMap<string, string>): string {
  const moved = Object.entries(entityByKey(key).fields).flatMap(([name, { references }]) => {
    // The recipe of a photo or a bookmark is not a reference in the database.
    const isLoose = name === 'recipeId' && ['media', 'bookmarks'].includes(key);
    if (!references && !isLoose) return [];
    const value = row[name];
    const target = typeof value === 'string' ? ids.get(value) : undefined;
    return target && target !== value ? [target] : [];
  });
  return moved.length > 0 ? derivedId(row.id, moved.join()) : row.id;
}

/** A UUID that only depends on its input (version 8, RFC 9562). */
export function derivedId(id: string, salt: string): string {
  const bytes = createHash('sha256').update(`${id}:${salt}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

async function stateOf(db: Db, access: Access, key: EntityKey, wanted: readonly string[]) {
  const table = tableFor(key);
  const states = new Map<string, 'here' | 'taken'>();
  for (let start = 0; start < wanted.length; start += 500) {
    const isWanted = inArray(table.id!, wanted.slice(start, start + 500));
    const all = await db.select({ id: table.id! }).from(table).where(isWanted);
    for (const { id } of all) states.set(String(id), 'taken');
    const visible = await db
      .select({ id: table.id! })
      .from(table)
      .where(and(isWanted, isNull(table.deletedAt!), visibleRows(key, access)));
    for (const { id } of visible) states.set(String(id), 'here');
  }
  return states;
}

/**
 * Every account starts with libraries, a taster and a shopping list of its own. Things with the
 * same meaning are used instead of adding them a second time.
 */
async function findTwins(
  db: Db,
  access: Access,
  key: EntityKey,
  ids: ReadonlyMap<string, string>,
  author: string,
): Promise<(row: AnyRow) => string | undefined> {
  const mapped = (value: unknown) => ids.get(String(value)) ?? value;
  const lower = (value: unknown) => String(value).trim().toLowerCase();
  const meanings: Partial<Record<EntityKey, (row: AnyRow, isOurs: boolean) => unknown[] | null>> = {
    libraries: (row) =>
      row.kind === 'collection'
        ? null
        : [row.kind, mapped(row.ownerUserId ?? row.householdId), lower(row.name)],
    tasters: (row, isOurs) =>
      row.linkedUserId === (isOurs ? access.userId : author)
        ? [mapped(row.householdId), 'me']
        : [mapped(row.householdId), lower(row.name)],
    categories: (row) => [mapped(row.householdId), row.facet, row.key],
    ingredients: (row) => {
      const { de, en } = row.names as { de: string | null; en: string | null };
      return [mapped(row.householdId), row.baseKey ?? [lower(de), lower(en)]];
    },
    stores: (row) => [mapped(row.householdId), lower(row.name)],
    shoppingLists: (row) => (row.isMain ? [mapped(row.householdId)] : null),
  };
  const meaningOf = meanings[key];
  if (!meaningOf) return () => undefined;
  const table = tableFor(key);
  const ours = (await db
    .select()
    .from(table)
    .where(and(isNull(table.deletedAt!), visibleRows(key, access)))) as AnyRow[];
  const known = new Map<string, string>();
  for (const row of ours) {
    const meaning = meaningOf(row, true);
    if (meaning) known.set(JSON.stringify(meaning), row.id);
  }
  return (row) => {
    const meaning = safely(() => meaningOf(row, false));
    return meaning ? known.get(JSON.stringify(meaning)) : undefined;
  };
}

/** Rows of a file can have any shape. The checks before writing reject the broken ones. */
function safely<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}

/** The row as this user would have written it now, with all links pointing to the right place. */
function prepare(
  key: EntityKey,
  row: AnyRow,
  ids: ReadonlyMap<string, string>,
  userId: string,
): Record<string, unknown> {
  const entity = entityByKey(key);
  const next = relink(row, ids) as SyncedRow;
  for (const [name, { references, nullable }] of Object.entries(entity.fields)) {
    if (references !== 'users' || next[name] === userId || next[name] === null) continue;
    // Accounts of other people do not exist here or did not agree to this.
    const isAuthor = ['createdByUserId', 'ownerUserId', 'userId'].includes(name);
    next[name] = nullable && !isAuthor ? null : userId;
  }
  if ('createdByUserId' in entity.fields) next.createdByUserId = userId;
  if (key === 'media') Object.assign(next, { uploadedAt: null, copiedFromMediaId: null });
  const hlc = serverClock.next();
  Object.assign(next, { hlc, fieldHlc: null, deletedAt: null, serverRev: 0 });
  if (entity.merge === 'field') next.fieldHlc = stampFields(null, next, [], hlc);
  return next;
}

/** Replaces ids everywhere, also inside of steps, sources and lists. */
function relink(value: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') return ids.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => relink(item, ids));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => [ids.get(name) ?? name, relink(item, ids)]),
  );
}
