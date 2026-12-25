import type { Ingredient, IngredientLine, Unit } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { baseIngredients } from '../catalog/base-ingredients';
import { ProductCatalog } from './products';
import { totalsOf } from './totals';

const line = (displayName: string, quantity: number | null, unit: Unit | null = null) =>
  ({
    id: displayName,
    quantity,
    unit,
    ingredientId: null,
    displayName,
    preparation: null,
    optional: false,
    note: null,
  }) satisfies IngredientLine;

const entry = (name: string, facts: Partial<Pick<Ingredient, 'price' | 'energy'>>) => {
  const base = baseIngredients.find(({ de }) => de === name)!;
  const { key, de, en, aliases, ...values } = base;
  const names = { de, en, aliases };
  return {
    id: key,
    baseKey: key,
    names,
    ...values,
    origin: null,
    price: null,
    energy: null,
    ...facts,
  };
};
const euros = (amount: number, quantity: number, unit: Unit | null, currency = 'EUR') => ({
  amount,
  currency,
  quantity,
  unit,
  paidOn: '2026-12-24',
});

describe('price and energy of a dish', () => {
  const catalog = new ProductCatalog(
    [
      entry('Weizenmehl', {
        price: euros(0.8, 1, 'kg'),
        energy: { kcal: 340, per: 'g', isEstimate: false },
      }),
      entry('Ei', { price: euros(3, 10, null) }),
      entry('Milch', {
        price: euros(1.2, 1, 'l'),
        energy: { kcal: 64, per: 'ml', isEstimate: true },
      }),
      entry('Butter', { price: euros(2, 1, 'pack') }),
    ],
    'de',
  );

  test('counts the used amount, not the package', () => {
    const { price, energy } = totalsOf(
      [line('Weizenmehl', 500, 'g'), line('Eier', 3), line('Milch', 250, 'ml')],
      1,
      catalog,
    );
    expect(price).toMatchObject({ currency: 'EUR', counted: 3, missing: [] });
    expect(price.value).toBeCloseTo(0.4 + 0.9 + 0.3);
    expect(energy.value).toBeCloseTo(1700 + 160);
    expect(energy).toMatchObject({ missing: ['Ei'], counted: 2, isEstimate: true });
  });

  test('grows with the servings', () => {
    expect(totalsOf([line('Weizenmehl', 500, 'g')], 2, catalog).price.value).toBeCloseTo(0.8);
  });

  test('names what cannot be calculated and leaves out pinches and water', () => {
    const { price } = totalsOf(
      [
        line('Butter', 100, 'g'),
        line('Zimt', 1, 'tsp'),
        line('Salz', 1, 'pinch'),
        line('Pfeffer', null),
        line('Wasser', 1, 'l'),
      ],
      1,
      catalog,
    );
    expect(price).toMatchObject({ value: 0, counted: 0, missing: ['Butter', 'Zimt'] });
  });

  test('does not take the price of something similar', () => {
    const { price } = totalsOf([line('Buchweizenmehl', 100, 'g')], 1, catalog);
    expect(price.missing).toHaveLength(1);
  });

  test('does not add up currencies', () => {
    const mixed = new ProductCatalog(
      [
        entry('Weizenmehl', { price: euros(1, 1, 'kg') }),
        entry('Milch', { price: euros(1, 1, 'l') }),
        entry('Ei', { price: euros(5, 10, null, 'CHF') }),
      ],
      'de',
    );
    const { price } = totalsOf(
      [line('Weizenmehl', 1, 'kg'), line('Milch', 1, 'l'), line('Ei', 1)],
      1,
      mixed,
    );
    expect(price).toMatchObject({ value: 2, currency: 'EUR', missing: ['Ei'] });
  });
});
