import type { NewRow, Entities, PantryItem, ShoppingItem } from '@kirja/contracts';
import {
  cleanSum,
  convertMeasure,
  parseIngredient,
  toMeasure,
  upperEnd,
  type Product,
} from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm, Writer } from '@/data/database';
import { tables } from '@/data/tables';
import { loadCatalog } from '@/features/plan/dishes';

/** Everything that changes the pantry. */

export type Location = PantryItem['location'];
export const locations = ['fridge', 'freezer', 'pantry'] as const satisfies readonly Location[];

interface Amount {
  quantity: number | null;
  unit: PantryItem['unit'];
}

const { pantryItems } = tables;

export const loadPantry = async (orm: Orm, householdId: string): Promise<PantryItem[]> =>
  (await orm
    .select()
    .from(pantryItems)
    .where(
      and(eq(pantryItems.householdId, householdId), isNull(pantryItems.deletedAt)),
    )) as PantryItem[];

const cooled = new Set(['meat', 'fish', 'dairy']);

/** Where something usually goes after shopping. */
export function usualLocation(product: Product): Location {
  if (product.aisle === 'frozen') return 'freezer';
  if (cooled.has(product.aisle)) return 'fridge';
  return product.aisle === 'produce' && product.perishability !== 'low' ? 'fridge' : 'pantry';
}

/** `amount` in the unit of `item`, null when nothing is known that converts it. */
function inUnitOf(item: Amount, amount: Amount, product: Product): number | null {
  if (item.quantity === null || amount.quantity === null) return null;
  const one = toMeasure(1, item.unit);
  const value = convertMeasure(toMeasure(amount.quantity, amount.unit), one.kind, product);
  return value === null ? null : value / one.value;
}

interface Keeper {
  householdId: string;
  language: string;
}

/** Adds a purchase to the pantry and returns the item it went to. */
export async function putAway(
  tx: Writer,
  { householdId, language }: Keeper,
  item: Pick<ShoppingItem, 'text' | 'ingredientId'>,
  bought: Amount,
): Promise<string | null> {
  if (bought.quantity !== null && bought.quantity <= 0) return null;
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const product = catalog.find(item.text, item.ingredientId);
  const same = (await loadPantry(tx.orm, householdId)).filter(
    (row) => catalog.find(row.text, row.ingredientId).key === product.key,
  );
  const uncounted = same.find((row) => row.quantity === null);
  if (uncounted) return uncounted.id;
  // Something with a date is an older package, the new one stands next to it.
  for (const row of same.filter((other) => !other.expiresOn && !other.openedOn)) {
    const added = inUnitOf(row, bought, product);
    if (added === null) continue;
    await tx.update('pantryItems', row.id, { quantity: cleanSum(row.quantity! + added) });
    return row.id;
  }
  const created = await tx.insert('pantryItems', {
    householdId,
    ingredientId: product.ingredientId,
    text: item.text,
    ...bought,
    location: usualLocation(product),
    expiresOn: null,
    openedOn: null,
  });
  return created.id;
}

/** Takes a purchase out again, after an item was checked off by mistake. */
export async function takeBack(
  tx: Writer,
  pantryItemId: string,
  bought: Amount,
  checkedAt: number,
): Promise<void> {
  const row = (await tx.load('pantryItems', pantryItemId)) as PantryItem | null;
  if (!row || row.deletedAt !== null) return;
  if (row.quantity === null || bought.quantity === null) {
    // Without amounts only an item that came with this purchase can go.
    if (row.createdAt >= checkedAt - 1000) await tx.remove('pantryItems', row.id);
    return;
  }
  const catalog = await loadCatalog(tx.orm, row.householdId, 'en');
  const amount = inUnitOf(row, bought, catalog.find(row.text, row.ingredientId));
  if (amount !== null) await reduce(tx, row, amount);
}

async function reduce(tx: Writer, row: PantryItem, amount: number): Promise<void> {
  const rest = cleanSum(row.quantity! - amount);
  if (rest > 1e-3) await tx.update('pantryItems', row.id, { quantity: rest });
  else await tx.remove('pantryItems', row.id);
}

