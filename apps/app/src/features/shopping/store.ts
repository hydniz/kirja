import type { NewRow, RecipeVersion, Entities, ShoppingItem } from '@kirja/contracts';
import {
  parseIngredient,
  typedSource,
  upperEnd,
  type Dish,
  type Need,
  type Product,
} from '@kirja/core';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm, Writer } from '@/data/database';
import { tables } from '@/data/tables';
import { inLanguage, loadCatalog, loadDishes } from '@/features/plan/dishes';
import { putAway, takeBack } from '@/features/pantry/store';
import { itemsOf, mainList, writeList, type ListWriter } from './write-list';

/** Everything that changes shopping lists. */

export interface Shopper extends ListWriter {
  userId: string;
}

const { shoppingLists, shoppingItems, mealPlanEntries } = tables;

/**
 * Puts plan entries on the main list, or brings their amounts up to date. Entries that were
 * deleted leave it. Returns the titles of dishes whose recipe this device cannot read.
 */
export async function writePlanToList(
  tx: Writer,
  shopper: Shopper,
  entryIds: readonly string[],
): Promise<string[]> {
  if (entryIds.length === 0) return [];
  const entries = await tx.orm
    .select()
    .from(mealPlanEntries)
    .where(and(inArray(mealPlanEntries.id, [...entryIds]), isNull(mealPlanEntries.deletedAt)));
  const { dishes, unknown } = await loadDishes(tx.orm, entries, shopper.language);
  const kept = new Set(unknown.map((entry) => entry.id));
  const list = await mainList(tx, shopper.householdId);
  await writeList(tx, shopper, list.id, dishes, new Set(entryIds.filter((id) => !kept.has(id))));
  return unknown.map((entry) => entry.recipeTitle);
}

export const addPlanToList = (db: LocalDatabase, shopper: Shopper, entryIds: readonly string[]) =>
  db.write((tx) => writePlanToList(tx, shopper, entryIds));

/** Takes what plan entries need off the list, they stay planned. */
export const takePlanFromList = (
  db: LocalDatabase,
  shopper: Shopper,
  entryIds: readonly string[],
): Promise<void> =>
  db.write(async (tx) => {
    const list = await mainList(tx, shopper.householdId);
    await writeList(tx, shopper, list.id, [], new Set(entryIds));
  });

/** After a change of the plan: entries that are on the list already get their new amounts. */
export async function refreshListed(
  tx: Writer,
  shopper: Shopper,
  entryIds: readonly string[],
): Promise<void> {
  const listed = await listedEntries(tx.orm, shopper.householdId);
  await writePlanToList(
    tx,
    shopper,
    entryIds.filter((id) => listed.has(id)),
  );
}

/** Ids of the plan entries that something on a list was or will be bought for. */
export async function listedEntries(orm: Orm, householdId: string): Promise<ReadonlySet<string>> {
  const rows = await orm
    .select({ sources: shoppingItems.sources })
    .from(shoppingItems)
    .where(and(eq(shoppingItems.householdId, householdId), isNull(shoppingItems.deletedAt)));
  return new Set(rows.flatMap((row) => row.sources.flatMap((source) => source.planEntryId ?? [])));
}

/**
 * Everything one recipe needs, without planning it for a day. Returns an id of its own that takes
 * the amounts off the list again.
 */
export function addRecipeToList(
  db: LocalDatabase,
  shopper: Shopper,
  { recipeId, version, factor }: { recipeId: string; version: RecipeVersion; factor: number },
): Promise<string> {
  return db.write(async (tx) => {
    const id = db.platform.newId();
    const shown = (await inLanguage(tx.orm, [version], shopper.language)).get(version.id)!;
    const list = await mainList(tx, shopper.householdId);
    const dish: Dish = {
      planEntryId: id,
      recipeId,
      versionId: version.id,
      title: shown.title,
      factor,
      lines: shown.ingredientGroups.flatMap((group) => group.items),
    };
    await writeList(tx, shopper, list.id, [dish], new Set([id]));
    return id;
  });
}

export const removeRecipeFromList = (db: LocalDatabase, shopper: Shopper, id: string) =>
  db.write((tx) => writePlanToList(tx, shopper, [id]));

