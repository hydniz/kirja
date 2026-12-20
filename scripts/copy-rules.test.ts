import { expect, test } from 'vitest';
import { findBannedCharacter, isTooLongLabel } from './copy-rules';

test.each([
  'a \u2014 b',
  '15\u201320 Min.',
  'a \u00B7 b',
  'a \u2192 b',
  'Suchen\u2026',
  '\u2728',
  '\u2605',
  'Toll!',
])('rejects %s', (text) => expect(findBannedCharacter(text)).not.toBeNull());

test.each(['15-20 Min.', '180 °C', '1½ TL', 'Ober-/Unterhitze', '#3 * 2'])('accepts %s', (text) =>
  expect(findBannedCharacter(text)).toBeNull(),
);

test('docs may contain exclamation marks, for example in code', () => {
  expect(findBannedCharacter('!node', { allowExclamation: true })).toBeNull();
});

test('flags long button labels only', () => {
  expect(isTooLongLabel('recipe.save', 'Als neue Version dieser Variante speichern')).toBe(true);
  expect(isTooLongLabel('recipes.empty', 'Noch keine Rezepte. Fotografier eins.')).toBe(false);
});
