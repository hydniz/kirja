import type { Ingredient, PantryItem, Staple } from '@kirja/contracts';
import { isTyped, supplyOf, typedSource, type Product, type ProductCatalog } from '@kirja/core';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm, Writer } from '@/data/database';
import { tables } from '@/data/tables';
import { keepFinds } from '@/features/catalog/store';
import { loadCatalog } from '@/features/plan/dishes';
import { itemsOf, mainList, writeList, type ListWriter } from '@/features/shopping/write-list';

/** What should always be at home, and how it gets on the shopping list when it runs low. */

const { ingredients, pantryItems } = tables;

export const loadPantry = async (orm: Orm, householdId: string): Promise<PantryItem[]> =>
  (await orm
    .select()
    .from(pantryItems)
    .where(
      and(eq(pantryItems.householdId, householdId), isNull(pantryItems.deletedAt)),
    )) as PantryItem[];

export const loadStaples = async (orm: Orm, householdId: string): Promise<Ingredient[]> =>
  (await orm
    .select()
    .from(ingredients)
    .where(
      and(
        eq(ingredients.householdId, householdId),
        isNotNull(ingredients.staple),
        isNull(ingredients.deletedAt),
      ),
    )) as Ingredient[];

export const nameOfEntry = ({ names }: Pick<Ingredient, 'names'>, language: string): string =>
  (language === 'de' ? (names.de ?? names.en) : (names.en ?? names.de)) ?? names.aliases[0] ?? '';

/** Products that should be there, with what is there of each. */
export function suppliesOf(
  staples: readonly Ingredient[],
  pantry: readonly PantryItem[],
  catalog: ProductCatalog,
  language: string,
) {
  return staples.flatMap(({ staple, ...entry }) => {
    if (!staple) return [];
    const product = catalog.find(nameOfEntry(entry, language), entry.id);
    const there = pantry.filter(
      (item) => catalog.find(item.text, item.ingredientId).key === product.key,
    );
    return [{ product, staple, supply: supplyOf(product, staple, there) }];
  });
}

async function runningOut(tx: Writer, { householdId, language }: ListWriter): Promise<Product[]> {
  const staples = await loadStaples(tx.orm, householdId);
  if (staples.length === 0) return [];
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const pantry = await loadPantry(tx.orm, householdId);
  return suppliesOf(staples, pantry, catalog, language)
    .filter(({ supply }) => supply !== 'enough')
    .map(({ product }) => product);
}

/**
 * Makes a change to the pantry. What runs low by it goes on the main list. Only the moment counts,
 * so that something taken off the list by hand stays off it. Returns ids of new items on the list.
 */
export async function watchStaples(
  tx: Writer,
  keeper: ListWriter,
  change: () => Promise<unknown>,
): Promise<string[]> {
  const before = new Set((await runningOut(tx, keeper)).map(({ key }) => key));
  await change();
  const fresh = (await runningOut(tx, keeper)).filter(({ key }) => !before.has(key));
  if (fresh.length === 0) return [];

  const { householdId, language } = keeper;
  const list = await mainList(tx, householdId);
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const open = (await itemsOf(tx.orm, list.id)).filter((item) => item.checkedAt === null);
  const keyOf = (item: (typeof open)[number]) => catalog.find(item.text, item.ingredientId).key;
  const wanted = new Set(
    open.filter((item) => item.sources.some(isTyped)).map((item) => keyOf(item)),
  );
  const missing = fresh.filter(({ key }) => !wanted.has(key));
  const needs = missing.map((product) => ({ product, source: typedSource(null, null) }));
  await writeList(tx, keeper, list.id, [], new Set(), needs);

  const known = new Set(open.map(({ id }) => id));
  const added: string[] = [];
  for (const item of await itemsOf(tx.orm, list.id)) {
    if (item.checkedAt !== null || !missing.some(({ key }) => key === keyOf(item))) continue;
    if (!known.has(item.id)) added.push(item.id);
    // Dishes only ask for what is not at home. The rest at home should stay there now.
    else await tx.update('shoppingItems', item.id, { ignorePantry: true });
  }
  return added;
}

/** Marks something as always wanted at home, or no longer with null. */
export const setStaple = (
  db: LocalDatabase,
  keeper: ListWriter,
  name: string,
  staple: Staple | null,
) => db.write((tx) => watchStaples(tx, keeper, () => keepFinds(tx, keeper, name, { staple })));
