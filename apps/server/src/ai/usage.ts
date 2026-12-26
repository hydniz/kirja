import type {
  AiAmount,
  AiLimits,
  AiPrice,
  AiPrices,
  AiUsageOverview,
  AiWarnings,
} from '@kirja/contracts';
import { and, desc, eq, gte, inArray, lt, sql, sum } from 'drizzle-orm';
import type { Config } from '../config';
import type { Db, Tx } from '../db/database';
import { aiUsage, users } from '../db/schema';
import { logEvent } from '../log';
import { readAiSettings } from '../server-settings';
import type { TokenUse } from './provider';

/** Dollars per million tokens as Anthropic lists them, until an admin enters other prices. */
const LISTED: Record<string, AiPrice> = {
  'claude-fable-5-2': { input: 8, output: 40 },
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-haiku-4-5': { input: 1, output: 5 },
};
const LISTED_IN = 'USD';
const NO_LIMITS: AiLimits = { unit: 'cost', perPerson: null, server: null };
const MILLION = 1_000_000;
/** Part of a limit from which admins are warned. */
const WARN_FROM = 0.8;
/** The same month of the year before stays visible. */
const KEEP_MONTHS = 13;
/** Stands for everyone whose account was deleted. */
const NOBODY = '';

const dayOf = (millis: number) => new Date(millis).toISOString().slice(0, 10);
const monthOf = (millis: number) => dayOf(millis).slice(0, 7);
/** Days are compared as text, and "2026-12-99" comes after every day of December. */
const inMonth = (month: string) =>
  and(gte(aiUsage.day, `${month}-01`), lt(aiUsage.day, `${month}-99`));

const priceOf = (prices: AiPrices, model: string): AiPrice | null =>
  prices.models[model] ?? (prices.currency === LISTED_IN ? (LISTED[model] ?? null) : null);

async function readSettings(db: Db) {
  const { prices, limits } = await readAiSettings(db);
  return {
    prices: prices ?? { currency: LISTED_IN, models: {} },
    limits: limits ?? NO_LIMITS,
  };
}

type Entry = typeof aiUsage.$inferInsert;

const add = (db: Db | Tx, entry: Entry) =>
  db
    .insert(aiUsage)
    .values(entry)
    .onConflictDoUpdate({
      target: [aiUsage.day, aiUsage.userId, aiUsage.task, aiUsage.model],
      set: {
        requests: sql`${aiUsage.requests} + excluded.requests`,
        estimated: sql`${aiUsage.estimated} + excluded.estimated`,
        inputTokens: sql`${aiUsage.inputTokens} + excluded.input_tokens`,
        outputTokens: sql`${aiUsage.outputTokens} + excluded.output_tokens`,
      },
    });

/** Adds one answer of the model to the day. Never fails, a task is worth more than its count. */
export async function recordUsage(
  db: Db,
  who: { userId: string; task: string },
  { model, inputTokens, outputTokens, isEstimate }: TokenUse,
): Promise<void> {
  try {
    await add(db, {
      ...who,
      day: dayOf(Date.now()),
      model: model.slice(0, 200),
      requests: 1,
      estimated: isEstimate ? 1 : 0,
      inputTokens: Math.max(0, Math.round(inputTokens)),
      outputTokens: Math.max(0, Math.round(outputTokens)),
    });
  } catch {
    logEvent('ai_usage_not_recorded', { task: who.task });
  }
}

const sums = {
  requests: sum(aiUsage.requests).mapWith(Number),
  estimated: sum(aiUsage.estimated).mapWith(Number),
  inputTokens: sum(aiUsage.inputTokens).mapWith(Number),
  outputTokens: sum(aiUsage.outputTokens).mapWith(Number),
};
type Counted = Record<keyof typeof sums, number> & { model: string };

const costOf = (prices: AiPrices, row: Counted): number | null => {
  const price = priceOf(prices, row.model);
  return price && (row.inputTokens * price.input + row.outputTokens * price.output) / MILLION;
};

function addUp(rows: readonly Counted[], prices: AiPrices): AiAmount {
  const total: AiAmount = {
    requests: 0,
    estimated: 0,
    inputTokens: 0,
    outputTokens: 0,
    cost: null,
    isComplete: true,
  };
  for (const row of rows) {
    total.requests += row.requests;
    total.estimated += row.estimated;
    total.inputTokens += row.inputTokens;
    total.outputTokens += row.outputTokens;
    const cost = costOf(prices, row);
    if (cost === null) total.isComplete = false;
    else total.cost = (total.cost ?? 0) + cost;
  }
  // Nothing used costs nothing, whatever the prices are.
  return rows.length === 0 ? { ...total, cost: 0 } : total;
}

const biggestFirst = (a: AiAmount, b: AiAmount) =>
  (b.cost ?? 0) - (a.cost ?? 0) ||
  b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens);

/** Rows with the same name together, the most expensive first. */
function grouped<R extends Counted>(
  rows: readonly R[],
  nameOf: (row: R) => string,
  prices: AiPrices,
) {
  const groups = new Map<string, R[]>();
  for (const row of rows) groups.set(nameOf(row), [...(groups.get(nameOf(row)) ?? []), row]);
  return [...groups].map(([name, group]) => ({ name, ...addUp(group, prices) })).sort(biggestFirst);
}

