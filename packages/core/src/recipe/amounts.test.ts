import type { Quantity, Unit } from '@kirja/contracts';
import { describe, expect, it } from 'vitest';
import { formatNumber, formatQuantity, parseNumber, parseQuantity } from './numbers';
import { factorFor, panFactor, scaleAmount, type ScaleOptions } from './scale';
import { convert, formatAmount, units } from './units';

describe('numbers', () => {
  it.each([
    ['1½', 1.5],
    ['1 1/2', 1.5],
    ['3/4', 0.75],
    ['2,5', 2.5],
    ['2.5', 2.5],
    ['1.500', 1500],
    ['0,125', 0.125],
    ['12', 12],
    ['1/0', null],
    ['zwei', null],
    ['', null],
  ])('reads %s', (text, value) => expect(parseNumber(text)).toBe(value));

  it('sorts ranges', () => {
    expect(parseQuantity('3-2')).toEqual({ min: 2, max: 3 });
    expect(parseQuantity('2 bis 2')).toBe(2);
  });

  it.each([
    [0.5, 'de', true, '½'],
    [1.3333, 'de', true, '1⅓'],
    [2.999, 'de', true, '3'],
    [0.4, 'de', true, '0,4'],
    [0.5, 'de', false, '0,5'],
    [0.5, 'en', false, '0.5'],
    [1250, 'de', false, '1250'],
    [12.345, 'en', false, '12.3'],
  ])('writes %s in %s', (value, language, fraction, text) =>
    expect(formatNumber(value, language, fraction)).toBe(text),
  );

  it('writes ranges with a hyphen', () =>
    expect(formatQuantity({ min: 1, max: 1.5 }, 'de', true)).toBe('1-1½'));
});

it('every unit has a name in both languages', () => {
  for (const info of Object.values(units)) {
    expect(info.de.length).toBeGreaterThanOrEqual(2);
    expect(info.en.length).toBeGreaterThanOrEqual(2);
  }
});

const show = (quantity: Quantity, unit: Unit | null, options: Partial<ScaleOptions>, lang = 'de') =>
  formatAmount(scaleAmount({ quantity, unit }, { factor: 1, system: 'metric', ...options }), lang);

describe('conversion', () => {
  it.each<[number, Unit, string]>([
    [1500, 'g', '1.5 kg'],
    [0.2, 'l', '200 ml'],
    [2, 'dl', '200 ml'],
  ])('tidies %s %s', (quantity, unit, text) =>
    expect(formatAmount(convert({ quantity, unit }, 'metric'), 'en')).toBe(text),
  );

  it.each<[Quantity, Unit | null, Partial<ScaleOptions>, string]>([
    [1, 'cup', {}, '235 ml'],
    [1, 'cup', { densityGPerMl: 0.53 }, '125 g'],
    [1, 'cup', { densityGPerMl: 1.03, isLiquid: true }, '235 ml'],
    [8, 'oz', {}, '225 g'],
    [2, 'lb', {}, '910 g'],
    [500, 'g', { system: 'imperial' }, '1 lb'],
    [200, 'g', { system: 'imperial' }, '7 oz'],
    [250, 'ml', { system: 'imperial' }, '1 cup'],
    [30, 'ml', { system: 'imperial' }, '2 tbsp'],
    [1, 'pinch', { system: 'imperial' }, '1 pinch'],
    [2, 'tbsp', { system: 'imperial' }, '2 tbsp'],
    [3, null, { system: 'imperial' }, '3'],
  ])('%j %s %j', (quantity, unit, options, text) =>
    expect(show(quantity, unit, options, 'en')).toBe(text),
  );
});

describe('scaling', () => {
  it.each<[Quantity, Unit | null, Partial<ScaleOptions>, string]>([
    [250, 'g', { factor: 2 }, '500 g'],
    [250, 'g', { factor: 1 / 3 }, '85 g'],
    [750, 'g', { factor: 2 }, '1,5 kg'],
    [7, 'g', { factor: 1.5 }, '11 g'],
    [1, 'tsp', { factor: 1.5 }, '1½ TL'],
    [1, 'tsp', { factor: 0.25 }, '¼ TL'],
    [1, 'tbsp', { factor: 3 }, '3 EL'],
    [3, null, { factor: 0.5 }, '1½'],
    [3, null, { factor: 0.5, indivisible: true }, '2'],
    [1, null, { factor: 0.25, indivisible: true }, '1'],
    [{ min: 2, max: 3 }, 'clove', { factor: 2 }, '4-6 Zehen'],
    [5, null, { factor: 1.5 }, '8'],
    [1, 'can', { factor: 1.5 }, '1½ Dosen'],
  ])('%j %s %j', (quantity, unit, options, text) =>
    expect(show(quantity, unit, options)).toBe(text),
  );

  it('keeps the exact value when rounding is noticeable', () => {
    const eggs = scaleAmount(
      { quantity: 2, unit: null },
      { factor: 0.85, system: 'metric', indivisible: true },
    );
    expect(eggs).toEqual({ quantity: 2, unit: null, exact: 1.7 });
    expect(
      scaleAmount({ quantity: 300, unit: 'g' }, { factor: 2, system: 'metric' }).exact,
    ).toBeNull();
  });

  it('leaves unscaled amounts as written', () => expect(show(21, 'g', {})).toBe('21 g'));

  it('follows the amount of one ingredient', () => {
    const flour = { quantity: 500, unit: 'g' } as const;
    expect(factorFor(flour, { quantity: 300, unit: 'g' })).toBe(0.6);
    expect(factorFor(flour, { quantity: 1, unit: 'kg' })).toBe(2);
    expect(factorFor(flour, { quantity: 1000, unit: 'ml' }, { densityGPerMl: 0.6 })).toBe(1.2);
    expect(factorFor(flour, { quantity: 1000, unit: 'ml' })).toBeNull();
    expect(factorFor(flour, { quantity: 3, unit: null })).toBeNull();
    expect(factorFor(flour, { quantity: 0, unit: 'g' })).toBeNull();
    expect(factorFor({ quantity: 2, unit: null }, { quantity: 3, unit: null })).toBe(1.5);
    const cloves = { quantity: { min: 2, max: 4 }, unit: 'clove' } as const;
    expect(factorFor(cloves, { quantity: 2, unit: 'clove' })).toBe(0.5);
  });

  it('follows the area of the pan', () => {
    expect(
      panFactor({ shape: 'round', diameterCm: 26 }, { shape: 'round', diameterCm: 18 }),
    ).toBeCloseTo(0.479, 3);
    expect(
      panFactor({ shape: 'square', sideCm: 20 }, { shape: 'rect', widthCm: 20, lengthCm: 40 }),
    ).toBe(2);
  });
});
