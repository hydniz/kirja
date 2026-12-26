import { expect, test } from 'vitest';
import { meatlessTags } from './diet';
import { matchesFilter, noFilter, type RecipeSummary } from './library';

test('finds meatless recipes by their ingredients', () => {
  expect(meatlessTags([[], ['gluten']])).toEqual(['vegetarian', 'vegan']);
  expect(meatlessTags([['dairy', 'animal'], []])).toEqual(['vegetarian']);
  expect(meatlessTags([['meat'], []])).toEqual([]);
  // Nothing is claimed about what is not known.
  expect(meatlessTags([[], null])).toEqual([]);
  expect(meatlessTags([])).toEqual([]);
});

test('a vegan recipe is vegetarian too', () => {
  const recipe = { dietTags: ['vegan'], searchText: '' } as unknown as RecipeSummary;
  const fits = (tag: 'vegetarian' | 'nut_free') =>
    matchesFilter(recipe, { ...noFilter, dietTags: [tag] }, new Map(), 0);
  expect(fits('vegetarian')).toBe(true);
  expect(fits('nut_free')).toBe(false);
});
