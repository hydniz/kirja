import type { Entities, IngredientLine, Row } from '@kirja/contracts';

export type RecipeVersion = Row<Entities['recipeVersions']>;
export type RecipeTranslation = Row<Entities['recipeTranslations']>;

/** What a cook reads and edits, without who made it and when. */
export type RecipeContent = Pick<
  RecipeVersion,
  | 'language'
  | 'title'
  | 'description'
  | 'servings'
  | 'yieldText'
  | 'difficulty'
  | 'times'
  | 'pan'
  | 'ingredientGroups'
  | 'steps'
  | 'notes'
>;

export const ingredientLines = (content: Pick<RecipeContent, 'ingredientGroups'>) =>
  content.ingredientGroups.flatMap((group): IngredientLine[] => group.items);

/** Total time as given, or the sum of what is known. Null when nothing is. */
export function totalMinutes({ totalMin, prepMin, activeMin, passiveMin }: RecipeContent['times']) {
  if (totalMin !== null) return totalMin;
  const sum = (prepMin ?? 0) + (activeMin ?? 0) + (passiveMin ?? 0);
  return sum > 0 ? sum : null;
}
