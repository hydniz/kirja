import type { IngredientLine, Unit } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { baseIngredients } from '../catalog/base-ingredients';
import {
  contentOfIngredient,
  coverage,
  lackingIn,
  nutrientsOf,
  nutrientTable,
  sourcesFor,
  type EatenDish,
} from './nutrients';
import { ProductCatalog } from './products';
import { addDays } from './week';

const catalog = new ProductCatalog([], 'de');
const line = (displayName: string, quantity: number, unit: Unit | null = 'g'): IngredientLine => ({
  id: displayName,
  quantity,
  unit,
  ingredientId: null,
  displayName,
  preparation: null,
  optional: false,
  note: null,
});
const serving = (...lines: IngredientLine[]) =>
  nutrientsOf({ servings: 1, steps: [], title: '' } as never, lines, catalog);

const noodles = serving(line('Nudeln', 125), line('Butter', 20), line('Parmesan', 20))!;
const salmon = serving(line('Lachs', 150), line('Kartoffeln', 250), line('Brokkoli', 200))!;
const lentils = serving(line('Linsen', 90), line('Karotten', 150), line('Rapsöl', 10))!;
const weeks = (...plates: EatenDish['nutrients'][]): EatenDish[] =>
  Array.from({ length: 14 }, (_, i) => ({
    date: addDays('2026-12-01', i),
    nutrients: plates[i % plates.length]!,
  }));

describe('nutrients', () => {
  test('the table only names ingredients of the catalog', () => {
    const keys = new Set(baseIngredients.map(({ key }) => key));
    expect([...nutrientTable.keys()].filter((key) => !keys.has(key))).toEqual([]);
    for (const content of nutrientTable.values()) {
      expect(Object.values(content).every((value) => Number.isFinite(value))).toBe(true);
    }
  });

  test('oils, oily fish and whole grain are told apart by their name', () => {
    expect(contentOfIngredient('Leinöl', 'vegetable_oil')?.plantOmega3).toBe(53);
    expect(contentOfIngredient('Sonnenblumenöl', 'vegetable_oil')?.plantOmega3).toBe(0.1);
    expect(contentOfIngredient('geräucherte Makrele', null)?.fishOmega3).toBe(2.3);
    expect(contentOfIngredient('Vollkornspaghetti', 'spaghetti')?.fiber).toBe(11);
    expect(contentOfIngredient('Einhornstaub', null)).toBeNull();
  });

  test('are told for one serving, unless too much of it is unknown', () => {
    expect(salmon.fishOmega3).toBeCloseTo(3);
    expect(serving(line('Nudeln', 125), line('Einhornstaub', 200))).toBeNull();
  });
});

describe('what a plan lacks', () => {
  test('is named after weeks of the same, and gone with better dishes', () => {
    expect(lackingIn(weeks(noodles))).toEqual(['omega3', 'fiber']);
    expect(lackingIn(weeks(noodles, salmon, lentils))).toEqual([]);
  });

  test('fish or plants are both enough', () => {
    expect(coverage(salmon, 'omega3')).toBeGreaterThan(1);
    expect(coverage(lentils, 'omega3')).toBeGreaterThan(1);
  });

  test('is not claimed after a few days or with many unknown dishes', () => {
    expect(lackingIn(weeks(noodles).slice(0, 9))).toEqual([]);
    expect(lackingIn(weeks(noodles, null))).toEqual([]);
    expect(lackingIn([])).toEqual([]);
  });

  test('comes with sources the person eats', () => {
    const vegan = { dietTags: ['vegan' as const], avoidIngredients: [] };
    expect(sourcesFor('omega3', vegan, 'de')).toEqual(['Leinsamen', 'Walnüsse']);
    const nutFree = { dietTags: ['nut_free' as const], avoidIngredients: ['Lachs'] };
    expect(sourcesFor('omega3', nutFree, 'de')).toEqual(['Hering', 'Leinsamen']);
  });
});
