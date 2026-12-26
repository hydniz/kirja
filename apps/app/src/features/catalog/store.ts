import type { Energy, Ingredient, Package, Price, Staple } from '@kirja/contracts';
import {
  baseIngredients,
  isBuiltIn,
  mergeInto,
  sameName,
  type BaseIngredient,
  type DuplicatePair,
} from '@kirja/core';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm, Writer } from '@/data/database';
import { tables } from '@/data/tables';
import { loadCatalog } from '@/features/plan/dishes';
import { newIngredient } from '@/features/recipes/store';

/** Everything that changes the ingredient catalog of a household by hand. */

export type IngredientValues = Pick<
  Ingredient,
  | 'names'
  | 'aisle'
  | 'flags'
  | 'perishability'
  | 'densityGPerMl'
  | 'pieceWeightG'
  | 'defaultUnit'
  | 'origin'
>;

const { ingredients } = tables;

/** What the household added. Copies of built-in entries are left out, those are shown anyway. */
export const loadOwnIngredients = async (orm: Orm, householdId: string): Promise<Ingredient[]> =>
  (
    (await orm
      .select()
      .from(ingredients)
      .where(
        and(eq(ingredients.householdId, householdId), isNull(ingredients.deletedAt)),
      )) as Ingredient[]
  ).filter((entry) => entry.baseKey === null);

/** An own entry in place of a built-in one keeps what was found out about that. */
export const addIngredient = (db: LocalDatabase, householdId: string, values: IngredientValues) =>
  db.write(async (tx) => {
    const { de, en } = values.names;
    const catalog = await loadCatalog(tx.orm, householdId, de === null ? 'en' : 'de');
    const { price, energy, staple, ingredientId } = catalog.find(de ?? en ?? '');
    const known = ingredientId
      ? ((await tx.load('ingredients', ingredientId)) as Ingredient)
      : null;
    const row = await tx.insert('ingredients', {
      householdId,
      baseKey: null,
      price,
      energy,
      staple,
      packages: known?.packages ?? null,
      ...values,
    });
    return row.id;
  });

export const changeIngredient = (db: LocalDatabase, id: string, values: IngredientValues) =>
  db.write((tx) => tx.update('ingredients', id, values));

export const removeIngredient = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.remove('ingredients', id));

export const restoreIngredient = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.update('ingredients', id, { deletedAt: null }));

/**
 * Makes an entry a part of another one. Recipes, lists and the pantry find it by its name, which
 * the other one takes over. Returns what takes the merge back.
 */
export async function mergeIngredients(
  db: LocalDatabase,
  householdId: string,
  language: string,
  { from, into }: DuplicatePair,
): Promise<() => Promise<void>> {
  const { id, before } = await db.write(async (tx) => {
    const rows = (await tx.orm
      .select()
      .from(ingredients)
      .where(
        and(eq(ingredients.householdId, householdId), isNull(ingredients.deletedAt)),
      )) as Ingredient[];
    const existing = rows.find((row) =>
      isBuiltIn(into) ? row.baseKey === into.key : row.id === into.id,
    );
    const target =
      existing ??
      (await tx.insert(
        'ingredients',
        newIngredient(householdId, from.names.de ?? '', language, isBuiltIn(into) ? into : null),
      ));
    await tx.update('ingredients', target.id, mergeInto(target, from));
    await tx.remove('ingredients', from.id);
    return { id: target.id, before: existing ?? null };
  });
  return () =>
    db.write(async (tx) => {
      await tx.update('ingredients', from.id, { deletedAt: null });
      if (!before) return tx.remove('ingredients', id);
      const { names, aisle, flags, perishability, densityGPerMl, pieceWeightG } = before;
      const { defaultUnit, price, energy, staple, packages, origin } = before;
      await tx.update('ingredients', id, {
        ...{ names, aisle, flags, perishability, densityGPerMl, pieceWeightG },
        ...{ defaultUnit, price, energy, staple, packages, origin },
      });
    });
}

/** An own entry that already has one of the names. */
export const findDuplicate = (
  own: readonly Ingredient[],
  { de, en }: Pick<Ingredient['names'], 'de' | 'en'>,
  except: string | null,
): Ingredient | undefined =>
  own.find(
    (entry) =>
      entry.id !== except && [de, en].some((name) => name !== null && sameName(name, entry.names)),
  );

