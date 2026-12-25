import type { DietTag } from '@kirja/contracts';
import { useSyncExternalStore } from 'react';
import { useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';

/** A variant or suggestions being written for a recipe. Kept until reviewed or dismissed. */
export interface RecipeTask {
  /** The id of the job on the server. */
  id: string;
  task: 'create_variant' | 'suggest_improvements' | 'tidy_recipe';
  recipeId: string;
  /** The version the changes apply to. */
  versionId: string;
  /** What the recipe was read in, and the changes are written in. */
  language?: string;
  createdAt: number;
  dietTags: DietTag[];
  without: string[];
}

export function useRecipeTaskStore() {
  return listStore<RecipeTask>(`ai-tasks:${useUser().id}`);
}

export function useRecipeTasks(recipeId: string): RecipeTask[] {
  const store = useRecipeTaskStore();
  const all = useSyncExternalStore(store.subscribe, store.list, store.list);
  return all.filter((task) => task.recipeId === recipeId);
}
