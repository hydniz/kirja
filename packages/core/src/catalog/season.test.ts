import { expect, test } from 'vitest';
import { baseIngredients } from './base-ingredients';
import { hasSeason, isInSeason, seasonalKeys } from './season';

test('every season belongs to a built-in ingredient', () => {
  const known = new Set(baseIngredients.map(({ key }) => key));
  expect(seasonalKeys.filter((key) => !known.has(key))).toEqual([]);
});

test('knows seasons in one part of the year, over the new year and twice a year', () => {
  expect([3, 4, 6, 7].map((month) => hasSeason('Spargel', month))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect([10, 11, 1, 3].map((month) => hasSeason('Grünkohl', month))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect([5, 7, 10].map((month) => hasSeason('spinach', month))).toEqual([true, false, true]);
  expect(hasSeason('Zitronen', 1)).toBeNull();
  expect(hasSeason('Dosentomaten', 1)).toBeNull();
});

test('a recipe needs something in season and nothing out of season', () => {
  expect(isInSeason(['Erdbeeren', 'Zucker'], 6)).toBe(true);
  expect(isInSeason(['Erdbeeren', 'Grünkohl'], 6)).toBe(false);
  expect(isInSeason(['Mehl', 'Zucker'], 6)).toBe(false);
});