export const valuesOfBase = ({
  de,
  en,
  aliases,
  aisle,
  flags,
  perishability,
  densityGPerMl,
  pieceWeightG,
  defaultUnit,
}: BaseIngredient): IngredientValues => ({
  names: { de, en, aliases },
  aisle,
  flags,
  perishability,
  densityGPerMl,
  pieceWeightG,
  defaultUnit,
  origin: 'user',
});

interface Keeper {
  householdId: string;
  language: string;
}

const loadPackages = async (orm: Orm, householdId: string) =>
  (await orm
    .select({ id: ingredients.id, packages: ingredients.packages })
    .from(ingredients)
    .where(
      and(
        eq(ingredients.householdId, householdId),
        isNotNull(ingredients.packages),
        isNull(ingredients.deletedAt),
      ),
    )) as Pick<Ingredient, 'id' | 'packages'>[];

/** What the household wrote down about a package the last time it was scanned. */
export async function findPackage(
  orm: Orm,
  householdId: string,
  code: string,
): Promise<Package | null> {
  const rows = await loadPackages(orm, householdId);
  return (
    rows.flatMap(({ packages }) => packages ?? []).find((entry) => entry.code === code) ?? null
  );
}

/** What someone found out about an ingredient. Undefined leaves a value as it is. */
export interface IngredientFinds {
  price?: Price | null;
  energy?: Energy | null;
  staple?: Staple | null;
  /** A package with a barcode that belongs to it. */
  package?: Package;
}

/** Enough for every brand someone buys of the same thing. */
const MAX_PACKAGES = 50;

/**
 * Keeps the price and the energy of an ingredient, by the name it is known by. Older receipts do
 * not replace newer ones, and a guess does not replace what was read or typed.
 */
export async function keepFinds(
  tx: Writer,
  { householdId, language }: Keeper,
  name: string,
  finds: IngredientFinds,
): Promise<void> {
  const catalog = await loadCatalog(tx.orm, householdId, language);
  const product = catalog.find(name);
  const changes: Omit<IngredientFinds, 'package'> & { packages?: Package[] } = {};
  if (
    finds.price !== undefined &&
    !(finds.price && product.price && finds.price.paidOn < product.price.paidOn)
  ) {
    changes.price = finds.price;
  }
  if (
    finds.energy !== undefined &&
    !(finds.energy?.isEstimate && product.energy && !product.energy.isEstimate)
  ) {
    changes.energy = finds.energy;
  }
  if (finds.staple !== undefined) changes.staple = finds.staple;
  if (finds.package) {
    const { code } = finds.package;
    const others = (list: Package[] | null) => (list ?? []).filter((entry) => entry.code !== code);
    const isOwn = product.isKnown && product.ingredientId;
    let own: Package[] = [];
    // A number stands for one product. The name that was given last counts.
    for (const row of await loadPackages(tx.orm, householdId)) {
      if (isOwn && row.id === product.ingredientId) own = others(row.packages);
      else if (row.packages?.some((entry) => entry.code === code)) {
        await tx.update('ingredients', row.id, { packages: others(row.packages) });
      }
    }
    changes.packages = [...own, finds.package].slice(-MAX_PACKAGES);
  }
  if (Object.keys(changes).length === 0) return;
  if (product.isKnown && product.ingredientId) {
    return tx.update('ingredients', product.ingredientId, changes);
  }
  const base = product.isKnown
    ? (baseIngredients.find((entry) => entry.key === product.baseKey) ?? null)
    : null;
  const { aisle, flags, perishability, densityGPerMl, pieceWeightG, defaultUnit } = product;
  await tx.insert('ingredients', {
    ...newIngredient(householdId, name.slice(0, 120), language, base),
    // Something similar tells more than nothing: "Buchweizenmehl" lies next to the flour.
    ...(base ? {} : { aisle, flags, perishability, densityGPerMl, pieceWeightG, defaultUnit }),
    ...changes,
  });
}

export const saveFinds = (
  db: LocalDatabase,
  keeper: Keeper,
  name: string,
  finds: IngredientFinds,
) => db.write((tx) => keepFinds(tx, keeper, name, finds));
