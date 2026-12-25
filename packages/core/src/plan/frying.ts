import type { IngredientLine, Step } from '@kirja/contracts';
import type { RecipeContent } from '../recipe/content';

/** Oil, lard and clarified butter have more kilocalories than this, butter and nuts less. */
const PURE_FAT_KCAL = 800;
/** Nobody eats that much with one serving, the rest stays in the pan. */
const MUCH_PER_SERVING_G = 45;
/** The food takes up a part of the fat, but not more when the pot is bigger. */
const EATEN_SHARE = 0.15;
const EATEN_PER_SERVING_G = 15;

const deepFrying = /frittier|ausback|ausgebacken|deep[- ]?(fat[- ]?)?fr[yi]/i;
const frying = /brat|brät|\bfr(y|ied|ying)\b/i;

/** What has to be known about a recipe to tell frying fat from the oil in a dressing. */
export type Frying = Pick<RecipeContent, 'servings' | 'steps'>;

/** The part of a fat that is eaten: all of it, unless something is fried in it. */
export function eatenShare(
  line: IngredientLine,
  { grams, kcalPer100, factor }: { grams: number; kcalPer100: number; factor: number },
  { servings, steps }: Frying,
): number {
  if (kcalPer100 < PURE_FAT_KCAL || grams <= 0) return 1;
  const eaters = servings * factor;
  const using = steps.filter((step) => step.ingredientLineIds.includes(line.id));
  const words = [line.displayName, line.preparation, line.note].join(' ');
  const isMeantFor = deepFrying.test(words) || using.some((step) => deepFrying.test(step.text));
  const isHeated = (step: Step) => step.equipment.includes('burner') || frying.test(step.text);
  const isMuch = grams / eaters >= MUCH_PER_SERVING_G;
  const isFrying =
    isMeantFor ||
    (isMuch && (frying.test(words) || (using.length > 0 ? using : steps).some(isHeated)));
  return isFrying ? Math.min(EATEN_SHARE, (EATEN_PER_SERVING_G * eaters) / grams) : 1;
}
