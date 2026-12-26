import type { Ingredient, IngredientLine, Step, Unit } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { baseIngredients } from '../catalog/base-ingredients';
import { ProductCatalog } from './products';
import { sumCosts, totalsOf } from './totals';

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

  test('converts prices with the rates of the euro', () => {
    const mixed = new ProductCatalog(
      [
        entry('Weizenmehl', { price: euros(1, 1, 'kg') }),
        entry('Milch', { price: euros(3, 1, 'l', 'CHF') }),
        entry('Ei', { price: euros(5, 10, null, 'SEK') }),
      ],
      'de',
    );
    const lines = [line('Weizenmehl', 1, 'kg'), line('Milch', 1, 'l'), line('Ei', 1)];
    const priceIn = (currency: string, rates: Record<string, number>) =>
      totalsOf(lines, 1, mixed, undefined, { currency, rates }).price;
    // Euros become francs, nothing is known about crowns.
    const francs = priceIn('CHF', { CHF: 0.9 });
    expect(francs).toMatchObject({ currency: 'CHF', isConverted: true, missing: ['Ei'] });
    expect(francs.value).toBeCloseTo(3.9);
    expect(priceIn('USD', { CHF: 0.9, USD: 1.2, SEK: 11 }).value).toBeCloseTo(
      1.2 + (3 / 0.9) * 1.2 + (0.5 / 11) * 1.2,
    );
    // Without rates what was paid is still shown.
    expect(priceIn('USD', {})).toMatchObject({ currency: 'EUR', isConverted: false, counted: 1 });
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

describe('fat for frying', () => {
  const empty = new ProductCatalog([], 'de');
  const step = (text: string, uses: string[], equipment: Step['equipment'] = []) =>
    ({
      id: text,
      text,
      ingredientLineIds: uses,
      mediaIds: [],
      timers: [],
      temperature: null,
      dependsOnStepIds: null,
      canHoldMin: null,
      equipment,
    }) satisfies Step;
  const kcalOf = (fat: IngredientLine, steps: Step[], servings = 4, factor = 1) =>
    totalsOf([fat], factor, empty, { servings, steps }).energy.value;
  const grams = (value: number, name: string) => (value * typical(name)) / 100;

  test('counts only as far as it is eaten', () => {
    const fat = line('Butterschmalz', 400, 'g');
    const steps = [step('Schnitzel hineingeben.', [fat.id], ['burner'])];
    expect(kcalOf(fat, steps)).toBeCloseTo(grams(60, 'Butterschmalz'));
    // Twice the servings, twice the energy.
    expect(kcalOf(fat, steps, 4, 2)).toBeCloseTo(grams(120, 'Butterschmalz'));
    // A bigger pot does not make the food fatter.
    const pot = line('Butterschmalz', 2, 'kg');
    expect(kcalOf(pot, steps)).toBeCloseTo(grams(60, 'Butterschmalz'));
  });

  test('is found by the words of a recipe as well', () => {
    const fried = [step('Im heißen Öl goldbraun braten.', ['Butterschmalz'])];
    expect(kcalOf(line('Butterschmalz', 400, 'g'), fried)).toBeLessThan(600);
    // 25 g for each of 40 doughnuts would not stand out.
    const fat = { ...line('Butterschmalz', 1, 'kg'), note: 'zum Ausbacken' };
    expect(kcalOf(fat, [], 40)).toBeCloseTo(grams(150, 'Butterschmalz'));
  });

  test('is still paid in full', () => {
    const own = new ProductCatalog([entry('Butterschmalz', { price: euros(10, 1, 'kg') })], 'de');
    const fat = line('Butterschmalz', 400, 'g');
    const steps = [step('Braten.', [fat.id], ['burner'])];
    expect(totalsOf([fat], 1, own, { servings: 4, steps }).price.value).toBeCloseTo(4);
  });

  test.each([
    ['oil in mayonnaise', line('Butterschmalz', 250, 'g'), 'Langsam unterrühren.', []],
    ['a little fat in the pan', line('Butterschmalz', 60, 'g'), 'Zwiebeln braten.', ['burner']],
    ['butter', line('Butter', 250, 'g'), 'Schmelzen.', ['burner']],
  ] as const)('leaves %s alone', (_, fat, text, equipment) => {
    const steps = [step(text, [fat.id], [...equipment])];
    expect(kcalOf(fat, steps)).toBeCloseTo(grams(fat.quantity as number, fat.displayName));
  });
});

test('the costs of several dishes', () => {
  const cost = (value: number, currency = 'EUR', missing: string[] = []) => ({
    value,
    currency,
    counted: 1,
    missing,
    isConverted: false,
  });
  expect(sumCosts([])).toBeNull();
  const unknown = { ...cost(0, 'EUR', ['Ei']), currency: null, counted: 0 };
  expect(sumCosts([null, unknown])).toBeNull();
  expect(sumCosts([cost(2), cost(3.5)])).toEqual({ value: 5.5, currency: 'EUR', isComplete: true });
  // Something is missing, a recipe cannot be read, or it was paid in another currency.
  for (const other of [cost(1, 'EUR', ['Ei']), null, cost(9, 'CHF')]) {
    expect(sumCosts([cost(2), cost(3), other])?.isComplete).toBe(false);
  }
  expect(sumCosts([cost(2), cost(3), cost(9, 'CHF')])?.value).toBe(5);
});
