import type { Step } from '@kirja/contracts';
import { builtInCategories } from '../catalog/categories';
import type { CollectionRecipe } from './recipe-file';

export interface CollectionTarget {
  label: string;
  count: number;
  /** Lowest count that is enough. */
  min: number;
  /** Highest count that is still fine, for shares of the whole. */
  max?: number;
}

const OVERNIGHT_SEC = 8 * 60 * 60;

/**
 * Counts what the collection covers, against the targets of the full collection. Each count is a
 * number of recipes unless the label says otherwise.
 */
export function collectionStats(
  recipes: readonly CollectionRecipe[],
  menuCount: number,
): CollectionTarget[] {
  const main = (recipe: CollectionRecipe) => recipe.variants[0]!.content;
  const steps = (recipe: CollectionRecipe): Step[] => main(recipe).steps;
  const lines = (recipe: CollectionRecipe) =>
    main(recipe).ingredientGroups.flatMap((group) => group.items);
  const count = (test: (recipe: CollectionRecipe) => boolean) => recipes.filter(test).length;
  const anyStep = (test: (step: Step) => boolean) => (recipe: CollectionRecipe) =>
    steps(recipe).some(test);
  const anyLine =
    (test: (line: ReturnType<typeof lines>[number]) => boolean) => (recipe: CollectionRecipe) =>
      lines(recipe).some(test);
  const fits = (tag: 'vegan' | 'vegetarian') => (recipe: CollectionRecipe) =>
    recipe.variants.some(
      (variant) =>
        variant.dietTags.includes(tag) ||
        (tag === 'vegetarian' && variant.dietTags.includes('vegan')),
    );
  const share = (difficulty: string) => count((recipe) => main(recipe).difficulty === difficulty);
  const total = recipes.length;
  const percent = (low: number, high: number) => ({
    min: Math.ceil((total * low) / 100),
    max: Math.floor((total * high) / 100),
  });
  const ovenMode = (mode: string) => anyStep((step) => step.temperature?.ovenMode === mode);
  const pan = (shape: string) => (recipe: CollectionRecipe) => main(recipe).pan?.shape === shape;

  const targets: CollectionTarget[] = [
    { label: 'recipes', count: total, min: 80 },
    { label: 'easy (30 to 50 %)', count: share('easy'), ...percent(30, 50) },
    { label: 'medium (25 to 45 %)', count: share('medium'), ...percent(25, 45) },
    { label: 'hard (15 to 35 %)', count: share('hard'), ...percent(15, 35) },
    { label: 'german recipes', count: count((r) => r.categoryKeys.includes('german')), min: 25 },
    ...builtInCategories.map((category) => ({
      label: `${category.facet} ${category.key}`,
      count: count((recipe) => recipe.categoryKeys.includes(category.key)),
      min: 3,
    })),
    { label: 'vegetarian', count: count(fits('vegetarian')), min: 20 },
    { label: 'vegan', count: count(fits('vegan')), min: 10 },
    {
      label: 'timers with a range',
      count: count(anyStep((step) => step.timers.some((timer) => timer.maxDurationSec !== null))),
      min: 3,
    },
    {
      label: 'active and passive timers',
      count: count(
        (recipe) =>
          anyStep((step) => step.timers.some((timer) => timer.kind === 'active'))(recipe) &&
          anyStep((step) => step.timers.some((timer) => timer.kind === 'passive'))(recipe),
      ),
      min: 3,
    },
    {
      label: 'overnight or longer',
      count: count(
        anyStep((step) =>
          step.timers.some((timer) => (timer.maxDurationSec ?? timer.durationSec) >= OVERNIGHT_SEC),
        ),
      ),
      min: 3,
    },
    {
      label: 'parallel steps with can_hold_min',
      count: count(
        (recipe) =>
          anyStep((step) => step.dependsOnStepIds !== null)(recipe) &&
          anyStep((step) => step.canHoldMin !== null)(recipe),
      ),
      min: 3,
    },
    { label: 'oven top_bottom', count: count(ovenMode('top_bottom')), min: 3 },
    { label: 'oven fan', count: count(ovenMode('fan')), min: 3 },
    { label: 'oven grill', count: count(ovenMode('grill')), min: 3 },
    {
      label: 'written in °F',
      count: count(anyStep((step) => step.temperature?.unit === 'F')),
      min: 3,
    },
    { label: 'baking with a pan', count: count((r) => main(r).pan !== null), min: 3 },
    { label: 'pan round', count: count(pan('round')), min: 1 },
    { label: 'pan rect', count: count(pan('rect')), min: 1 },
    { label: 'pan square', count: count(pan('square')), min: 1 },
    {
      label: 'named ingredient groups',
      count: count((r) => main(r).ingredientGroups.filter((group) => group.name).length >= 2),
      min: 3,
    },
    { label: 'optional ingredients', count: count(anyLine((line) => line.optional)), min: 3 },
    {
      label: 'amount ranges',
      count: count(anyLine((line) => typeof line.quantity === 'object' && line.quantity !== null)),
      min: 3,
    },
    {
      label: 'pieces',
      count: count(anyLine((line) => line.unit === null && line.quantity !== null)),
      min: 3,
    },
    {
      label: 'spoons',
      count: count(anyLine((line) => line.unit === 'tbsp' || line.unit === 'tsp')),
      min: 3,
    },
    { label: 'pinch', count: count(anyLine((line) => line.unit === 'pinch')), min: 3 },
    { label: 'to taste', count: count(anyLine((line) => line.quantity === null)), min: 3 },
    {
      label: 'oven and burner',
      count: count(
        (recipe) =>
          anyStep((step) => step.equipment.includes('oven'))(recipe) &&
          anyStep((step) => step.equipment.includes('burner'))(recipe),
      ),
      min: 3,
    },
    { label: 'with variants', count: count((r) => r.variants.length > 1), min: 15 },
    { label: 'third language', count: count((r) => r.languages.length > 2), min: 5 },
    { label: 'menus', count: menuCount, min: 6 },
  ];
  return targets;
}

export const isMet = (target: CollectionTarget) =>
  target.count >= target.min && (target.max === undefined || target.count <= target.max);