/** Understands "500 g Mehl", one item per line. Without a location each goes to its usual one. */
export function addToPantry(
  db: LocalDatabase,
  { householdId, language }: Keeper,
  text: string,
  location: Location | null,
): Promise<string[]> {
  return db.write(async (tx) => {
    const catalog = await loadCatalog(tx.orm, householdId, language);
    const ids: string[] = [];
    for (const line of text.split('\n').map((part) => part.trim())) {
      if (line) ids.push((await tx.insert('pantryItems', parsed(line))).id);
    }
    return ids;

    function parsed(line: string): NewRow<Entities['pantryItems']> {
      const { quantity, unit, name } = parseIngredient(line, language);
      const shown = (name || line).slice(0, 200);
      const product = catalog.find(shown);
      return {
        householdId,
        ingredientId: product.ingredientId,
        text: shown,
        quantity: quantity === null ? null : upperEnd(quantity),
        unit,
        location: location ?? usualLocation(product),
        expiresOn: null,
        openedOn: null,
      };
    }
  });
}

export type PantryChanges = Partial<
  Pick<PantryItem, 'text' | 'quantity' | 'unit' | 'location' | 'expiresOn' | 'openedOn'>
>;

export function changePantryItem(
  db: LocalDatabase,
  { householdId, language }: Keeper,
  id: string,
  changes: PantryChanges,
): Promise<void> {
  return db.write(async (tx) => {
    if (changes.text === undefined) return tx.update('pantryItems', id, changes);
    const catalog = await loadCatalog(tx.orm, householdId, language);
    const { ingredientId } = catalog.find(changes.text);
    return tx.update('pantryItems', id, { ...changes, ingredientId });
  });
}

export const removePantryItem = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.remove('pantryItems', id));

export const restorePantryItem = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.update('pantryItems', id, { deletedAt: null }));

/** Takes used amounts out, given in grams, milliliters or pieces. */
export function deduct(
  db: LocalDatabase,
  uses: readonly { id: string; taken: number }[],
): Promise<void> {
  return db.write(async (tx) => {
    for (const { id, taken } of uses) {
      const row = (await tx.load('pantryItems', id)) as PantryItem | null;
      if (!row || row.deletedAt !== null || row.quantity === null) continue;
      await reduce(tx, row, taken / toMeasure(1, row.unit).value);
    }
  });
}

/** One line of a photographed shelf after a person checked it. */
export interface ScannedLine {
  text: string;
  /** The pantry item it is, null for something new. */
  existing: PantryItem | null;
  /** For existing items: replace the amount, or add to it. */
  mode: 'replace' | 'add';
}

/**
 * Writes a checked photo of the fridge, freezer or cupboard. `replaceAll` also removes what lies
 * in that place in the pantry but was not on the photo. Other places stay as they are.
 */
export function applyScan(
  db: LocalDatabase,
  { householdId, language }: Keeper,
  location: Location,
  lines: readonly ScannedLine[],
  replaceAll: boolean,
): Promise<void> {
  return db.write(async (tx) => {
    const catalog = await loadCatalog(tx.orm, householdId, language);
    const seen = new Set(lines.flatMap((line) => line.existing?.id ?? []));
    if (replaceAll) {
      for (const row of await loadPantry(tx.orm, householdId)) {
        if (row.location === location && !seen.has(row.id)) await tx.remove('pantryItems', row.id);
      }
    }
    for (const { text, existing, mode } of lines) {
      const { quantity, unit, name } = parseIngredient(text, language);
      const shown = (name || text).trim().slice(0, 200);
      if (!shown) continue;
      const amount: Amount = { quantity: quantity === null ? null : upperEnd(quantity), unit };
      const product = catalog.find(shown);
      if (!existing) {
        await tx.insert('pantryItems', {
          householdId,
          ingredientId: product.ingredientId,
          text: shown,
          ...amount,
          location,
          expiresOn: null,
          openedOn: null,
        });
        continue;
      }
      if (mode === 'replace') {
        // A photo that does not tell the amount says nothing about the one that is known.
        if (amount.quantity !== null) await tx.update('pantryItems', existing.id, amount);
        continue;
      }
      const added = inUnitOf(existing, amount, product);
      if (added !== null) {
        await tx.update('pantryItems', existing.id, {
          quantity: cleanSum(existing.quantity! + added),
        });
      } else if (existing.quantity !== null && amount.quantity !== null) {
        // "2 cans" cannot be added to "300 g", both stay visible.
        await tx.insert('pantryItems', {
          householdId,
          ingredientId: product.ingredientId,
          text: shown,
          ...amount,
          location,
          expiresOn: null,
          openedOn: null,
        });
      }
    }
  });
}

/** The photos were only taken to be read. */
export const removeScanPhotos = (db: LocalDatabase, mediaIds: readonly string[]) =>
  db.write(async (tx) => {
    for (const id of mediaIds) await tx.remove('media', id);
  });
