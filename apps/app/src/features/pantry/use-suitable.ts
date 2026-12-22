import type { RankedDish } from '@kirja/core';
import { useTasters } from '@/features/household/use-household';
import { conflictsOf, useShopper } from '@/features/plan/use-plan';
import { useIngredientFacts } from '@/features/recipes/use-recipe';
import type { DishCandidate } from './use-pantry';

/** Tells whether a dish suits everyone who eats along. */
export function useSuitable(tasterIds: readonly string[]): (dish: DishCandidate) => boolean {
  const tasters = useTasters(useShopper()?.householdId ?? '') ?? [];
  const factsOf = useIngredientFacts();
  return ({ version, recipe }) =>
    conflictsOf(version, tasters, tasterIds, recipe.dislikedBy, factsOf).length === 0;
}

/** Of several variants of a recipe only the one that fits best. */
export function bestVariants(ranked: readonly RankedDish<DishCandidate>[]) {
  const seen = new Set<string>();
  return ranked.filter(({ dish }) => {
    if (seen.has(dish.recipeId)) return false;
    seen.add(dish.recipeId);
    return true;
  });
}
