import type { IngredientLine } from '@kirja/contracts';
import { ProductCatalog } from '@kirja/core';
import { describe, expect, test } from 'vitest';
import { energyOfDay } from '@/features/plan/day-energy';

const catalog = new ProductCatalog([], 'de');
const people = [
  { id: 'anna', name: 'Anna' },
  { id: 'ben', name: 'Ben' },
];

type Meals = Parameters<typeof energyOfDay>[0];
/** For two, with 100 g of sugar for everyone. */
const meal = (tasterIds: string[], ...more: string[]) => {
  const lines: IngredientLine[] = ['Zucker', ...more].map((displayName) => ({
    id: displayName,
    quantity: 200,
    unit: 'g',
    ingredientId: null,
    displayName,
    preparation: null,
    optional: false,
    note: null,
  }));
  return {
    entry: { tasterIds, servings: 8 },
    version: {
      title: '',
      servings: 2,
      steps: [],
      ingredientGroups: [{ name: null, items: lines }],
    },
  } as unknown as Meals[number];
};
const sugar = energyOfDay([meal([])], people, catalog)!.people[0]!.kcal;

describe('energy of a day', () => {
  test('is that of one serving, however many are cooked', () => {
    expect(sugar).toBeGreaterThan(350);
    expect(sugar).toBeLessThan(450);
  });

  test('is one number when everyone eats the same', () => {
    const day = energyOfDay([meal(['anna', 'ben']), meal(['anna', 'ben'])], people, catalog);
    expect(day).toEqual({ people: [{ name: null, kcal: sugar * 2 }], isComplete: true });
  });

  test('is told for each person when they eat different dishes', () => {
    const own = energyOfDay([meal(['anna', 'ben']), meal(['anna'])], people, catalog);
    const shared = energyOfDay([meal([]), meal(['anna'])], people, catalog);
    const expected = [
      { name: 'Anna', kcal: sugar * 2 },
      { name: 'Ben', kcal: sugar },
    ];
    expect(own?.people).toEqual(expected);
    expect(shared?.people).toEqual(expected);
  });

  test('says when something is not counted, and nothing without dishes', () => {
    expect(energyOfDay([meal([], 'Einhornstaub')], people, catalog)?.isComplete).toBe(false);
    const gone = { ...meal([]), version: null };
    expect(energyOfDay([meal([]), gone], people, catalog)?.isComplete).toBe(false);
    expect(energyOfDay([gone], people, catalog)).toBeNull();
    expect(energyOfDay([], people, catalog)).toBeNull();
  });
});
