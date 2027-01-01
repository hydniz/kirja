import type { EntityKey, RowOf } from '@kirja/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/database';
import { tableFor, type Condition } from '../db/entity-tables';
import { libraries, recipes } from '../db/schema';
import { ApiError } from '../errors';
import { visibleRows } from '../policy';
import type { KeyAccess } from './keys';

/** Rows of a synced table that were not deleted. */
export async function rowsOf<K extends EntityKey>(
  db: Db,
  key: K,
  ...conditions: Condition[]
): Promise<RowOf<K>[]> {
  const table = tableFor(key);
  return (await db
    .select()
    .from(table)
    .where(and(isNull(table.deletedAt!), ...conditions))) as unknown as RowOf<K>[];
}

type HouseholdKey =
  | 'households'
  | 'tasters'
  | 'mealPlanEntries'
  | 'mealWishes'
  | 'shoppingLists'
  | 'stores'
  | 'pantryItems'
  | 'ingredients';

/** Rows of the households the key may read, or of one of them. */
export async function householdRows<K extends HouseholdKey>(
  db: Db,
  { households }: KeyAccess,
  key: K,
  householdId: string | undefined,
  ...conditions: Condition[]
): Promise<RowOf<K>[]> {
  if (householdId && !households.roles.has(householdId)) {
    throw new ApiError('not_found', 'No such household');
  }
  return rowsOf(
    db,
    key,
    visibleRows(key, households),
    householdId ? eq(tableFor(key).householdId!, householdId) : undefined,
    ...conditions,
  );
}

/** Recipes the key may read and that are not in the trash. Needs a join with the libraries. */
export const readableRecipes = ({ libraries: access }: KeyAccess): Condition =>
  and(isNull(recipes.deletedAt), isNull(libraries.deletedAt), visibleRows('libraries', access));

export async function requireRecipe(db: Db, access: KeyAccess, recipeId: string): Promise<void> {
  const [found] = await db
    .select({ id: recipes.id })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(and(eq(recipes.id, recipeId), readableRecipes(access)));
  if (!found) throw new ApiError('not_found', 'No such recipe');
}

/** One page out of rows that were loaded with one more than fits. */
export function pageOf<T>(rows: readonly T[], limit: number, cursorOf: (row: T) => string) {
  const page = rows.slice(0, limit);
  return { page, nextCursor: rows.length > limit ? cursorOf(page.at(-1)!) : null };
}

export const isoOf = (millis: number) => new Date(millis).toISOString();
export const isoOrNull = (millis: number | null) => (millis === null ? null : isoOf(millis));
export const whole = <T>(data: T[]) => ({ data, nextCursor: null });

export function grouped<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
