import { expect, test } from 'vitest';
import { spokenText } from './spoken';
import { splitTerms } from './terms';

const found = (text: string, language: string) =>
  splitTerms(text, language).flatMap(({ term }) => (term ? [term.name] : []));

test('kitchen words are found in the forms recipes use', () => {
  expect(found('Die Bohnen blanchieren und mit Wein ablöschen.', 'de')).toEqual([
    'Blanchieren',
    'Ablöschen',
  ]);
  expect(
    found('Den Eischnee vorsichtig unterheben, bei wenig Hitze stocken lassen.', 'de'),
  ).toEqual(['Unterheben', 'Stocken']);
  expect(found('Zwiebeln glasig dünsten, blanchierte Erbsen dazu.', 'de')).toEqual([
    'Anschwitzen',
    'Blanchieren',
  ]);
  expect(found('Fold in the egg whites and simmer gently.', 'en-GB')).toEqual([
    'Fold in',
    'Simmer',
  ]);
});

test('words that only look alike are left alone', () => {
  expect(found('Passierte Tomaten und Stockfisch in den Topf geben.', 'de')).toEqual([]);
  expect(found('Reduce the heat. Season the research.', 'en')).toEqual([]);
  expect(found('Blanchir les haricots.', 'fr')).toEqual([]);
});

test('nothing of the text is lost', () => {
  const text = 'Kurz blanchieren, abschrecken und im Wasserbad rühren.';
  expect(
    splitTerms(text, 'de')
      .map((part) => part.text)
      .join(''),
  ).toBe(text);
});

test('amounts are read as words', () => {
  expect(spokenText('Mehl (250 g) und 2 EL Öl bei 180 °C 10-12 Min. backen', 'de')).toBe(
    'Mehl (250 Gramm) und 2 Esslöffel Öl bei 180 Grad 10 bis 12 Minuten backen',
  );
  expect(spokenText('½ tsp salt, 3 large eggs, 5 garlic cloves', 'en')).toBe(
    '½ teaspoons salt, 3 large eggs, 5 garlic cloves',
  );
});
