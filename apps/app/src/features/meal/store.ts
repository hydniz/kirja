import type { Step } from '@kirja/contracts';
import { slotKey, type StepChanges } from '@kirja/core';
import { listStore, type ListStore } from '@/lib/list-store';

/**
 * The meal being cooked: several dishes that are ready at the same time. It stays on the device it
 * was made on, like the notes of cook mode. Its timers are shared with all devices.
 */
export interface Meal {
  id: string;
  readyAt: number;
  dishes: MealDish[];
  /** What was begun or done, by `slotKey`. */
  marks: Record<string, StepMark>;
  /** Starts a person chose, by `slotKey`. */
  pins: Record<string, number>;
  pausedAt: number | null;
}

export interface MealDish {
  id: string;
  recipeId: string;
  variantId: string;
  versionId: string;
  title: string;
  servings: number;
  language: string;
  /** As they were when the meal was planned. */
  steps: Step[];
  changes: Record<string, StepChanges>;
}

export interface StepMark {
  startedAt: number;
  doneAt: number | null;
  timers: { stepTimerId: string; timerId: string }[];
}

/** One meal at a time. */
export const mealStore = (userId: string): ListStore<Meal> => listStore<Meal>(`meal:${userId}`);

/** A meal that nobody finished counts as over half a day after it should have been ready. */
const FORGOTTEN_AFTER = 12 * 60 * 60 * 1000;
export const isForgotten = (meal: Meal, now: number) => now - meal.readyAt > FORGOTTEN_AFTER;

/** Takes other dishes or another time. What was done for dishes that stay is kept. */
export function changeMeal(meal: Meal, dishes: MealDish[], readyAt: number): Meal {
  const kept = new Set(dishes.map((dish) => dish.id));
  const ofKept = <T>(values: Record<string, T>) =>
    Object.fromEntries(Object.entries(values).filter(([key]) => kept.has(key.split('/')[0]!)));
  const delta = readyAt - meal.readyAt;
  return {
    ...meal,
    dishes,
    readyAt,
    marks: ofKept(meal.marks),
    // Chosen starts keep their distance to the meal.
    pins: Object.fromEntries(
      Object.entries(ofKept(meal.pins)).map(([key, start]) => [key, start + delta]),
    ),
  };
}

export function changeStep(
  meal: Meal,
  dishId: string,
  stepId: string,
  changes: StepChanges,
): Pick<Meal, 'dishes'> {
  return {
    dishes: meal.dishes.map((dish) =>
      dish.id === dishId
        ? {
            ...dish,
            changes: { ...dish.changes, [stepId]: { ...dish.changes[stepId], ...changes } },
          }
        : dish,
    ),
  };
}

/** Adds what AI found. What a person already set stays. */
export function addFound(
  meal: Meal,
  dishId: string,
  found: Record<string, StepChanges>,
): Pick<Meal, 'dishes'> {
  return {
    dishes: meal.dishes.map((dish) =>
      dish.id === dishId
        ? {
            ...dish,
            changes: Object.fromEntries(
              dish.steps.map(({ id }) => [id, { ...found[id], ...dish.changes[id] }]),
            ),
          }
        : dish,
    ),
  };
}

export function pinStep(meal: Meal, key: string, start: number | null): Pick<Meal, 'pins'> {
  const { [key]: _, ...pins } = meal.pins;
  return { pins: start === null ? pins : { ...pins, [key]: start } };
}

export function markStep(
  meal: Meal,
  key: string,
  change: Partial<StepMark>,
  now: number,
): Pick<Meal, 'marks'> {
  const mark = meal.marks[key] ?? { startedAt: now, doneAt: null, timers: [] };
  return { marks: { ...meal.marks, [key]: { ...mark, ...change } } };
}

export function unmarkStep(meal: Meal, key: string): Pick<Meal, 'marks'> {
  const { [key]: _, ...marks } = meal.marks;
  return { marks };
}

/** Goes on after a pause: work that was under way did not go on meanwhile. */
export function resumed(meal: Meal, now: number): Pick<Meal, 'marks' | 'pausedAt'> {
  const pause = meal.pausedAt === null ? 0 : now - meal.pausedAt;
  return {
    pausedAt: null,
    marks: Object.fromEntries(
      Object.entries(meal.marks).map(([key, mark]) => [
        key,
        mark.doneAt === null ? { ...mark, startedAt: mark.startedAt + pause } : mark,
      ]),
    ),
  };
}

export const isAllDone = (meal: Meal) =>
  meal.dishes.every((dish) =>
    dish.steps.every((step) => meal.marks[slotKey(dish.id, step.id)]?.doneAt != null),
  );
