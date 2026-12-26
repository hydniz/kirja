import type { AiInput, DietTag } from '@kirja/contracts';
import { useSyncExternalStore } from 'react';
import { useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';

type Kind = 'create_variant' | 'suggest_improvements' | 'tidy_recipe';
export type RecipeRequest = { [T in Kind]: { task: T; input: AiInput<T> } }[Kind];

/** A variant or suggestions being written for a recipe. Kept until reviewed or dismissed. */
export interface RecipeTask {
  id: string;
  /** The job on the server, null until it was started. Older entries use their id. */
  jobId?: string | null;
  /** Why it could not be started. */
  error?: string | null;
  /** What was asked for, to ask again. */
  request?: RecipeRequest;
  task: Kind;
  recipeId: string;
  /** The version the changes apply to. */
  versionId: string;
  /** What the recipe was read in, and the changes are written in. */
  language?: string;
  createdAt: number;
  dietTags: DietTag[];
  without: string[];
}

export const jobIdOf = (task: RecipeTask): string | null =>
  task.jobId === undefined ? task.id : task.jobId;

export function useRecipeTaskStore() {
  return listStore<RecipeTask>(`ai-tasks:${useUser().id}`);
}

export function useRecipeTasks(recipeId: string): RecipeTask[] {
  const store = useRecipeTaskStore();
  const all = useSyncExternalStore(store.subscribe, store.list, store.list);
  return all.filter((task) => task.recipeId === recipeId);
}
