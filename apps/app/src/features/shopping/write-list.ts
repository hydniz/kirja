import type { ShoppingItem, ShoppingList } from '@kirja/contracts';
import { updateList, type Dish, type Need, type ShoppingLine } from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import type { Orm, Writer } from '@/data/database';
import { tables } from '@/data/tables';
import { loadCatalog } from '@/features/plan/dishes';

const { shoppingLists, shoppingItems } = tables;

export interface ListWriter {
  householdId: string;
  /** Names on the list are written in this language where they are known in it. */
  language: string;
}

/**
 * The list that plans and recipes write to. It shares the id of the household, so two devices
 * that create it offline end up with one list.
 */
export async function mainList(tx: Writer, householdId: string): Promise<ShoppingList> {
  const [existing] = await tx.orm
    .select()
    .from(shoppingLists)
    .where(
      and(
        eq(shoppingLists.householdId, householdId),
        eq(shoppingLists.isMain, true),
        isNull(shoppingLists.deletedAt),
      ),
    )
    .limit(1);
  if (existing) return existing as ShoppingList;
  return tx.insert('shoppingLists', {
    id: householdId,
    householdId,
    name: '',
    isMain: true,
    storeId: null,
    archivedAt: null,
  });
}

export const itemsOf = async (orm: Orm, listId: string): Promise<ShoppingItem[]> =>
  (await orm
    .select()
    .from(shoppingItems)
    .where(
      and(eq(shoppingItems.listId, listId), isNull(shoppingItems.deletedAt)),
    )) as ShoppingItem[];

const isAllTyped = (line: ShoppingLine) => line.sources.every((source) => !source.recipeId);

/** Calculates the amounts of `replace` anew and writes only the items that change. */
export async function writeList(
  tx: Writer,
  writer: ListWriter,
  listId: string,
  dishes: readonly Dish[],
  replace: ReadonlySet<string>,
  typed: readonly Need[] = [],
): Promise<void> {
  const { householdId, language } = writer;
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const items = await itemsOf(tx.orm, listId);
  const { insert, update, remove } = updateList(items, dishes, replace, catalog, typed);
  for (const line of insert) {
    await tx.insert('shoppingItems', {
      householdId,
      listId,
      ingredientId: line.product.ingredientId,
      text: line.product.name.slice(0, 200),
      quantity: line.quantity,
      unit: line.unit,
      boughtQuantity: null,
      boughtUnit: null,
      sources: line.sources,
      aisle: line.product.aisle,
      manual: isAllTyped(line),
      ignorePantry: false,
      checkedAt: null,
      checkedBy: null,
      pantryItemId: null,
      note: line.note?.slice(0, 200) ?? null,
      storeId: null,
    });
  }
  for (const { id, line } of update) {
    await tx.update('shoppingItems', id, {
      quantity: line.quantity,
      unit: line.unit,
      sources: line.sources,
      manual: isAllTyped(line),
      ...(line.note ? { note: line.note.slice(0, 200) } : {}),
    });
  }
  for (const id of remove) await tx.remove('shoppingItems', id);
}
