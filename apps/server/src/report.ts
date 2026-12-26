import { serverProblemKindSchema, type ServerReport } from '@kirja/contracts';
import { desc, eq, lt, sql } from 'drizzle-orm';
import { describeUsage } from './ai/usage';
import type { Config } from './config';
import type { Db } from './db/database';
import { serverMonths } from './db/schema';
import { takeUncounted } from './problems';

/** The same month of the year before stays visible. */
const KEEP_MONTHS = 13;

export const monthOf = (millis: number) => new Date(millis).toISOString().slice(0, 7);

const excluded = sql`excluded.value`;

/** Adds what happened since the last time to the month. */
export async function countProblems(db: Db, now = Date.now()): Promise<void> {
  for (const [kind, value] of takeUncounted()) {
    await db
      .insert(serverMonths)
      .values({ month: monthOf(now), kind, value })
      .onConflictDoUpdate({
        target: [serverMonths.month, serverMonths.kind],
        set: { value: sql`${serverMonths.value} + ${excluded}` },
      });
  }
}

/** The last value of a month stays. */
export async function noteFreeSpace(db: Db, freeBytes: number, now = Date.now()): Promise<void> {
  await db
    .insert(serverMonths)
    .values({ month: monthOf(now), kind: 'free_bytes', value: freeBytes })
    .onConflictDoUpdate({
      target: [serverMonths.month, serverMonths.kind],
      set: { value: excluded },
    });
  const oldest = new Date(now);
  oldest.setUTCDate(1);
  oldest.setUTCMonth(oldest.getUTCMonth() - KEEP_MONTHS);
  await db.delete(serverMonths).where(lt(serverMonths.month, monthOf(oldest.getTime())));
}

const listMonths = async (db: Db) =>
  (
    await db
      .selectDistinct({ month: serverMonths.month })
      .from(serverMonths)
      .orderBy(desc(serverMonths.month))
  ).map((row) => row.month);

/** The newest month that is over, null until there is one. */
export const lastFullMonth = async (db: Db, now = Date.now()) =>
  (await listMonths(db)).find((month) => month < monthOf(now)) ?? null;

/** How the server did in a month. Without a wish the last full one, or this one until then. */
export async function describeMonth(
  db: Db,
  config: Config,
  wanted?: string,
  now = Date.now(),
): Promise<ServerReport> {
  await countProblems(db, now);
  const current = monthOf(now);
  const known = await listMonths(db);
  const month = wanted ?? known.find((other) => other < current) ?? current;
  const [rows, usage] = await Promise.all([
    db.select().from(serverMonths).where(eq(serverMonths.month, month)),
    describeUsage(db, config, month),
  ]);
  const values = new Map(rows.map((row) => [row.kind, row.value]));
  const valueOf = (kind: string) => values.get(kind) ?? 0;
  const { requests, cost, isComplete } = usage.total;
  return {
    month,
    months: [...new Set([current, ...known])],
    backups: valueOf('backup'),
    failedBackups: valueOf('backup_failed'),
    problems: serverProblemKindSchema.options
      .map((kind) => ({ kind, count: valueOf(kind) }))
      .filter(({ count }) => count > 0),
    freeBytes: values.get('free_bytes') ?? null,
    ai: requests === 0 ? null : { requests, cost, currency: usage.currency, isComplete },
  };
}
