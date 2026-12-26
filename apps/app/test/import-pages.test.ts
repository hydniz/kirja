import { expect, test } from 'vitest';
import {
  addFile,
  addRecipes,
  canJoin,
  changePage,
  joinPrevious,
  MAX_PAGES,
  removePage,
  splitAll,
  splitBefore,
  type Pages,
} from '@/features/imports/pages';

const ids = (recipes: Pages) => recipes.map((pages) => pages.map((page) => page.mediaId).join(''));
const abcd = addRecipes([], ['a', 'b', 'c', 'd']);

test('every photo is a recipe until it is joined', () => {
  expect(ids(abcd)).toEqual(['a', 'b', 'c', 'd']);
  const joined = joinPrevious(joinPrevious(abcd, 1), 1);
  expect(ids(joined)).toEqual(['abc', 'd']);
  expect(ids(splitBefore(joined, 'b'))).toEqual(['a', 'bc', 'd']);
  expect(ids(splitBefore(joined, 'a'))).toEqual(['abc', 'd']);
  expect(joinPrevious(abcd, 0)).toBe(abcd);
});

test('a recipe has a limit, the number of recipes has none', () => {
  const names = Array.from({ length: MAX_PAGES + 1 }, (_, i) => String(i));
  let recipes = addRecipes([], names);
  expect(recipes).toHaveLength(MAX_PAGES + 1);
  for (let i = 1; i < MAX_PAGES; i++) recipes = joinPrevious(recipes, 1);
  expect(recipes.map((pages) => pages.length)).toEqual([MAX_PAGES, 1]);
  expect(canJoin(recipes, 1)).toBe(false);
  expect(joinPrevious(recipes, 1)).toBe(recipes);
});

test('changing and removing a page leaves the others alone', () => {
  const joined = joinPrevious(abcd, 1);
  expect(changePage(joined, 'b', { turns: 1 })[0]!.map((page) => page.turns)).toEqual([0, 1]);
  expect(ids(removePage(joined, 'a'))).toEqual(['b', 'c', 'd']);
  expect(ids(removePage(joined, 'd'))).toEqual(['ab', 'c']);
});

test('a file is one recipe unless it is too long, and can be taken apart', () => {
  const recipes = addFile(addRecipes([], ['a']), ['b', 'c', 'd']);
  expect(ids(recipes)).toEqual(['a', 'bcd']);
  expect(ids(splitAll(recipes, 1))).toEqual(['a', 'b', 'c', 'd']);
  const names = Array.from({ length: MAX_PAGES + 1 }, (_, i) => String(i));
  expect(addFile([], names)).toHaveLength(MAX_PAGES + 1);
  expect(addFile([], [])).toEqual([]);
});
