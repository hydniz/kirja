import type { MealPlanEntry } from '@kirja/contracts';
import { addDays, daysUntil, type MealSlot } from '@kirja/core';
import { and, asc, between, eq, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { loadVersions } from './dishes';
import { refreshListed, writePlanToList, type Shopper } from '@/features/shopping/store';

/** Everything that changes the plan. Items that are on the shopping list follow. */

const { mealPlanEntries } = tables;

export const loadPlan = async (
  orm: Orm,
  householdId: string,
  from: string,
  to: string,
): Promise<MealPlanEntry[]> =>
  (await orm
    .select()
    .from(mealPlanEntries)
    .where(
      and(
        eq(mealPlanEntries.householdId, householdId),
        between(mealPlanEntries.date, from, to),
        isNull(mealPlanEntries.deletedAt),
      ),
    )
    .orderBy(asc(mealPlanEntries.date), asc(mealPlanEntries.createdAt))) as MealPlanEntry[];

export interface NewEntry {
  date: string;
  slot: MealSlot;
  recipeId: string;
  recipeTitle: string;
  /** As many as the recipe is written for when left out. */
  servings?: number;
  variantId?: string | null;
  versionId?: string | null;
  tasterIds?: string[];
  isLeftoverMeal?: boolean;
  /** Puts its ingredients on the shopping list right away. */
  toList?: boolean;
}

export function planDish(db: LocalDatabase, shopper: Shopper, entry: NewEntry): Promise<string> {
  return db.write(async (tx) => {
    const { toList = false, ...given } = entry;
    const values = { variantId: null, versionId: null, ...given };
    const servings =
      values.servings ?? (await loadVersions(tx.orm, [values])).get(values)?.servings ?? 1;
    const { id } = await tx.insert('mealPlanEntries', {
      tasterIds: [],
      isLeftoverMeal: false,
      ...values,
      servings,
      recipeTitle: values.recipeTitle.slice(0, 200),
      householdId: shopper.householdId,
      note: '',
    });
    if (toList) await writePlanToList(tx, shopper, [id]);
    return id;
  });
}

export type EntryChanges = Partial<
  Pick<
    MealPlanEntry,
    | 'date'
    | 'slot'
    | 'recipeId'
    | 'recipeTitle'
    | 'variantId'
    | 'versionId'
    | 'servings'
    | 'tasterIds'
    | 'note'
  >
>;

export function changeEntry(
  db: LocalDatabase,
  shopper: Shopper,
  id: string,
  changes: EntryChanges,
): Promise<void> {
  return db.write(async (tx) => {
    await tx.update('mealPlanEntries', id, changes);
    if (changes.servings || changes.recipeId || changes.variantId !== undefined) {
      await refreshListed(tx, shopper, [id]);
    }
  });
}

export function removeEntry(db: LocalDatabase, shopper: Shopper, id: string): Promise<void> {
  return db.write(async (tx) => {
    await tx.remove('mealPlanEntries', id);
    await refreshListed(tx, shopper, [id]);
  });
}

/** Brings a removed entry back. `wasListed` puts its ingredients on the list again. */
export function restoreEntry(
  db: LocalDatabase,
  shopper: Shopper,
  id: string,
  wasListed: boolean,
): Promise<void> {
  return db.write(async (tx) => {
    await tx.update('mealPlanEntries', id, { deletedAt: null });
    if (wasListed) await writePlanToList(tx, shopper, [id]);
  });
}

/** Plans the same dish on more days, for as many people as before. Returns the new entries. */
export async function repeatEntry(
  db: LocalDatabase,
  shopper: Shopper,
  entry: MealPlanEntry,
  dates: readonly string[],
  slot: MealSlot,
): Promise<string[]> {
  const ids: string[] = [];
  for (const date of dates) {
    const { recipeId, recipeTitle, variantId, versionId, servings, tasterIds } = entry;
    ids.push(
      await planDish(db, shopper, {
        date,
        slot,
        recipeId,
        recipeTitle,
        variantId,
        versionId,
        servings,
        tasterIds,
      }),
    );
  }
  return ids;
}

/** Copies a week to another one, every dish to the same day of the week. Returns the new entries. */
export function copyWeek(
  db: LocalDatabase,
  shopper: Shopper,
  from: string,
  to: string,
): Promise<string[]> {
  return db.write(async (tx) => {
    const ids: string[] = [];
    const entries = await loadPlan(tx.orm, shopper.householdId, from, addDays(from, 6));
    for (const entry of entries) {
      const { id } = await tx.insert('mealPlanEntries', {
        householdId: shopper.householdId,
        date: addDays(to, daysUntil(entry.date, from)),
        slot: entry.slot,
        recipeId: entry.recipeId,
        variantId: entry.variantId,
        versionId: entry.versionId,
        recipeTitle: entry.recipeTitle,
        servings: entry.servings,
        tasterIds: entry.tasterIds,
        note: entry.note,
        isLeftoverMeal: entry.isLeftoverMeal,
      });
      ids.push(id);
    }
    return ids;
  });
}
