import type { Ingredient } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { ProductCatalog } from '../plan/products';
import { baseIngredients } from './base-ingredients';
import { duplicatePairs, mergeInto, namesOf } from './merge';

const entry = (de: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id: de,
  householdId: 'home',
  baseKey: null,
  names: { de, en: null, aliases: [] },
  aisle: 'other',
  densityGPerMl: null,
  pieceWeightG: null,
  flags: [],
  perishability: 'medium',
  defaultUnit: null,
  price: null,
  energy: null,
  staple: null,
  packages: null,
  origin: null,
  createdAt: 0,
  updatedAt: 0,
  hlc: '',
  fieldHlc: null,
  deletedAt: null,
  serverRev: 0,
  ...over,
});
const price = (amount: number, paidOn: string) => ({
  amount,
  currency: 'EUR',
  quantity: 1,
  unit: 'kg' as const,
  paidOn,
});

test('finds pairs by name and by proposal', () => {
  const own = [entry('Sumach'), entry('Zatar'), entry('Frischer Sumach'), entry('Za’atar Mix')];
  const names = (proposed: { name: string; sameAs: string }[]) =>
    duplicatePairs(own, proposed).map(({ from, into }) => [from.names.de, namesOf(into).de]);
  expect(names([])).toEqual([['Frischer Sumach', 'Sumach']]);
  expect(
    names([
      { name: 'Za’atar Mix', sameAs: 'Zatar' },
      // Would lose what was just merged into it.
      { name: 'Zatar', sameAs: 'Sumach' },
      { name: 'Unbekannt', sameAs: 'Mehl' },
    ]),
  ).toEqual([
    ['Frischer Sumach', 'Sumach'],
    ['Za’atar Mix', 'Zatar'],
  ]);
  const [pair] = duplicatePairs([entry('Weizenpuder')], [{ name: 'Weizenpuder', sameAs: 'Mehl' }]);
  expect(pair?.into).toBe(baseIngredients.find((base) => base.key === 'flour'));
});

test('keeps the newer price, the better energy and all names', () => {
  const read = { kcal: 340, per: 'g' as const, isEstimate: false };
  const into = entry('Zatar', {
    price: price(3, '2026-01-01'),
    energy: { ...read, kcal: 300, isEstimate: true },
  });
  const from = entry('Za’atar Mix', {
    names: { de: 'Za’atar Mix', en: 'Zaatar', aliases: ['ZATAR'] },
    aisle: 'spices',
    origin: 'user',
    price: price(4, '2026-02-01'),
    energy: read,
    pieceWeightG: 5,
  });
  expect(mergeInto(into, from)).toMatchObject({
    names: { de: 'Zatar', en: 'Zaatar', aliases: ['Za’atar Mix'] },
    aisle: 'spices',
    origin: 'user',
    price: { amount: 4 },
    energy: read,
    pieceWeightG: 5,
  });
  const other = mergeInto(from, into);
  expect(other).toMatchObject({ aisle: 'spices', price: { amount: 4 }, energy: read });
});

test('a name given to a built-in ingredient counts more than a similar one', () => {
  const flour = baseIngredients.find((base) => base.key === 'flour')!;
  const starch = baseIngredients.find((base) => base.key === 'cornstarch')!;
  const copy = entry('Speisestärke', {
    baseKey: starch.key,
    names: { ...namesOf(starch), aliases: [...starch.aliases, 'Feines Bindemehl'] },
  });
  expect(new ProductCatalog([], 'de').find('Feines Bindemehl').baseKey).toBe(flour.key);
  const found = new ProductCatalog([copy], 'de').find('Feines Bindemehl');
  expect(found).toMatchObject({ baseKey: starch.key, isKnown: true, name: starch.de });
});
