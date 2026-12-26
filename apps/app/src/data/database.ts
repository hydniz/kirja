import {
  entityByKey,
  entityKeys,
  type Entities,
  type EntityKey,
  type NewRow,
  type Row,
} from '@kirja/contracts';
import { HybridClock, stampFields, type SyncedRow } from '@kirja/core';
import { and, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy';
import type { SqlDriver, SqlValue } from './driver';
import { migrations } from './migrations.generated';
import { localMedia, meta, outbox, rejectedChanges } from './schema';
import { tableFor } from './tables';

export type Orm = SqliteRemoteDatabase;
export interface Platform {
  now(): number;
  newId(): string;
  /** 12 random characters that tell this device apart in clock stamps. */
  newNodeId(): string;
}

/** Typed keys of the `meta` table. */
export interface MetaValues {
  nodeId: string;
  clock: string;
  cursor: number;
  epoch: number;
  lastSyncedAt: number;
  user: { id: string; email: string; displayName: string; isAdmin: boolean };
  /** The setup after signing in was finished or skipped. */
  setupDone: boolean;
}

/** Not a table: announces new changes to send. The outbox also changes when sent ones leave it. */
export const UNSENT = 'unsent';

/** SQLite allows 32766 parameters per statement, recipes have fewer than 40 columns. */
const ROWS_PER_INSERT = 200;

function createOrm(driver: SqlDriver, onQuery?: (sql: string) => void): Orm {
  return drizzle(async (query, params, method) => {
    onQuery?.(query);
    if (method === 'run') {
      await driver.run(query, params as SqlValue[]);
      return { rows: [] };
    }
    const rows = await driver.all(query, params as SqlValue[]);
    // For a single row drizzle expects the row itself, or nothing.
    return { rows: method === 'get' ? (rows[0] as unknown[]) : rows };
  });
}

export class LocalDatabase {
  readonly orm: Orm;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly listeners = new Map<() => void, ReadonlySet<string>>();

  private constructor(
    private readonly driver: SqlDriver,
    readonly platform: Platform,
    readonly clock: HybridClock,
  ) {
    this.orm = createOrm(driver);
  }

  static async open(driver: SqlDriver, platform: Platform): Promise<LocalDatabase> {
    const isUpgrade = await migrate(driver);
    const orm = createOrm(driver);
    let nodeId = await readMeta(orm, 'nodeId');
    if (!nodeId) {
      nodeId = platform.newNodeId();
      await writeMeta(orm, 'nodeId', nodeId);
    }
    // Columns or tables this version did not know before have to be fetched once more.
    if (isUpgrade) await writeMeta(orm, 'cursor', 0);
    const clock = new HybridClock(nodeId, platform.now, await readMeta(orm, 'clock'));
    return new LocalDatabase(driver, platform, clock);
  }

  /** Runs changes in one transaction and tells the screens that show those tables. */
  write<T>(task: (tx: Writer) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const changed = new Set<string>();
      const result = await this.orm.transaction(async (tx) => {
        const value = await task(new Writer(tx as unknown as Orm, this, changed));
        if (changed.has('outbox')) await writeMeta(tx as unknown as Orm, 'clock', this.lastStamp);
        return value;
      });
      this.emit(changed);
      return result;
    });
    this.queue = run.catch((error: unknown) => {
      console.error('Could not save', error);
      this.setUnsaved(true);
    });
    return run;
  }

  /* Whether a change could not be stored, for example because the disk is full. */

  private unsaved = false;
  private readonly unsavedListeners = new Set<() => void>();
  readonly hasUnsaved = (): boolean => this.unsaved;
  readonly subscribeUnsaved = (listener: () => void): (() => void) => {
    this.unsavedListeners.add(listener);
    return () => this.unsavedListeners.delete(listener);
  };
  readonly setUnsaved = (unsaved: boolean): void => {
    if (this.unsaved === unsaved) return;
    this.unsaved = unsaved;
    for (const listener of this.unsavedListeners) listener();
  };

  private lastStamp = '';
  nextStamp(): string {
    this.lastStamp = this.clock.next();
    return this.lastStamp;
  }

  subscribe(tableNames: ReadonlySet<string>, listener: () => void): () => void {
    this.listeners.set(listener, tableNames);
    return () => this.listeners.delete(listener);
  }

  /** Runs a query now and again whenever one of the tables it reads has changed. */
  watch<T>(query: (orm: Orm) => Promise<T>, onResult: (result: T) => void): () => void {
    const read = new Set<string>();
    const orm = createOrm(this.driver, (text) => {
      for (const [, name] of text.matchAll(/(?:from|join) "(\w+)"/g)) read.add(name!);
    });
    let stopped = false;
    let running = false;
    let outdated = false;
    const load = async () => {
      // `read` fills before the first answer, so changes during a query are noticed as well.
      outdated = true;
      if (running) return;
      running = true;
      try {
        while (outdated && !stopped) {
          outdated = false;
          const result = await query(orm);
          if (!stopped && !outdated) onResult(result);
        }
      } finally {
        running = false;
      }
    };
    const unsubscribe = this.subscribe(read, () => void load());
    void load();
    return () => {
      stopped = true;
      unsubscribe();
    };
  }

  readMeta<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | null> {
    return readMeta(this.orm, key);
  }

  /** Forgets everything of the signed-in user. The node id stays, it belongs to the device. */
  wipe(): Promise<void> {
    return this.write(async (tx) => {
      for (const key of entityKeys) {
        await tx.orm.delete(tableFor(key));
        tx.touch(entityByKey(key).name);
      }
      await tx.orm.delete(outbox);
      await tx.orm.delete(rejectedChanges);
      await tx.orm.delete(localMedia);
      await tx.orm.delete(meta).where(sql`${meta.key} not in ('nodeId', 'clock')`);
      for (const name of ['rejected_changes', 'local_media', 'meta']) tx.touch(name);
    });
  }

  async close(): Promise<void> {
    await this.queue;
    await this.driver.close();
  }

  private emit(changed: ReadonlySet<string>): void {
    for (const [listener, names] of [...this.listeners]) {
      if ([...changed].some((name) => names.has(name))) listener();
    }
  }
}

