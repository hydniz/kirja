import { expect, test } from 'vitest';
import { linksIn } from '@/features/imports/links';

test('links are found in a list and in a sentence', () => {
  expect(
    linksIn('https://example.com/a\nhttps://example.com/b?id=2 https://example.com/a'),
  ).toEqual(['https://example.com/a', 'https://example.com/b?id=2']);
  expect(linksIn('Look at this (https://example.com/soup), so good!')).toEqual([
    'https://example.com/soup',
  ]);
  expect(linksIn('example.com/a, example.com/b')).toEqual([
    'https://example.com/a',
    'https://example.com/b',
  ]);
});

test('a sentence is not a link', () => {
  expect(linksIn('Mix flour. Then bake')).toEqual([]);
  expect(linksIn('')).toEqual([]);
});
