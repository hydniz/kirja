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

/** The pinned version, or the latest one. */
export function shownVersion<V extends Pick<RecipeVersion, 'id' | 'variantId' | 'number'>>(
  variant: Pick<Row<Entities['recipeVariants']>, 'id' | 'bestVersionId'>,
  versions: readonly V[],
): V | undefined {
  const own = versions.filter((version) => version.variantId === variant.id);
  return (
    own.find((version) => version.id === variant.bestVersionId) ??
    own.reduce<V | undefined>((a, b) => (a && a.number > b.number ? a : b), undefined)
  );
}

export const ingredientLines = (content: Pick<RecipeContent, 'ingredientGroups'>) =>
  content.ingredientGroups.flatMap((group): IngredientLine[] => group.items);

/** Total time as given, or the sum of what is known. Null when nothing is. */
export function totalMinutes({ totalMin, prepMin, activeMin, passiveMin }: RecipeContent['times']) {
  if (totalMin !== null) return totalMin;
  const sum = (prepMin ?? 0) + (activeMin ?? 0) + (passiveMin ?? 0);
  return sum > 0 ? sum : null;
}

export interface TimeSplit {
  total: number | null;
  /** Minutes the cook is busy, preparation included. */
  work: number | null;
  /** Minutes the dish only waits, for example while a dough rises. */
  wait: number | null;
}

/** Minutes of the waiting timers in the steps, lower ends of ranges. */
export function waitingMinutes(steps: RecipeContent['steps']) {
  const seconds = steps
    .flatMap((step) => step.timers)
    .filter((timer) => timer.kind === 'passive')
    .reduce((sum, timer) => sum + timer.durationSec, 0);
  return Math.round(seconds / 60);
}

/**
 * Working and waiting time. Times the author gave win. Without them waiting comes from the
 * waiting timers of the steps, and working is what is left of the total.
 */
export function timeSplit({ times, steps }: Pick<RecipeContent, 'times' | 'steps'>): TimeSplit {
  const { totalMin, prepMin, activeMin, passiveMin } = times;
  let total = totalMinutes(times);
  let work = prepMin === null && activeMin === null ? null : (prepMin ?? 0) + (activeMin ?? 0);
  let wait = passiveMin;
  if (wait === null && work !== null && totalMin !== null) {
    wait = totalMin > work ? totalMin - work : null;
  }
  if (wait === null) {
    wait = waitingMinutes(steps) || null;
    // The total was only the working time so far.
    if (wait !== null && work !== null && totalMin === null) total = work + wait;
  }
  if (work === null && wait !== null && total !== null) work = total > wait ? total - wait : null;
  // Nothing to tell apart when all of it is work or all of it is waiting.
  if (!wait || !work) return { total, work: null, wait: null };
  return { total, work, wait };
}
