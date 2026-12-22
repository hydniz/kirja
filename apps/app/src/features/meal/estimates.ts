import type { AiResult, RecipeText } from '@kirja/contracts';
import { changesFromStructure } from '@kirja/core';
import { eq } from 'drizzle-orm';
import { useSyncExternalStore } from 'react';
import { tables } from '@/data/tables';
import { toRecipeText } from '@/features/ai/recipe-text';
import { useJobQueue, type QueuedJob } from '@/features/ai/use-job-queue';
import { inLanguage } from '@/features/plan/dishes';
import { useApp, useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';
import type { RecipeVersion } from '@kirja/contracts';
import { addFound, mealStore, type MealDish } from './store';

/** A dish whose missing times AI looks for. The id is the one of the dish in the meal. */
interface Estimate extends QueuedJob {
  recipe: RecipeText;
}

const estimateStore = (userId: string) => listStore<Estimate>(`meal-estimates:${userId}`);

export function useEstimates() {
  const { db } = useApp();
  const store = estimateStore(useUser().id);
  const list = useSyncExternalStore(store.subscribe, store.list, store.list);

  async function start(dishes: readonly MealDish[]) {
    for (const old of store.list()) store.remove(old.id);
    for (const dish of dishes) {
      const [version] = (await db.orm
        .select()
        .from(tables.recipeVersions)
        .where(eq(tables.recipeVersions.id, dish.versionId))) as RecipeVersion[];
      if (!version) continue;
      const shown = (await inLanguage(db.orm, [version], dish.language)).get(version.id)!;
      const recipe = toRecipeText(shown);
      store.add({ id: dish.id, recipe, jobId: null, state: 'waiting', error: null });
    }
  }
  return {
    start,
    busy: list.some(({ state }) => state === 'waiting' || state === 'reading'),
    error: list.find(({ state }) => state === 'failed')?.error ?? null,
  };
}

/** Takes found times into the meal, whatever screen is open. */
export function useEstimateQueue(): void {
  const { id: userId } = useUser();
  const store = estimateStore(userId);
  const meals = mealStore(userId);
  useJobQueue({
    store,
    photosOf: () => [],
    requestOf: ({ recipe }) => ({ task: 'infer_step_structure', input: { recipe } }),
    onAnswer: ({ id }, job) => {
      store.remove(id);
      const meal = meals.list().find(({ dishes }) => dishes.some((dish) => dish.id === id));
      const dish = meal?.dishes.find((entry) => entry.id === id);
      if (!meal || !dish) return;
      const { steps } = job.result as AiResult<'infer_step_structure'>;
      meals.update(meal.id, addFound(meal, id, changesFromStructure(dish.steps, steps)));
    },
  });
}