/** Everything that changes rows. Features use `insert`, `update` and `remove`, sync the rest. */
export class Writer {
  constructor(
    readonly orm: Orm,
    private readonly db: LocalDatabase,
    private readonly changed: Set<string>,
  ) {}

  async insert<K extends EntityKey>(
    key: K,
    values: NewRow<Entities[K]>,
  ): Promise<Row<Entities[K]>> {
    const hlc = this.db.nextStamp();
    const now = this.db.platform.now();
    const row: SyncedRow = {
      ...values,
      id: values.id ?? this.db.platform.newId(),
      createdAt: now,
      updatedAt: now,
      hlc,
      fieldHlc: null,
      deletedAt: null,
      serverRev: 0,
    };
    if (entityByKey(key).merge === 'field') row.fieldHlc = stampFields(null, row, [], hlc);
    await this.save(key, [row]);
    await this.enqueue(key, row);
    return row as unknown as Row<Entities[K]>;
  }

  async update<K extends EntityKey>(
    key: K,
    id: string,
    changes: Partial<NewRow<Entities[K]>> & { deletedAt?: number | null },
  ): Promise<void> {
    const current = await this.load(key, id);
    if (!current) return;
    const hlc = this.db.nextStamp();
    const row: SyncedRow = { ...current, ...changes, id, hlc, updatedAt: this.db.platform.now() };
    if (entityByKey(key).merge === 'field') {
      row.fieldHlc = stampFields(current, row, Object.keys(changes), hlc);
    }
    await this.save(key, [row]);
    await this.enqueue(key, row);
  }

  /** Marks a row as deleted. It stays as a tombstone until all devices know. */
  remove(key: EntityKey, id: string): Promise<void> {
    return this.update(key, id, { deletedAt: this.db.platform.now() });
  }

  async setMeta<K extends keyof MetaValues>(key: K, value: MetaValues[K]): Promise<void> {
    await writeMeta(this.orm, key, value);
    this.touch('meta');
  }

  async load(key: EntityKey, id: string): Promise<SyncedRow | null> {
    const table = tableFor(key);
    const [row] = await this.orm.select().from(table).where(eq(table.id!, id));
    return (row as SyncedRow | undefined) ?? null;
  }

  /** Stores rows exactly as given, without sending them. */
  async save(key: EntityKey, rows: SyncedRow[]): Promise<void> {
    if (rows.length === 0) return;
    const table = tableFor(key);
    const columns = Object.entries(getTableColumns(table));
    const set = Object.fromEntries(
      columns.map(([name, column]) => [name, sql.raw(`excluded."${column.name}"`)]),
    );
    for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
      await this.orm
        .insert(table)
        .values(rows.slice(i, i + ROWS_PER_INSERT) as never)
        .onConflictDoUpdate({ target: table.id!, set });
    }
    this.touch(entityByKey(key).name);
  }

  /** Removes rows from this device only. Changes that were not sent are kept with the reason. */
  async forget(key: EntityKey, ids: string[], code: string): Promise<void> {
    if (ids.length === 0) return;
    const table = tableFor(key);
    const unsent = await this.orm
      .delete(outbox)
      .where(and(eq(outbox.entity, key), inArray(outbox.rowId, ids)))
      .returning({ id: outbox.rowId });
    for (const { id } of unsent) {
      const row = await this.load(key, id);
      if (!row) continue;
      const rejectedAt = this.db.platform.now();
      await this.orm.insert(rejectedChanges).values({ entity: key, row, code, rejectedAt });
      this.touch('rejected_changes');
    }
    await this.orm.delete(table).where(inArray(table.id!, ids));
    this.touch(entityByKey(key).name);
    this.touch('outbox');
  }

  async enqueue(key: EntityKey, { id, hlc }: Pick<SyncedRow, 'id' | 'hlc'>): Promise<void> {
    await this.orm
      .insert(outbox)
      .values({ entity: key, rowId: id, hlc })
      .onConflictDoUpdate({ target: [outbox.entity, outbox.rowId], set: { hlc } });
    this.touch('outbox');
    this.touch(UNSENT);
  }

  touch(tableName: string): void {
    this.changed.add(tableName);
  }
}

async function readMeta<K extends keyof MetaValues>(
  orm: Orm,
  key: K,
): Promise<MetaValues[K] | null> {
  const [row] = await orm.select({ value: meta.value }).from(meta).where(eq(meta.key, key));
  return (row?.value as MetaValues[K] | undefined) ?? null;
}

async function writeMeta<K extends keyof MetaValues>(orm: Orm, key: K, value: MetaValues[K]) {
  await orm
    .insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: meta.key, set: { value } });
}

/** Runs new migrations. Returns whether the database existed before and was changed. */
async function migrate(driver: SqlDriver): Promise<boolean> {
  const [[version]] = (await driver.all('PRAGMA user_version', [])) as [[number]];
  const open = migrations.slice(version);
  for (const [i, { sql: statements }] of open.entries()) {
    const next = version + i + 1;
    await driver.exec(`BEGIN;\n${statements}\nPRAGMA user_version = ${next};\nCOMMIT;`);
  }
  return version > 0 && open.length > 0;
}
