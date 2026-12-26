import type { RecipeVersion, Taster } from '@kirja/contracts';
import { ingredientLines, totalsOf, type ProductCatalog } from '@kirja/core';
import type { PlannedMeal } from './use-plan';

/** Kilocalories of one serving, with whether something could not be counted. */
function servingEnergy(version: RecipeVersion, catalog: ProductCatalog) {
  const { energy } = totalsOf(ingredientLines(version), 1, catalog, version);
  if (energy.counted === 0 || version.servings <= 0) return null;
  return { kcal: energy.value / version.servings, isComplete: energy.missing.length === 0 };
}

export interface DayEnergy {
  /** One entry when everyone eats the same, otherwise one for each person. */
  people: { name: string | null; kcal: number }[];
  isComplete: boolean;
}

/** What one person gets with one serving of every dish of a day. Null when nothing is known. */
export function energyOfDay(
  meals: readonly Pick<PlannedMeal, 'entry' | 'version'>[],
  tasters: readonly Pick<Taster, 'id' | 'name'>[],
  catalog: ProductCatalog,
): DayEnergy | null {
  let isComplete = true;
  const dishes = meals.flatMap(({ entry, version }) => {
    const energy = version && servingEnergy(version, catalog);
    if (!energy?.isComplete) isComplete = false;
    return energy ? [{ tasterIds: entry.tasterIds, kcal: energy.kcal }] : [];
  });
  if (dishes.length === 0) return null;
  const sumFor = (id: string | null) =>
    dishes
      .filter(({ tasterIds }) => tasterIds.length === 0 || (id !== null && tasterIds.includes(id)))
      .reduce((sum, { kcal }) => sum + kcal, 0);
  // A dish without names is for everyone, so all of them get a sum of their own.
  const isForAll = dishes.some(({ tasterIds }) => tasterIds.length === 0);
  const planned = new Set(meals.flatMap(({ entry }) => entry.tasterIds));
  const people = tasters
    .filter(({ id }) => planned.size > 0 && (isForAll || planned.has(id)))
    .map(({ id, name }) => ({ name, kcal: sumFor(id) }))
    .filter(({ kcal }) => kcal > 0);
  const isSame = people.every(({ kcal }) => Math.abs(kcal - people[0]!.kcal) < 1);
  if (people.length === 0) {
    // Nobody was named, or only people who are no longer there.
    const kcal = dishes.reduce((sum, dish) => sum + dish.kcal, 0);
    return { people: [{ name: null, kcal }], isComplete };
  }
  return { people: isSame ? [{ name: null, kcal: people[0]!.kcal }] : people, isComplete };
}
