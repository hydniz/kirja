import { expect, test } from 'vitest';
import { pageOf, similarRecipes } from './similar';

const soup = {
  id: 'soup',
  title: 'Linsensuppe mit Würstchen',
  ingredients: ['linsen', 'moehren', 'zwiebeln', 'wuerstchen', 'essig'],
};
const cake = {
  id: 'cake',
  title: 'Apfelkuchen',
  ingredients: ['aepfel', 'mehl', 'butter', 'zucker'],
};
const found = (title: string, ingredients: string[], url: string | null = null) =>
  similarRecipes({ title, ingredients, url }, [soup, cake], (id) =>
    id === 'cake' ? ['https://www.example.com/kuchen/'] : [],
  ).map(({ id }) => id);

test('the same dish is found by its name', () => {
  expect(found('Mein Apfelkuchen', [])).toEqual(['cake']);
  expect(found('Würstchen mit Linsensuppe', [])).toEqual(['soup']);
  // A part of the name is only enough together with the ingredients.
  expect(found('Linsensuppe', ['Linsen', 'Möhren', 'Zwiebeln', 'Lorbeer'])).toEqual(['soup']);
  expect(found('Linsensuppe', ['Rote Linsen', 'Kokosmilch', 'Curry', 'Limette'])).toEqual([]);
  expect(found('Birnenkuchen', ['Birnen', 'Mehl', 'Butter', 'Zucker'])).toEqual([]);
  expect(found('', [])).toEqual([]);
});

test('the same page is found, whatever was added to its address', () => {
  expect(found('Kuchen vom Blech', [], 'https://example.com/kuchen?utm_source=mail')).toEqual([
    'cake',
  ]);
  expect(pageOf('https://a.example.com/print?id=5')).not.toBe(
    pageOf('https://a.example.com/print?id=6'),
  );
});
