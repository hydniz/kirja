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
  const { key, de, en, aliases, typicalEnergy: _, ...values } = base;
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
const typical = (name: string) =>
  baseIngredients.find(({ de }) => de === name)!.typicalEnergy!.kcal;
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
    // Nobody has entered anything for the eggs, so what is typical counts: 3 of 55 g.
    expect(energy.value).toBeCloseTo(1700 + 160 + 1.65 * typical('Ei'));
    expect(energy).toMatchObject({ missing: [], counted: 3, isEstimate: true });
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
    const { energy } = totalsOf([line('Lupinenmehl', 100, 'g')], 1, catalog);
    expect(energy.missing).toEqual(['Lupinenmehl']);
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

describe('typical energy of built-in ingredients', () => {
  const empty = new ProductCatalog([], 'de');
  const energyOfLine = (...args: Parameters<typeof line>) =>
    totalsOf([line(...args)], 1, empty).energy;

  test('is plausible for every ingredient', () => {
    for (const { key, typicalEnergy, defaultUnit } of baseIngredients) {
      if (!typicalEnergy) continue;
      expect(typicalEnergy.isEstimate, key).toBe(true);
      expect(typicalEnergy.kcal, key).toBeGreaterThanOrEqual(0);
      expect(typicalEnergy.kcal, key).toBeLessThanOrEqual(900);
      expect(typicalEnergy.per, key).toBe(defaultUnit === 'ml' ? 'ml' : 'g');
    }
    const without = baseIngredients.filter(({ typicalEnergy }) => !typicalEnergy);
    expect(without.map(({ key }) => key).sort()).toEqual([
      'baking_paper',
      'beef_bones',
      'kitchen_twine',
    ]);
  });

  test('counts without a catalog of the household and is an estimate', () => {
    expect(energyOfLine('Zucker', 100, 'g')).toMatchObject({
      value: typical('Zucker'),
      missing: [],
      isEstimate: true,
    });
  });

  test('gives way to what the household knows', () => {
    const own = new ProductCatalog(
      [entry('Zucker', { energy: { kcal: 123, per: 'g', isEstimate: false } })],
      'de',
    );
    const { energy } = totalsOf([line('Zucker', 100, 'g')], 1, own);
    expect(energy).toMatchObject({ value: 123, isEstimate: false });
  });

  test('stays apart from what the household found out', () => {
    const product = new ProductCatalog([entry('Zucker', {})], 'de').find('Zucker');
    expect(product.energy).toBeNull();
    expect(product.typicalEnergy).toMatchObject({ kcal: typical('Zucker') });
  });

  test('also counts for an own entry with the name of a built-in one', () => {
    const own = { ...entry('Reis', {}), id: 'own', baseKey: null };
    const { energy } = totalsOf([line('Reis', 100, 'g')], 1, new ProductCatalog([own], 'de'));
    expect(energy.value).toBe(typical('Reis'));
  });

  test('knows roughly what cloves, bunches and cans weigh', () => {
    expect(energyOfLine('Knoblauch', 2, 'clove').value).toBeCloseTo(typical('Knoblauch') / 10);
    expect(energyOfLine('Petersilie', 1, 'bunch').value).toBeCloseTo(typical('Petersilie') * 0.3);
    expect(energyOfLine('Kidneybohnen', 1, 'can').value).toBeCloseTo(typical('Kidneybohnen') * 4);
    // Not the 10 g of a single one.
    expect(energyOfLine('Radieschen', 1, 'bunch').value).toBeCloseTo(typical('Radieschen') * 0.3);
    expect(energyOfLine('Gewürznelken', 3).missing).toEqual([]);
    expect(energyOfLine('Mehl', 1, 'pack').missing).toHaveLength(1);
  });

  test('such weights are not used for prices', () => {
    const own = new ProductCatalog([entry('Knoblauch', { price: euros(6, 1, 'kg') })], 'de');
    expect(totalsOf([line('Knoblauch', 2, 'clove')], 1, own).price.missing).toHaveLength(1);
  });
});
