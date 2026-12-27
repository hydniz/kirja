import {
  api,
  asksToForget,
  entities,
  entityByKey,
  entityKeys,
  MAX_PUSH_MUTATIONS,
  type EntityKey,
  type Mutation,
  type PullResponse,
  type PushResult,
} from '@kirja/contracts';
import { mergeRows, type SyncedRow } from '@kirja/core';
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import { RequestError, type ApiClient, type FailureCode } from './api-client';
import { groupBy } from '@/lib/group-by';
import { UNSENT, type LocalDatabase, type Writer } from './database';
import type { MediaQueue } from './media-queue';
import { outbox, rejectedChanges } from './schema';
import { tableFor } from './tables';

export interface SyncStatus {
  running: boolean;
  /** Why the last attempt failed, null when it worked. */
  failure: FailureCode | null;
  /** Someone signed out everywhere, so the data has to go from this device too. */
  mustForget: boolean;
}

/** Keeps a request well below the limit of the server, even with very long recipes. */
const MAX_PUSH_CHARS = 2_000_000;
/** A photo can be older than its recipe, but the server has to know the recipe first. */
const parentsFirst = sql.join(
  [
    sql`case ${outbox.entity}`,
    ...entityKeys.map((key, rank) => sql`when ${key} then ${sql.raw(String(rank))}`),
    sql`end`,
  ],
  sql` `,
);
const recipeTree = entityKeys.filter(
  (key) => key !== 'recipes' && ['recipe', 'media'].includes(entityByKey(key).scope),
);

export class SyncEngine {
  private state: SyncStatus = { running: false, failure: null, mustForget: false };
  private readonly listeners = new Set<() => void>();
  private active: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(
    private readonly db: LocalDatabase,
    private readonly api: ApiClient,
    private readonly media: MediaQueue,
  ) {}

  /** Syncs soon. Several calls in a row lead to a single run. */
  request(delayMs = 0): void {
    clearTimeout(this.timer);
    if (!this.stopped) this.timer = setTimeout(() => void this.run(), delayMs);
  }

  /** Syncs a moment after each change, also when it is made during a run. */
  followChanges(delayMs: number, isSignedIn: () => boolean = () => true): () => void {
    return this.db.subscribe(new Set([UNSENT]), () => {
      if (isSignedIn()) this.request(delayMs);
    });
  }

  /** Never rejects, problems are part of the status. */
  run(): Promise<void> {
    if (this.active) {
      this.again = true;
      return this.active;
    }
    this.active = this.runUntilDone();
    return this.active;
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.active;
  }

  readonly status = (): SyncStatus => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private async runUntilDone(): Promise<void> {
    this.setState({ ...this.state, running: true, mustForget: false });
    try {
      do {
        this.again = false;
        // Receiving first tells whether access was lost or the server was restored from a backup.
        await this.pull();
        const pushed = await this.push();
        // Photos need their row on the server first, and their result arrives with a pull.
        const uploaded = await this.media.uploadPending();
        if (pushed || uploaded) await this.pull();
        await this.db.write((tx) => tx.setMeta('lastSyncedAt', this.db.platform.now()));
      } while (this.again && !this.stopped);
      // No waiting between the check above and here, or a call in that gap would be lost.
      this.active = null;
      this.setState({ running: false, failure: null, mustForget: false });
    } catch (error) {
      this.active = null;
      const failure = error instanceof RequestError ? error.code : 'internal';
      if (!(error instanceof RequestError)) console.error('Sync failed', error);
      const mustForget =
        error instanceof RequestError &&
        failure === 'session_expired' &&
        asksToForget(error.details);
      this.setState({ running: false, failure, mustForget });
    }
  }

  /* Sending */

  /** Returns whether anything was sent. */
  private async push(): Promise<boolean> {
    let sentAny = false;
    while (!this.stopped) {
      const batch = await this.nextBatch();
      if (batch.length === 0) break;
      sentAny = true;
      const mutations: Mutation[] = batch.map(({ key, row }) => ({ table: key, row }));
      const { results, serverTime } = await this.api.call(api.push, { body: { mutations } });
      this.db.clock.syncWith(serverTime);
      await this.db.write(async (tx) => {
        for (const [i, result] of results.entries()) {
          const sent = batch[i]!;
          if (result.status === 'accepted') await this.confirm(tx, sent.key, sent.row, result);
          else await this.undo(tx, sent.key, sent.row, result);
        }
      });
    }
    return sentAny;
  }

  private async nextBatch(): Promise<{ key: EntityKey; row: SyncedRow }[]> {
    const entries = await this.db.orm
      .select()
      .from(outbox)
      .orderBy(parentsFirst, asc(outbox.seq))
      .limit(MAX_PUSH_MUTATIONS);
    const rows = new Map<string, SyncedRow>();
    for (const [key, list] of groupBy(entries, (entry) => entry.entity as EntityKey)) {
      const table = tableFor(key);
      const ids = list.map((entry) => entry.rowId);
      const found = await this.db.orm.select().from(table).where(inArray(table.id!, ids));
      for (const row of found as SyncedRow[]) rows.set(`${key}/${row.id}`, row);
    }
    const batch: { key: EntityKey; row: SyncedRow }[] = [];
    let chars = 0;
    for (const { entity, rowId } of entries) {
      const row = rows.get(`${entity}/${rowId}`);
      if (!row) continue;
      chars += JSON.stringify(row).length;
      if (batch.length > 0 && chars > MAX_PUSH_CHARS) break;
      batch.push({ key: entity as EntityKey, row });
    }
    return batch;
  }