/** What the model was used for in one month. Contents of tasks are not part of it. */
export async function describeUsage(
  db: Db,
  config: Config,
  wanted?: string,
): Promise<AiUsageOverview> {
  const current = monthOf(Date.now());
  const month = wanted ?? current;
  const { prices, limits } = await readSettings(db);
  const monthColumn = sql<string>`substr(${aiUsage.day}, 1, 7)`;
  const [rows, known] = await Promise.all([
    db
      .select({ userId: aiUsage.userId, task: aiUsage.task, model: aiUsage.model, ...sums })
      .from(aiUsage)
      .where(inMonth(month))
      .groupBy(aiUsage.userId, aiUsage.task, aiUsage.model),
    db.selectDistinct({ month: monthColumn }).from(aiUsage).orderBy(desc(monthColumn)),
  ]);
  const ids = [...new Set(rows.map((row) => row.userId))].filter((id) => id !== NOBODY);
  const people = ids.length
    ? await db
        .select({ id: users.id, name: users.displayName })
        .from(users)
        .where(inArray(users.id, ids))
    : [];
  const nameOf = new Map(people.map(({ id, name }) => [id, name]));
  const inUse = config.AI_PROVIDER === 'none' ? [] : [config.AI_MODEL, config.AI_MODEL_FAST];
  const models = grouped(rows, (row) => row.model, prices);
  for (const name of new Set(inUse)) {
    if (!models.some((model) => model.name === name)) models.push({ name, ...addUp([], prices) });
  }
  return {
    month,
    months: [...new Set([current, ...known.map((row) => row.month)])],
    currency: prices.currency,
    limits,
    total: addUp(rows, prices),
    tasks: grouped(rows, (row) => row.task, prices).map(({ name, ...amount }) => ({
      task: name,
      ...amount,
    })),
    people: grouped(rows, (row) => row.userId, prices).map(({ name: id, ...amount }) => ({
      userId: nameOf.has(id) ? id : null,
      name: nameOf.get(id) ?? '',
      ...amount,
    })),
    models: models.map(({ name, ...amount }) => ({
      model: name,
      ...amount,
      price: priceOf(prices, name),
      isInUse: inUse.includes(name),
    })),
  };
}

/** Which part of the monthly limits is used, null for limits that are not set. */
async function limitShares(db: Db, now = Date.now()) {
  const { prices, limits } = await readSettings(db);
  const people = new Map<string, number>();
  if (limits.perPerson === null && limits.server === null) return { server: null, people };
  const rows = await db
    .select({ userId: aiUsage.userId, model: aiUsage.model, ...sums })
    .from(aiUsage)
    .where(inMonth(monthOf(now)))
    .groupBy(aiUsage.userId, aiUsage.model);
  const used = (part: typeof rows) => {
    const amount = addUp(part, prices);
    return limits.unit === 'cost' ? (amount.cost ?? 0) : amount.inputTokens + amount.outputTokens;
  };
  // A limit of nothing is always used up.
  const share = (part: typeof rows, limit: number) => (limit === 0 ? 1 : used(part) / limit);
  if (limits.perPerson !== null) {
    for (const userId of new Set(rows.map((row) => row.userId))) {
      const own = rows.filter((row) => row.userId === userId);
      people.set(userId, share(own, limits.perPerson));
    }
  }
  return { server: limits.server === null ? null : share(rows, limits.server), people };
}

/** Whose limit of this month is used up, null while there is room. */
export async function reachedLimit(db: Db, userId: string): Promise<'person' | 'server' | null> {
  const { server, people } = await limitShares(db);
  if (server !== null && server >= 1) return 'server';
  return (people.get(userId) ?? 0) >= 1 ? 'person' : null;
}

/** Limits that will soon stop someone, so that an admin can raise them before. */
export async function aiWarnings(db: Db, now = Date.now()): Promise<AiWarnings> {
  const { server, people } = await limitShares(db, now);
  const close = [...people].filter(([id, share]) => id !== NOBODY && share >= WARN_FROM);
  const names = close.length
    ? await db
        .select({ id: users.id, name: users.displayName })
        .from(users)
        .where(
          inArray(
            users.id,
            close.map(([id]) => id),
          ),
        )
    : [];
  return {
    server: server !== null && server >= WARN_FROM ? server : null,
    people: names
      .map(({ id, name }) => ({ name, share: people.get(id)! }))
      .sort((a, b) => b.share - a.share),
  };
}

/** Keeps the sums of the server right without saying who it was. */
export async function forgetUserInUsage(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.delete(aiUsage).where(eq(aiUsage.userId, userId)).returning();
  for (const row of rows) await add(tx, { ...row, userId: NOBODY });
}

export async function removeOldUsage(db: Db): Promise<void> {
  const oldest = new Date();
  oldest.setUTCDate(1);
  oldest.setUTCMonth(oldest.getUTCMonth() - KEEP_MONTHS);
  await db.delete(aiUsage).where(lt(aiUsage.day, dayOf(oldest.getTime())));
}
