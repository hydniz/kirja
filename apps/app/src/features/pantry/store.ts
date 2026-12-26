import type { Energy, PantryItem, Price, ShoppingItem } from '@kirja/contracts';
import {
  cleanSum,
  convertMeasure,
  dayOf,
  expectedExpiry,
  parseIngredient,
  toMeasure,
  upperEnd,
  type Product,
} from '@kirja/core';
import type { LocalDatabase, Writer } from '@/data/database';
import { keepFinds } from '@/features/catalog/store';
import { loadCatalog } from '@/features/plan/dishes';
import { loadPantry, watchStaples } from './staples';

/** Everything that changes the pantry. */

export type Location = PantryItem['location'];
export const locations = ['fridge', 'freezer', 'pantry'] as const satisfies readonly Location[];

interface Amount {
  quantity: number | null;
  unit: PantryItem['unit'];
}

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

type Expiry = Pick<PantryItem, 'expiresOn' | 'expiresIsGuess'>;

/** The date printed on the package, or what can be expected of something bought today. */
function expiryOf(product: Product, location: Location, printed?: string | null): Expiry {
  if (printed) return { expiresOn: printed, expiresIsGuess: false };
  const expiresOn = expectedExpiry(product, location, dayOf(Date.now()));
  return { expiresOn, expiresIsGuess: expiresOn === null ? null : true };
}