  private async confirm(tx: Writer, key: EntityKey, sent: SyncedRow, result: PushResult) {
    // Entries with a newer clock stay: the row was changed again while this was on its way.
    const removed = await tx.orm
      .delete(outbox)
      .where(and(eq(outbox.entity, key), eq(outbox.rowId, sent.id), eq(outbox.hlc, sent.hlc)))
      .returning({ seq: outbox.seq });
    tx.touch('outbox');
    const confirmed = result.row as SyncedRow | null;
    if (!confirmed) return;
    const local = removed.length > 0 ? null : await tx.load(key, sent.id);
    await this.adopt(tx, key, confirmed, local);
  }

  private async undo(tx: Writer, key: EntityKey, sent: SyncedRow, result: PushResult) {
    await tx.forget(key, [sent.id], result.code ?? 'internal');
    if (result.row) await tx.save(key, [result.row as SyncedRow]);
  }

  /** Stores a row of the server. `local` is given when it has changes that were not sent yet. */
  private async adopt(tx: Writer, key: EntityKey, row: SyncedRow, local: SyncedRow | null) {
    this.db.clock.receive(row.hlc);
    const merged = local ? mergeRows(local, row, entityByKey(key).merge) : row;
    await tx.save(key, [{ ...merged, serverRev: row.serverRev }]);
  }

  /* Receiving */

  private async pull(): Promise<void> {
    const before = (await this.db.readMeta('cursor')) ?? 0;
    let cursor = before;
    while (!this.stopped) {
      const page = await this.api.call(api.pull, {
        query: { cursor, epoch: (await this.db.readMeta('epoch')) ?? 0 },
      });
      this.db.clock.syncWith(page.serverTime);
      await this.db.write(async (tx) => {
        for (const { scope, id } of page.revoked) await forgetScope(tx, scope, id);
        await this.applyChanges(tx, page.changes);
        await tx.setMeta('cursor', page.cursor);
        await tx.setMeta('epoch', page.epoch);
      });
      cursor = page.cursor;
      if (!page.more) break;
    }
    if (cursor < before) await this.resendNewerThan(cursor);
  }

  private async applyChanges(tx: Writer, changes: PullResponse['changes']): Promise<void> {
    // A newer server may know tables this version does not.
    const known = changes.filter((change) => change.table in entities);
    for (const [key, list] of groupBy(known, (change) => change.table)) {
      const rows = list.map((change) => change.row as SyncedRow);
      const pending = new Set(
        (await tx.orm.select({ id: outbox.rowId }).from(outbox).where(eq(outbox.entity, key))).map(
          (entry) => entry.id,
        ),
      );
      for (const row of rows) this.db.clock.receive(row.hlc);
      await tx.save(
        key,
        rows.filter((row) => !pending.has(row.id)),
      );
      for (const row of rows.filter((candidate) => pending.has(candidate.id))) {
        await this.adopt(tx, key, row, await tx.load(key, row.id));
      }
    }
  }

  /** The server was restored from a backup. This device still has what got lost there. */
  private async resendNewerThan(revision: number): Promise<void> {
    await this.db.write(async (tx) => {
      for (const key of entityKeys) {
        const table = tableFor(key);
        const lost = entityByKey(key).serverManaged
          ? []
          : await tx.orm
              .select({ id: table.id!, hlc: table.hlc! })
              .from(table)
              .where(gt(table.serverRev!, revision));
        for (const row of lost) await tx.enqueue(key, row as { id: string; hlc: string });
      }
    });
  }

  private setState(next: SyncStatus): void {
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}

/** Removes everything that belongs to a household, library or recipe the user lost access to. */
async function forgetScope(
  tx: Writer,
  scope: PullResponse['revoked'][number]['scope'],
  id: string,
): Promise<void> {
  const idsWhere = async (key: EntityKey, field: string, values: string[]): Promise<string[]> => {
    const table = tableFor(key);
    const rows = await tx.orm
      .select({ id: table.id! })
      .from(table)
      .where(inArray(table[field]!, values));
    return rows.map((row) => String(row.id));
  };
  const forget = (key: EntityKey, ids: string[]) => tx.forget(key, ids, 'forbidden');
  const forgetRecipes = async (recipeIds: string[]) => {
    for (const key of recipeTree) await forget(key, await idsWhere(key, 'recipeId', recipeIds));
    await forget('recipes', recipeIds);
  };
  const forgetLibraries = async (libraryIds: string[]) => {
    await forgetRecipes(await idsWhere('recipes', 'libraryId', libraryIds));
    await forget('libraries', libraryIds);
  };

  if (scope === 'recipe') return forgetRecipes([id]);
  if (scope === 'library') return forgetLibraries([id]);
  await forgetLibraries(await idsWhere('libraries', 'householdId', [id]));
  for (const key of entityKeys) {
    const { scope: entityScope } = entityByKey(key);
    if (key === 'households' || !['household', 'category'].includes(entityScope)) continue;
    await forget(key, await idsWhere(key, 'householdId', [id]));
  }
  await forget('households', [id]);
}

/** How many changes the server refused and nobody has looked at. */
export async function countRejected(orm: LocalDatabase['orm']): Promise<number> {
  const [row] = await orm.select({ count: sql<number>`count(*)` }).from(rejectedChanges);
  return Number(row?.count ?? 0);
}

/** How many changes still wait to be sent. */
export async function countPending(orm: LocalDatabase['orm']): Promise<number> {
  const [row] = await orm.select({ count: sql<number>`count(*)` }).from(outbox);
  return Number(row?.count ?? 0);
}
