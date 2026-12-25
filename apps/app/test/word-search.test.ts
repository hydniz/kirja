import { noFilter } from '@kirja/core';
import { expect, test } from 'vitest';
import { filterFrom, isSentence } from '@/features/library/word-search';

const nothing = {
  search: '',
  minMinutes: null,
  maxMinutes: null,
  difficulties: [],
  dietTags: [],
  withIngredients: [],
  withoutIngredients: [],
  categories: [],
  minRating: null,
  cooked: 'all' as const,
  inSeason: false,
};
const categories = [
  { id: '1', key: 'soup' },
  { id: '2', key: 'winter' },
];

test('only whole sentences are worth a question', () => {
  expect(isSentence('Linsen')).toBe(false);
  expect(isSentence(' rote  Linsen ')).toBe(false);
  expect(isSentence('etwas Schnelles mit Linsen')).toBe(true);
});

test('an answer becomes the filter that the sheet shows', () => {
  expect(filterFrom(nothing, categories)).toEqual(noFilter);
  expect(
    filterFrom(
      {
        ...nothing,
        maxMinutes: 30,
        withIngredients: ['Linsen', 'Linsen', ' '],
        withoutIngredients: ['Chili', 'Linsen'],
        categories: ['soup', 'made up'],
        minRating: 7,
      },
      categories,
    ),
  ).toEqual({
    ...noFilter,
    maxMinutes: 30,
    withIngredients: ['Linsen'],
    withoutIngredients: ['Chili'],
    categoryIds: ['1'],
    minRating: 5,
  });
});

test('times that cannot be are left out', () => {
  const times = (minMinutes: number, maxMinutes: number) => {
    const filter = filterFrom({ ...nothing, minMinutes, maxMinutes }, []);
    return [filter.minMinutes, filter.maxMinutes];
  };
  expect(times(60, 30)).toEqual([null, 30]);
  expect(times(0, 100000)).toEqual([null, null]);
});