/** Adds a purchase to the pantry and returns the item it went to. */
export async function putAway(
  tx: Writer,
  { householdId, language }: Keeper,
  item: Pick<ShoppingItem, 'text' | 'ingredientId'>,
  bought: Amount,
  place?: Location,
  printed?: string | null,
): Promise<string | null> {
  if (bought.quantity !== null && bought.quantity <= 0) return null;
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const product = catalog.find(item.text, item.ingredientId);
  const same = (await loadPantry(tx.orm, householdId)).filter(
    (row) => catalog.find(row.text, row.ingredientId).key === product.key,
  );
  const location = place ?? usualLocation(product);
  const uncounted = same.find((row) => row.quantity === null);
  if (uncounted) {
    const expiry = expiryOf(product, place ?? uncounted.location, printed);
    await tx.update('pantryItems', uncounted.id, {
      checkedOn: dayOf(Date.now()),
      // A date someone chose stays, a guess starts anew with the new package.
      ...(printed || uncounted.expiresIsGuess ? expiry : {}),
    });
    return uncounted.id;
  }
  const expiry = expiryOf(product, location, printed);
  // Something with another date is an older package, the new one stands next to it.
  const isAlike = (row: PantryItem) =>
    !row.openedOn && (row.expiresOn === null ? !printed : row.expiresOn === expiry.expiresOn);
  for (const row of same.filter(isAlike)) {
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
    location,
    ...expiry,
    openedOn: null,
    checkedOn: null,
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

export type PantryValues = Pick<
  PantryItem,
  'text' | 'quantity' | 'unit' | 'location' | 'expiresOn' | 'openedOn'
> &
  Partial<Pick<PantryItem, 'expiresIsGuess'>>;

/** Writes something down that is at home. It stands next to older packages of the same thing. */
export function addToPantry(
  db: LocalDatabase,
  { householdId, language }: Keeper,
  values: PantryValues,
): Promise<string> {
  return db.write(async (tx) => {
    const catalog = await loadCatalog(tx.orm, householdId, language);
    const { ingredientId } = catalog.find(values.text);
    return (
      await tx.insert('pantryItems', {
        householdId,
        ingredientId,
        checkedOn: null,
        expiresIsGuess: null,
        ...values,
      })
    ).id;
  });
}

export type PantryChanges = Partial<PantryValues>;

export async function changePantryItem(
  db: LocalDatabase,
  keeper: Keeper,
  id: string,
  changes: PantryChanges,
): Promise<void> {
  const change = async (tx: Writer) => {
    if (changes.text === undefined) return tx.update('pantryItems', id, changes);
    const catalog = await loadCatalog(tx.orm, keeper.householdId, keeper.language);
    const { ingredientId } = catalog.find(changes.text);
    return tx.update('pantryItems', id, { ...changes, ingredientId });
  };
  await db.write((tx) => watchStaples(tx, keeper, () => change(tx)));
}

/** Returns what went on the shopping list because of it, to take it back with the items. */
export const removePantryItems = (
  db: LocalDatabase,
  keeper: Keeper,
  ids: readonly string[],
): Promise<string[]> =>
  db.write((tx) =>
    watchStaples(tx, keeper, async () => {
      for (const id of ids) await tx.remove('pantryItems', id);
    }),
  );

export const restorePantryItems = (
  db: LocalDatabase,
  ids: readonly string[],
  listed: readonly string[],
) =>
  db.write(async (tx) => {
    for (const id of ids) await tx.update('pantryItems', id, { deletedAt: null });
    for (const id of listed) await tx.remove('shoppingItems', id);
  });

/** Someone looked, and it is still there. */
export const confirmPantryItem = (db: LocalDatabase, id: string, today: string) =>
  db.write((tx) => tx.update('pantryItems', id, { checkedOn: today }));

/** Takes used amounts out, given in grams, milliliters or pieces. */
export async function deduct(
  db: LocalDatabase,
  keeper: Keeper,
  uses: readonly { id: string; taken: number }[],
): Promise<void> {
  await db.write((tx) =>
    watchStaples(tx, keeper, async () => {
      for (const { id, taken } of uses) {
        const row = (await tx.load('pantryItems', id)) as PantryItem | null;
        if (!row || row.deletedAt !== null || row.quantity === null) continue;
        await reduce(tx, row, taken / toMeasure(1, row.unit).value);
      }
    }),
  );
}

/** One line of a photographed shelf after a person checked it. */
export interface ScannedLine {
  text: string;
  /** The pantry item it is, null for something new. */
  existing: PantryItem | null;
  /** For existing items: replace the amount, or add to it. */
  mode: 'replace' | 'add';
  energy: Energy | null;
  /** The date printed on the package, null when nobody could read it. */
  expiresOn: string | null;
}

/**
 * Writes a checked photo of the fridge, freezer or cupboard. `replaceAll` also removes what lies
 * in that place in the pantry but was not on the photo. Other places stay as they are.
 */
export async function applyScan(
  db: LocalDatabase,
  keeper: Keeper,
  location: Location,
  lines: readonly ScannedLine[],
  replaceAll: boolean,
): Promise<void> {
  const { householdId, language } = keeper;
  const apply = async (tx: Writer) => {
    const catalog = await loadCatalog(tx.orm, householdId, language);
    const seen = new Set(lines.flatMap((line) => line.existing?.id ?? []));
    if (replaceAll) {
      for (const row of await loadPantry(tx.orm, householdId)) {
        if (row.location === location && !seen.has(row.id)) await tx.remove('pantryItems', row.id);
      }
    }
    for (const { text, existing, mode, energy, expiresOn } of lines) {
      const { quantity, unit, name } = parseIngredient(text, language);
      const shown = (name || text).trim().slice(0, 200);
      if (!shown) continue;
      const amount: Amount = { quantity: quantity === null ? null : upperEnd(quantity), unit };
      if (energy) await keepFinds(tx, { householdId, language }, shown, { energy });
      const product = catalog.find(shown);
      const insert = () =>
        tx.insert('pantryItems', {
          householdId,
          ingredientId: product.ingredientId,
          text: shown,
          ...amount,
          location,
          ...expiryOf(product, location, expiresOn),
          openedOn: null,
          checkedOn: null,
        });
      const read = expiresOn ? { expiresOn, expiresIsGuess: false } : {};
      if (!existing) {
        await insert();
        continue;
      }
      if (mode === 'replace') {
        // A photo that does not tell the amount or the date says nothing about what is known.
        const changes = { ...(amount.quantity === null ? {} : amount), ...read };
        if (Object.keys(changes).length > 0) {
          await tx.update('pantryItems', existing.id, changes);
        }
        continue;
      }
      const isOtherPackage =
        expiresOn && existing.expiresOn && !existing.expiresIsGuess
          ? expiresOn !== existing.expiresOn
          : false;
      const added = isOtherPackage ? null : inUnitOf(existing, amount, product);
      if (added !== null) {
        await tx.update('pantryItems', existing.id, {
          quantity: cleanSum(existing.quantity! + added),
          ...read,
        });
      } else if (existing.quantity !== null && amount.quantity !== null) {
        // "2 cans" cannot be added to "300 g", both stay visible.
        await insert();
      }
    }
  };
  await db.write((tx) => watchStaples(tx, keeper, () => apply(tx)));
}

/** One line of a receipt, or of photos of a purchase, after a person checked it. */
export interface BoughtLine {
  text: string;
  place: Location;
  /** The pantry item it is already, for example because it was checked off the shopping list. */
  existing: PantryItem | null;
  /** Paid for the amount in the text. */
  price: number | null;
  energy?: Energy | null;
  /** The date printed on the package. */
  expiresOn?: string | null;
}

/** Puts a checked purchase into the pantry and remembers what everything cost. */
export function applyPurchase(
  db: LocalDatabase,
  keeper: Keeper,
  lines: readonly BoughtLine[],
  { currency, paidOn }: Pick<Price, 'currency' | 'paidOn'>,
): Promise<void> {
  return db.write(async (tx) => {
    for (const { text, place, existing, price, energy, expiresOn } of lines) {
      const { quantity: read, unit, name } = parseIngredient(text, keeper.language);
      const shown = (name || text).trim().slice(0, 200);
      if (!shown) continue;
      const quantity = read === null ? null : upperEnd(read);
      if (price !== null && quantity !== 0) {
        await keepFinds(tx, keeper, shown, {
          price: { amount: price, currency, quantity: quantity ?? 1, unit, paidOn },
        });
      }
      if (energy) await keepFinds(tx, keeper, shown, { energy });
      if (!existing) {
        const item = { text: shown, ingredientId: null };
        await putAway(tx, keeper, item, { quantity, unit }, place, expiresOn);
      } else if (expiresOn) {
        await tx.update('pantryItems', existing.id, { expiresOn, expiresIsGuess: false });
      }
    }
  });
}

/** The photos were only taken to be read. */
export const removeScanPhotos = (db: LocalDatabase, mediaIds: readonly string[]) =>
  db.write(async (tx) => {
    for (const id of mediaIds) await tx.remove('media', id);
  });
