import type { MealPlanEntry } from '@kirja/contracts';
import type { Orm } from '@/data/database';
import { inLanguage, loadVersions } from '@/features/plan/dishes';
import type { MealDish } from './store';

/** A dish chosen for a meal, before its steps are read. */
export interface DishDraft extends Pick<MealPlanEntry, 'recipeId' | 'variantId' | 'versionId'> {
  id: string;
  title: string;
  /** As the recipe is written when left out. */
  servings: number | null;
}

/** Reads the steps of the chosen dishes. Recipes that are not on this device are left out. */
export async function loadMealDishes(
  orm: Orm,
  drafts: readonly DishDraft[],
  language: string,
): Promise<MealDish[]> {
  const versions = await loadVersions(orm, drafts);
  const shown = await inLanguage(orm, [...new Set(versions.values())], language);
  return drafts.flatMap((draft): MealDish[] => {
    const version = versions.get(draft);
    const content = version && shown.get(version.id);
    if (!content) return [];
    return [
      {
        id: draft.id,
        recipeId: draft.recipeId,
        variantId: version.variantId,
        versionId: version.id,
        title: content.title,
        servings: draft.servings ?? content.servings,
        language: content.language,
        steps: content.steps,
        changes: {},
      },
    ];
  });
}
