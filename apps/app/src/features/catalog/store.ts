import type { Ingredient } from '@kirja/contracts';
import { sameName, type BaseIngredient } from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm } from '@/data/database';
import { tables } from '@/data/tables';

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

export const addIngredient = (db: LocalDatabase, householdId: string, values: IngredientValues) =>
  db.write(
    async (tx) => (await tx.insert('ingredients', { householdId, baseKey: null, ...values })).id,
  );

export const changeIngredient = (db: LocalDatabase, id: string, values: IngredientValues) =>
  db.write((tx) => tx.update('ingredients', id, values));

export const removeIngredient = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.remove('ingredients', id));

export const restoreIngredient = (db: LocalDatabase, id: string) =>
  db.write((tx) => tx.update('ingredients', id, { deletedAt: null }));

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
