import { slotKey } from '@kirja/core';
import { expect, test, vi } from 'vitest';
import { fromImport, splitRecipeText } from '@/features/imports/draft';
import {
  changeMeal,
  isAllDone,
  isForgotten,
  markStep,
  pinStep,
  resumed,
  type Meal,
  type MealDish,
} from '@/features/meal/store';
import { nextAction, viewMeal } from '@/features/meal/view';
import { toContent } from '@/features/recipes/editor/draft';

// Storage of the device, not needed to calculate a plan.
vi.mock('@/lib/list-store', () => ({ listStore: () => null }));

let count = 0;
const newId = () => `id${++count}`;
const MINUTE = 60_000;
const NOON = Math.floor(1_800_000_000_000 / MINUTE) * MINUTE;
const kitchen = { cooks: 1, burners: 4, ovens: 1 };

function dish(id: string, steps: string): MealDish {
  const text = `${id}\nIngredients\n1 kg food\nMethod\n${steps}`;
  const content = toContent(fromImport(splitRecipeText(text, 'en'), newId), newId);
  const ids = { recipeId: id, variantId: id, versionId: id };
  return { id, ...ids, title: id, servings: 2, language: 'en', steps: content.steps, changes: {} };
}
const roast = dish('Roast', 'Season the meat.\nRoast for 60 minutes.');
const rice = dish('Rice', 'Simmer for 15 minutes.');
const meal: Meal = {
  id: 'meal',
  readyAt: NOON,
  dishes: [roast, rice],
  marks: {},
  pins: {},
  pausedAt: null,
};
const early = NOON - 3 * 60 * MINUTE;
const season = slotKey('Roast', roast.steps[0]!.id);
const simmer = slotKey('Rice', rice.steps[0]!.id);

test('everything is ready at the same time, the long dish begins first', () => {
  const view = viewMeal(meal, kitchen, [], early);
  expect(view.planned.map(({ dish: { id } }) => id)).toEqual(['Roast', 'Roast', 'Rice']);
  expect(view.readyAt).toBe(NOON);
  expect(view.warnings).toEqual([]);
  expect(nextAction(view)).toMatchObject({ kind: 'start', step: { key: season } });
});

test('what was begun comes first, its timer before it is done', () => {
  const now = NOON - 20 * MINUTE;
  const seasoning = { ...meal, ...markStep(meal, season, {}, now) };
  expect(nextAction(viewMeal(seasoning, kitchen, [], now))).toMatchObject({
    kind: 'done',
    step: { key: season },
  });
  const simmering = { ...meal, ...markStep(meal, simmer, {}, now) };
  expect(nextAction(viewMeal(simmering, kitchen, [], now))).toMatchObject({
    kind: 'timer',
    step: { key: simmer, nextTimer: { durationSec: 900 } },
  });
});

test('a pause does not count as work', () => {
  const begun = { ...meal, ...markStep(meal, season, {}, early), pausedAt: early + MINUTE };
  const after = { ...begun, ...resumed(begun, early + 31 * MINUTE) };
  expect(after.marks[season]!.startedAt).toBe(early + 30 * MINUTE);
  expect(after.pausedAt).toBeNull();
});

test('other dishes or another time keep what still fits', () => {
  const marked = {
    ...meal,
    ...markStep(meal, simmer, { doneAt: early }, early),
    ...pinStep(meal, season, NOON - 100 * MINUTE),
  };
  const later = changeMeal(marked, [roast], NOON + 30 * MINUTE);
  expect(later.marks).toEqual({});
  expect(later.pins).toEqual({ [season]: NOON - 70 * MINUTE });
});

test('ends when every step is done, or is forgotten after half a day', () => {
  const only = { ...meal, dishes: [rice] };
  expect(isAllDone(only)).toBe(false);
  expect(isAllDone({ ...only, ...markStep(only, simmer, { doneAt: NOON }, early) })).toBe(true);
  expect(isForgotten(meal, NOON + 11 * 60 * MINUTE)).toBe(false);
  expect(isForgotten(meal, NOON + 13 * 60 * MINUTE)).toBe(true);
});
