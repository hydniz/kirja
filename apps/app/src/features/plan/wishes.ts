import { and, asc, eq, gte, inArray, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm } from '@/data/database';
import { tables } from '@/data/tables';
import type { Shopper } from '@/features/shopping/store';

/** Dishes that someone in the household would like to eat. */

export interface Wish {
  recipeId: string;
  title: string;
  /** Whoever asked first stands first. */
  names: string[];
  isMine: boolean;
}

/**
 * Wishes nobody has fulfilled yet. Whether one is done follows from the plan and the cook log, so
 * that taking a dish off the plan again brings the wish back.
 */
export async function loadWishes(orm: Orm, { householdId, userId }: Shopper): Promise<Wish[]> {
  const { mealWishes, householdMembers, mealPlanEntries, cookSessions, recipes } = tables;
  const rows = await orm
    .select({
      recipeId: mealWishes.recipeId,
      title: mealWishes.recipeTitle,
      createdAt: mealWishes.createdAt,
      userId: mealWishes.userId,
      name: householdMembers.displayName,
    })
    .from(mealWishes)
    .innerJoin(
      householdMembers,
      and(
        eq(householdMembers.householdId, mealWishes.householdId),
        eq(householdMembers.userId, mealWishes.userId),
        isNull(householdMembers.deletedAt),
      ),
    )
    // Missing here when the recipe is private to someone else.
    .leftJoin(recipes, eq(recipes.id, mealWishes.recipeId))
    .where(
      and(
        eq(mealWishes.householdId, householdId),
        isNull(mealWishes.deletedAt),
        isNull(recipes.deletedAt),
      ),
    )
    .orderBy(asc(mealWishes.createdAt));
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((row) => row.recipeId))];
  const oldest = rows[0]!.createdAt;
  const [planned, cooked] = await Promise.all([
    orm
      .select({ recipeId: mealPlanEntries.recipeId, at: mealPlanEntries.createdAt })
      .from(mealPlanEntries)
      .where(
        and(
          eq(mealPlanEntries.householdId, householdId),
          inArray(mealPlanEntries.recipeId, ids),
          gte(mealPlanEntries.createdAt, oldest),
          isNull(mealPlanEntries.deletedAt),
        ),
      ),
    orm
      .select({ recipeId: cookSessions.recipeId, at: cookSessions.finishedAt })
      .from(cookSessions)
      .where(
        and(
          eq(cookSessions.householdId, householdId),
          inArray(cookSessions.recipeId, ids),
          gte(cookSessions.finishedAt, oldest),
          isNull(cookSessions.deletedAt),
        ),
      ),
  ]);
  const done = [...planned, ...cooked];
  const wishes = new Map<string, Wish>();
  for (const row of rows) {
    if (done.some(({ recipeId, at }) => recipeId === row.recipeId && at >= row.createdAt)) continue;
    const wish = wishes.get(row.recipeId) ?? {
      recipeId: row.recipeId,
      title: row.title,
      names: [],
      isMine: false,
    };
    if (!wish.names.includes(row.name)) wish.names.push(row.name);
    wish.isMine ||= row.userId === userId;
    wishes.set(row.recipeId, wish);
  }
  return [...wishes.values()];
}

/** Asks for a dish, or takes the own wish back. */
export function wishFor(
  db: LocalDatabase,
  { householdId, userId }: Shopper,
  recipe: { id: string; title: string },
  isWished: boolean,
): Promise<void> {
  const { mealWishes } = tables;
  return db.write(async (tx) => {
    // Also those that were fulfilled long ago, only the newest one counts.
    const own = await tx.orm
      .select({ id: mealWishes.id })
      .from(mealWishes)
      .where(
        and(
          eq(mealWishes.householdId, householdId),
          eq(mealWishes.userId, userId),
          eq(mealWishes.recipeId, recipe.id),
          isNull(mealWishes.deletedAt),
        ),
      );
    for (const { id } of own) await tx.remove('mealWishes', id);
    if (isWished) {
      await tx.insert('mealWishes', {
        householdId,
        userId,
        recipeId: recipe.id,
        recipeTitle: recipe.title.slice(0, 200),
      });
    }
  });
}
