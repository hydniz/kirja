import type { DietTag, IngredientFlag, IngredientLine } from '@kirja/contracts';
import { joined, normalize } from '../text';

const conflicts: Record<DietTag, readonly IngredientFlag[]> = {
  vegan: ['meat', 'fish', 'animal', 'dairy', 'egg'],
  vegetarian: ['meat', 'fish'],
  gluten_free: ['gluten'],
  lactose_free: ['lactose'],
  nut_free: ['nuts'],
  low_carb: ['high_carb'],
};

/** Whether something with these flags may be on the plate of someone with these diets. */
export const suitsDiet = (diets: readonly DietTag[], flags: readonly IngredientFlag[]): boolean =>
  !diets.some((diet) => conflicts[diet].some((flag) => flags.includes(flag)));

export interface DietWarning {
  lineId: string;
  name: string;
  ingredientId: string | null;
  /** The promised diet this ingredient breaks, null when it is on the list of avoided ones. */
  dietTag: DietTag | null;
  excluded: string | null;
  /** What about the ingredient breaks the diet. */
  flags: IngredientFlag[];
}

export interface DietRules {
  dietTags: readonly DietTag[];
  excludedIngredients: readonly string[];
}

/** Ingredients that do not fit what a variant promises or what a person eats. */
export function checkDiet(
  rules: DietRules,
  lines: readonly IngredientLine[],
  flagsFor: (line: IngredientLine) => readonly IngredientFlag[],
): DietWarning[] {
  const warnings: DietWarning[] = [];
  for (const line of lines) {
    const flags = flagsFor(line);
    const base = { lineId: line.id, name: line.displayName, ingredientId: line.ingredientId };
    for (const dietTag of rules.dietTags) {
      // Vegan includes vegetarian, one warning is enough.
      if (dietTag === 'vegetarian' && rules.dietTags.includes('vegan')) continue;
      const broken = conflicts[dietTag].filter((flag) => flags.includes(flag));
      if (broken.length > 0) {
        warnings.push({ ...base, dietTag, excluded: null, flags: broken });
      }
    }
    for (const excluded of rules.excludedIngredients) {
      if (mentions(line.displayName, excluded)) {
        warnings.push({ ...base, dietTag: null, excluded, flags: [] });
      }
    }
  }
  return warnings;
}

/**
 * Vegetarian and vegan as far as the ingredients tell, for finding recipes nobody marked. Null
 * stands for an unknown ingredient, then nothing is claimed. Diets that people need for their
 * health are left out: those have to be promised by a person.
 */
export function meatlessTags(flags: readonly (readonly IngredientFlag[] | null)[]): DietTag[] {
  if (flags.length === 0) return [];
  const fits = (tag: DietTag) =>
    flags.every((known) => known && !conflicts[tag].some((flag) => known.includes(flag)));
  return (['vegetarian', 'vegan'] as const).filter(fits);
}

/** Whether a name contains an ingredient, also as part of a compound like "Haselnusskerne". */
export function mentions(name: string, ingredient: string): boolean {
  const wanted = normalize(ingredient);
  if (wanted === '') return false;
  const text = normalize(name);
  // Short words only as a whole, otherwise "Ei" is found in "Reis".
  if (wanted.length < 4) return text.split(' ').includes(wanted);
  const root = wanted.replace(/(?:en|e|n|s)$/, '');
  return text.includes(root) || joined(name).includes(root.replaceAll(' ', ''));
}
