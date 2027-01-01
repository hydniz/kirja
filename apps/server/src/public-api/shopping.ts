import type { RowOf } from '@kirja/contracts';
import type { PublicApi } from '@kirja/contracts/public-api';
import { eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../db/database';
import { shoppingItems, shoppingLists } from '../db/schema';
import { ApiError } from '../errors';
import type { KeyAccess } from './keys';
import { invalid } from './router';
import { grouped, householdRows, isoOrNull, rowsOf } from './rows';

type List = RowOf<'shoppingLists'>;
type Item = RowOf<'shoppingItems'>;

const listOf = (list: List, items: readonly Item[]) => {
  const open = items.filter(({ checkedAt }) => checkedAt === null).length;
  return {
    id: list.id,
    householdId: list.householdId,
    name: list.name,
    isMain: list.isMain,
    isArchived: list.archivedAt !== null,
    openItems: open,
    checkedItems: items.length - open,
  };
};

export async function listShoppingLists(
  db: Db,
  access: KeyAccess,
  { householdId, archived }: z.output<PublicApi['shoppingLists']['query']>,
) {
  const lists = await householdRows(
    db,
    access,
    'shoppingLists',
    householdId,
    archived === 'no' ? isNull(shoppingLists.archivedAt) : undefined,
    archived === 'yes' ? isNotNull(shoppingLists.archivedAt) : undefined,
  );
  const ids = lists.map(({ id }) => id);
  const items = grouped(
    await rowsOf(db, 'shoppingItems', inArray(shoppingItems.listId, ids)),
    ({ listId }) => listId,
  );
  return lists
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.createdAt - b.createdAt)
    .map((list) => listOf(list, items.get(list.id) ?? []));
}

export async function readShoppingList(
  db: Db,
  access: KeyAccess,
  id: string,
  query: z.output<PublicApi['shoppingList']['query']>,
) {
  const found = await householdRows(
    db,
    access,
    'shoppingLists',
    query.householdId,
    id === 'main' ? eq(shoppingLists.isMain, true) : eq(shoppingLists.id, id),
  );
  // Which one is meant cannot be guessed.
  if (new Set(found.map(({ householdId }) => householdId)).size > 1) throw invalid('householdId');
  const list = found.sort((a, b) => a.createdAt - b.createdAt)[0];
  if (!list) throw new ApiError('not_found', 'No such shopping list');
  const items = await rowsOf(db, 'shoppingItems', eq(shoppingItems.listId, list.id));
  return {
    ...listOf(list, items),
    items: items
      .filter(({ checkedAt }) => query.items === 'all' || checkedAt === null)
      .sort(
        (a, b) =>
          Number(a.checkedAt !== null) - Number(b.checkedAt !== null) || a.createdAt - b.createdAt,
      )
      .map((item) => ({
        id: item.id,
        name: item.text,
        quantity: item.quantity,
        unit: item.unit,
        note: item.note,
        aisle: item.aisle,
        isChecked: item.checkedAt !== null,
        checkedAt: isoOrNull(item.checkedAt),
        isManual: item.manual,
        ingredientId: item.ingredientId,
        neededFor: item.sources.map(({ recipeId, title, quantity, unit }) => ({
          recipeId,
          title,
          quantity,
          unit,
        })),
      })),
  };
}
