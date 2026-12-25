import type { ShoppingItem, ShoppingList, Store } from '@kirja/contracts';
import {
  aisles,
  dayOf,
  isUpcoming,
  remainingToBuy,
  reserveBought,
  Stock,
  type Product,
  type Remaining,
} from '@kirja/core';
import { and, asc, eq, gte, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { loadPantry } from '@/features/pantry/staples';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useToday } from '@/lib/week';

/** Plan entries that are still to be cooked. */
export async function loadUpcoming(orm: Orm, householdId: string, today: string) {
  const { mealPlanEntries, cookSessions, recipes } = tables;
  const [entries, sessions] = await Promise.all([
    orm
      .select()
      .from(mealPlanEntries)
      .where(
        and(
          eq(mealPlanEntries.householdId, householdId),
          gte(mealPlanEntries.date, today),
          isNull(mealPlanEntries.deletedAt),
        ),
      ),
    orm
      .select({
        recipeId: cookSessions.recipeId,
        // Logs of collection recipes belong to the copy that was made for them.
        originalId: recipes.forkedFromRecipeId,
        finishedAt: cookSessions.finishedAt,
      })
      .from(cookSessions)
      .leftJoin(recipes, eq(recipes.id, cookSessions.recipeId))
      .where(
        and(
          gte(cookSessions.finishedAt, Date.parse(`${today}T00:00:00`)),
          isNull(cookSessions.deletedAt),
        ),
      ),
  ]);
  const cooked = new Set(
    sessions
      .filter((row) => dayOf(row.finishedAt) === today)
      .flatMap(({ recipeId, originalId }) => (originalId ? [recipeId, originalId] : [recipeId])),
  );
  return entries.filter((entry) => isUpcoming(entry, today, cooked));
}

export interface ListedItem {
  item: ShoppingItem;
  product: Product;
  /** Undefined for items that are checked off. */
  remaining: Remaining | undefined;
  aisle: string;
}

/** Items that were just checked off, and in which part of the list they were. */
export type JustChecked = Readonly<Record<string, 'open' | 'home'>>;

export interface Shopping {
  /** Main list first. It is missing until something was put on it. */
  lists: ShoppingList[];
  list: ShoppingList | null;
  stores: Store[];
  /** Still to buy, by aisle in the order of the store. */
  groups: { aisle: string; items: ListedItem[] }[];
  /** Enough of it is in the pantry. */
  atHome: ListedItem[];
  done: ListedItem[];
}

/** Every aisle once, those the store does not know at the end. */
export const completeOrder = (order: readonly string[]): string[] => [
  ...new Set([
    ...order.filter((aisle) => (aisles as readonly string[]).includes(aisle)),
    ...aisles,
  ]),
];

/**
 * One shopping list as it is shown. `listId` null is the main one. Items that were just checked
 * off stay in their place, so that nothing moves under the finger.
 */
export function useShopping(listId: string | null, just: JustChecked): Shopping | undefined {
  const shopper = useShopper();
  const householdId = shopper?.householdId ?? '';
  const today = useToday();
  const catalog = useCatalog();
  const data = useLive(['shopping', householdId, today], async (orm) => {
    const { shoppingLists, shoppingItems, stores } = tables;
    const [lists, items, storeRows, pantry, upcoming] = await Promise.all([
      orm
        .select()
        .from(shoppingLists)
        .where(and(eq(shoppingLists.householdId, householdId), isNull(shoppingLists.deletedAt)))
        .orderBy(asc(shoppingLists.createdAt)),
      orm
        .select()
        .from(shoppingItems)
        .where(and(eq(shoppingItems.householdId, householdId), isNull(shoppingItems.deletedAt)))
        .orderBy(asc(shoppingItems.createdAt)),
      orm
        .select()
        .from(stores)
        .where(and(eq(stores.householdId, householdId), isNull(stores.deletedAt)))
        .orderBy(asc(stores.name)),
      loadPantry(orm, householdId),
      loadUpcoming(orm, householdId, today),
    ]);
    return { lists, items, stores: storeRows, pantry, upcoming };
  });
  return useMemo(() => {
    if (!data || !catalog) return undefined;
    const lists = [...data.lists].sort((a, b) => Number(b.isMain) - Number(a.isMain));
    const list = lists.find((row) => (listId ? row.id === listId : row.isMain)) ?? null;
    const stock = new Stock(data.pantry, catalog);
    reserveBought(data.items, stock, catalog, new Set(data.upcoming.map((entry) => entry.id)));
    const own = data.items.filter((item) => item.listId === list?.id);
    const remaining = remainingToBuy(own, stock, catalog);
    const listed = own.map((item): ListedItem => {
      const product = catalog.find(item.text, item.ingredientId);
      const aisle = item.aisle === 'other' ? product.aisle : item.aisle;
      return { item, product, remaining: remaining.get(item.id), aisle };
    });
    const placeOf = ({ item, remaining }: ListedItem) => {
      if (item.checkedAt !== null) return just[item.id] ?? 'done';
      return remaining?.covered ? 'home' : 'open';
    };
    const open = listed
      .filter((entry) => placeOf(entry) === 'open')
      .sort((a, b) => a.item.text.localeCompare(b.item.text));
    const store = data.stores.find((row) => row.id === list?.storeId);
    return {
      lists,
      list,
      stores: data.stores,
      groups: completeOrder(store?.aisleOrder ?? [])
        .map((aisle, index, all) => ({
          aisle,
          items: open.filter((entry) =>
            all.includes(entry.aisle) ? entry.aisle === aisle : index === all.length - 1,
          ),
        }))
        .filter((group) => group.items.length > 0),
      atHome: listed.filter((entry) => placeOf(entry) === 'home'),
      done: listed
        .filter((entry) => placeOf(entry) === 'done')
        .sort((a, b) => b.item.checkedAt! - a.item.checkedAt!),
    };
  }, [data, catalog, listId, just]);
}
