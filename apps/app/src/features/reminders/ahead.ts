import { addDays, stepAhead, toThaw } from '@kirja/core';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { usePantry } from '@/features/pantry/use-pantry';
import { useCatalog, useMeals } from '@/features/plan/use-plan';
import { readPreference, writePreference } from '@/lib/preferences';
import type { Ahead } from './ahead-alarms';

/** So many days ahead are planned on the device, in case the app stays closed. */
const DAYS_AHEAD = 7;

/** Everything the plan of the next days needs the evening before. */
export function useAhead(today: string, days = DAYS_AHEAD): Ahead[] | undefined {
  const meals = useMeals(addDays(today, 1), addDays(today, days));
  const pantry = usePantry();
  const catalog = useCatalog();
  return useMemo(() => {
    if (!meals || !pantry || !catalog) return undefined;
    const items = pantry.map(({ item }) => item);
    return meals.flatMap(({ entry, version }) => {
      if (!version || entry.isLeftoverMeal) return [];
      const dish = {
        planEntryId: entry.id,
        recipeId: entry.recipeId,
        versionId: version.id,
        title: entry.recipeTitle,
        factor: entry.servings / version.servings,
        lines: version.ingredientGroups.flatMap((group) => group.items),
      };
      const step = stepAhead(version.steps, entry.slot);
      const thaw = toThaw(dish, items, catalog).map(({ name }) => name);
      if (step === null && thaw.length === 0) return [];
      const { id, recipeId, date, recipeTitle: title } = entry;
      return [{ id, recipeId, title, date, step, thaw }];
    });
  }, [meals, pantry, catalog]);
}

const DONE_KEY = 'aheadDone';
const listeners = new Set<() => void>();
/** A dish that moves to another day has to be prepared again. */
const nameOf = ({ id, date }: Ahead) => `${date}/${id}`;

/** What someone on this device has already taken care of. */
export function useAheadDone() {
  const known = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => readPreference(DONE_KEY) ?? '',
    () => '',
  );
  const isDone = useCallback((ahead: Ahead) => known.split(' ').includes(nameOf(ahead)), [known]);
  function finish(list: readonly Ahead[], today: string) {
    // Past days are no longer asked for.
    const kept = known.split(' ').filter((name) => name.slice(0, 10) >= today);
    writePreference(DONE_KEY, [...new Set([...kept, ...list.map(nameOf)])].join(' '));
    for (const listener of listeners) listener();
  }
  return { isDone, finish };
}