/** Understands "2 Zitronen" and "500 g Mehl". Several lines become several items. */
export function addTyped(
  db: LocalDatabase,
  shopper: Shopper,
  listId: string | null,
  text: string,
): Promise<void> {
  return db.write(async (tx) => {
    const catalog = await loadCatalog(tx.orm, shopper.householdId, shopper.language);
    const needs = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line): Need => {
        const { quantity, unit, name, preparation, note } = parseIngredient(line, shopper.language);
        const wanted = (name || line).slice(0, 200);
        return {
          product: catalog.find(wanted),
          source: typedSource(quantity === null ? null : upperEnd(quantity), unit),
          // "Milch, laktosefrei" is milk, but not any milk.
          note: [preparation, note].filter(Boolean).join(', ') || null,
        };
      });
    const target = listId ?? (await mainList(tx, shopper.householdId)).id;
    await writeList(tx, shopper, target, [], new Set(), needs);
  });
}

export interface Purchase {
  quantity: number | null;
  unit: ShoppingItem['unit'];
}

const isSame = (a: Purchase, b: Purchase) => a.quantity === b.quantity && a.unit === b.unit;

/** Checks an item off. `bought` is what went into the bag, `toPantry` puts it away at home. */
export function checkOff(
  db: LocalDatabase,
  shopper: Shopper,
  itemId: string,
  bought: Purchase,
  toPantry: boolean,
): Promise<void> {
  return db.write(async (tx) => {
    const item = (await tx.load('shoppingItems', itemId)) as ShoppingItem | null;
    if (!item || item.checkedAt !== null) return;
    await tx.update('shoppingItems', itemId, {
      checkedAt: Date.now(),
      checkedBy: shopper.userId,
      ...(isSame(bought, item)
        ? { boughtQuantity: null, boughtUnit: null }
        : { boughtQuantity: bought.quantity, boughtUnit: bought.unit }),
      pantryItemId: toPantry ? await putAway(tx, shopper, item, bought) : null,
      storeId: await storeOf(tx.orm, item.listId),
    });
  });
}

async function storeOf(orm: Orm, listId: string): Promise<string | null> {
  const [list] = await orm
    .select({ storeId: shoppingLists.storeId })
    .from(shoppingLists)
    .where(eq(shoppingLists.id, listId));
  return list?.storeId ?? null;
}

/** The amount that went into the bag, the needed one unless it was corrected. */
export const boughtOf = (item: ShoppingItem): Purchase =>
  item.boughtQuantity === null
    ? { quantity: item.quantity, unit: item.unit }
    : { quantity: item.boughtQuantity, unit: item.boughtUnit };

/** Puts an item back on the list and takes the purchase out of the pantry again. */
export function uncheck(db: LocalDatabase, itemId: string): Promise<void> {
  return db.write(async (tx) => {
    const item = (await tx.load('shoppingItems', itemId)) as ShoppingItem | null;
    if (!item || item.checkedAt === null) return;
    if (item.pantryItemId) await takeBack(tx, item.pantryItemId, boughtOf(item), item.checkedAt);
    await tx.update('shoppingItems', itemId, {
      checkedAt: null,
      checkedBy: null,
      boughtQuantity: null,
      boughtUnit: null,
      pantryItemId: null,
      storeId: null,
    });
  });
}

/** Corrects what was bought. The pantry follows. */
export function changeBought(
  db: LocalDatabase,
  shopper: Shopper,
  itemId: string,
  bought: Purchase,
): Promise<void> {
  return db.write(async (tx) => {
    const item = (await tx.load('shoppingItems', itemId)) as ShoppingItem | null;
    if (!item || item.checkedAt === null || isSame(bought, boughtOf(item))) return;
    let { pantryItemId } = item;
    if (pantryItemId) {
      await takeBack(tx, pantryItemId, boughtOf(item), item.checkedAt);
      pantryItemId = await putAway(tx, shopper, item, bought);
    }
    await tx.update('shoppingItems', itemId, {
      ...(isSame(bought, item)
        ? { boughtQuantity: null, boughtUnit: null }
        : { boughtQuantity: bought.quantity, boughtUnit: bought.unit }),
      pantryItemId,
    });
  });
}

/** Changes the amount of an item that someone typed in. */
export function changeAmount(
  db: LocalDatabase,
  item: ShoppingItem,
  { quantity, unit }: Purchase,
): Promise<void> {
  return db.write((tx) =>
    tx.update('shoppingItems', item.id, {
      quantity,
      unit,
      sources: [typedSource(quantity, unit)],
    }),
  );
}

export const setNote = (db: LocalDatabase, itemId: string, note: string) =>
  db.write((tx) => tx.update('shoppingItems', itemId, { note: note.trim().slice(0, 200) || null }));

export const setIgnorePantry = (db: LocalDatabase, itemId: string, ignorePantry: boolean) =>
  db.write((tx) => tx.update('shoppingItems', itemId, { ignorePantry }));

export const removeItems = (db: LocalDatabase, ids: readonly string[]) =>
  db.write(async (tx) => {
    for (const id of ids) await tx.remove('shoppingItems', id);
  });

export const restoreItems = (db: LocalDatabase, ids: readonly string[]) =>
  db.write(async (tx) => {
    for (const id of ids) await tx.update('shoppingItems', id, { deletedAt: null });
  });

/** Moves an item to another aisle and remembers it for the next time. */
export function setAisle(
  db: LocalDatabase,
  shopper: Shopper,
  item: ShoppingItem,
  aisle: string,
): Promise<void> {
  return db.write(async (tx) => {
    const ingredientId = item.ingredientId ?? (await learn(tx, shopper, item.text));
    await tx.update('ingredients', ingredientId, { aisle });
    await tx.update('shoppingItems', item.id, { aisle });
  });
}

/** The catalog entry of a name, added when the household has none. */
async function learn(tx: Writer, shopper: Shopper, name: string): Promise<string> {
  const { householdId, language } = shopper;
  const product: Product = (await loadCatalog(tx.orm, householdId, language)).find(name);
  if (product.ingredientId && product.isKnown) return product.ingredientId;
  const values: NewRow<Entities['ingredients']> = {
    householdId,
    baseKey: null,
    names: {
      de: language === 'de' ? name : null,
      en: language === 'de' ? null : name,
      aliases: [],
    },
    aisle: product.aisle,
    densityGPerMl: product.densityGPerMl,
    pieceWeightG: product.pieceWeightG,
    flags: product.flags,
    perishability: product.perishability,
    defaultUnit: product.defaultUnit,
    price: product.price,
    energy: product.energy,
    packages: null,
    staple: product.staple,
    origin: null,
  };
  return (await tx.insert('ingredients', values)).id;
}

/* Lists and stores */

export const createList = (db: LocalDatabase, householdId: string, name: string) =>
  db.write((tx) =>
    tx.insert('shoppingLists', {
      householdId,
      name,
      isMain: false,
      storeId: null,
      archivedAt: null,
    }),
  );

export const deleteList = (db: LocalDatabase, listId: string) =>
  db.write(async (tx) => {
    for (const item of await itemsOf(tx.orm, listId)) await tx.remove('shoppingItems', item.id);
    await tx.remove('shoppingLists', listId);
  });

/** `listId` is null while the main list was not needed yet. */
export const chooseStore = (
  db: LocalDatabase,
  householdId: string,
  listId: string | null,
  storeId: string | null,
) =>
  db.write(async (tx) => {
    const id = listId ?? (await mainList(tx, householdId)).id;
    await tx.update('shoppingLists', id, { storeId });
  });

export const saveStore = (
  db: LocalDatabase,
  householdId: string,
  id: string | null,
  values: { name: string; aisleOrder: string[] },
) =>
  db.write(async (tx) => {
    if (!id) return (await tx.insert('stores', { householdId, ...values })).id;
    await tx.update('stores', id, values);
    return id;
  });

export const deleteStore = (db: LocalDatabase, id: string) =>
  db.write(async (tx) => {
    const using = await tx.orm
      .select({ id: shoppingLists.id })
      .from(shoppingLists)
      .where(eq(shoppingLists.storeId, id));
    for (const list of using) await tx.update('shoppingLists', list.id, { storeId: null });
    await tx.remove('stores', id);
  });
