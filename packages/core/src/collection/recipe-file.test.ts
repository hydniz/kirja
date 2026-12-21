import { recipeFileSchema, type RecipeFile } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { checkMenuFile } from './menu-file';
import { readRecipeFile } from './recipe-file';
import { collectionStats, isMet } from './stats';

const base = (): RecipeFile =>
  recipeFileSchema.parse({
    original_language: 'de',
    origin: 'ai',
    authors: [{ name: 'AI (test-model)' }],
    license: 'CC-BY-4.0',
    categories: ['dessert', 'sweet'],
    difficulty: 'easy',
    servings: 4,
    times: { total_min: 40 },
    pan: { shape: 'round', diameter_cm: 26 },
    ingredient_groups: [
      {
        id: 'dough',
        items: [
          { id: 'flour', amount: 200, unit: 'g' },
          { id: 'butter', amount: { min: 80, max: 100 }, unit: 'g' },
          { id: 'eggs', amount: 2 },
          { id: 'salt', amount: 1, unit: 'pinch', optional: true },
        ],
      },
    ],
    steps: [
      { id: 'mix', uses: ['flour', 'butter', 'eggs', 'salt'] },
      {
        id: 'bake',
        timers: [{ id: 'bake', minutes: { min: 25, max: 30 }, kind: 'passive' }],
        temperature: { value: 350, unit: 'F', oven_mode: 'top_bottom' },
        equipment: ['oven'],
      },
    ],
    texts: {
      de: {
        title: 'Kuchen',
        groups: { dough: 'Teig' },
        ingredients: {
          flour: 'Mehl',
          butter: { name: 'Butter', preparation: 'weich' },
          eggs: 'Eier',
          salt: 'Salz',
        },
        steps: { mix: 'Alles verrühren.', bake: '25-30 Minuten backen.' },
        timers: { bake: 'Backen' },
      },
      en: {
        title: 'Cake',
        groups: { dough: 'Dough' },
        ingredients: {
          flour: 'flour',
          butter: { name: 'butter', preparation: 'soft' },
          eggs: 'eggs',
          salt: 'salt',
        },
        steps: { mix: 'Mix everything.', bake: 'Bake for 25-30 minutes.' },
        timers: { bake: 'Bake' },
      },
    },
    variants: [
      {
        id: 'vegan',
        diet_tags: ['vegan'],
        ingredients: [{ id: 'margarine', group: 'dough', amount: 90, unit: 'g' }],
        remove_ingredients: ['butter', 'eggs'],
        steps: [{ id: 'mix', uses: ['flour', 'margarine'] }],
        texts: {
          de: {
            name: 'Vegan',
            ingredients: { margarine: 'Pflanzenmargarine' },
            steps: { mix: 'Mehl und Margarine verkneten.' },
          },
          en: {
            name: 'Vegan',
            ingredients: { margarine: 'vegan margarine' },
            steps: { mix: 'Rub the margarine into the flour.' },
          },
        },
      },
    ],
  });

const problemsOf = (change: (file: RecipeFile) => void) => {
  const file = base();
  change(file);
  return readRecipeFile(file, 'kuchen').problems.map(({ path, message }) => `${path}: ${message}`);
};

describe('reading a recipe file', () => {
  test('turns structure and texts into a version with translations', () => {
    const { recipe, problems } = readRecipeFile(base(), 'kuchen');
    expect(problems).toEqual([]);
    expect(recipe!.origin).toBe('ai');
    expect(recipe!.aiModel).toBe('test-model');
    expect(recipe!.languages).toEqual(['de', 'en']);

    const [main, vegan] = recipe!.variants;
    expect(main!.content.ingredientGroups[0]!.name).toBe('Teig');
    expect(main!.content.ingredientGroups[0]!.items[1]).toEqual({
      id: 'butter',
      quantity: { min: 80, max: 100 },
      unit: 'g',
      ingredientId: null,
      displayName: 'Butter',
      preparation: 'weich',
      optional: false,
      note: null,
    });
    expect(main!.content.steps[1]!.timers[0]).toEqual({
      id: 'bake',
      label: 'Backen',
      durationSec: 1500,
      maxDurationSec: 1800,
      kind: 'passive',
    });
    expect(main!.content.steps[1]!.temperature).toEqual({
      value: 350,
      unit: 'F',
      ovenMode: 'top_bottom',
    });
    expect(main!.content.pan).toEqual({ shape: 'round', diameterCm: 26 });
    expect(main!.translations.en!.steps.bake).toEqual({
      text: 'Bake for 25-30 minutes.',
      timerLabels: { bake: 'Bake' },
    });
    expect(main!.names).toEqual({
      de: { name: 'Original', description: '' },
      en: { name: 'Original', description: '' },
    });

    expect(vegan!.content.ingredientGroups[0]!.items.map((item) => item.id)).toEqual([
      'flour',
      'salt',
      'margarine',
    ]);
    expect(vegan!.content.steps[0]!.text).toBe('Mehl und Margarine verkneten.');
    expect(vegan!.content.steps[1]!.text).toBe('25-30 Minuten backen.');
    expect(vegan!.translations.en!.ingredients.margarine!.displayName).toBe('vegan margarine');
  });

  test.each<[string, (file: RecipeFile) => void, string]>([
    ['English texts', (f) => delete f.texts.en, 'texts.en: is missing'],
    ['a known category', (f) => f.categories.push('nonsense'), 'unknown category "nonsense"'],
    ['a course', (f) => (f.categories = ['sweet']), 'categories: needs a course'],
    [
      'unique ingredient ids',
      (f) => f.ingredient_groups[0]!.items.push({ id: 'flour' }),
      '"flour" is used twice',
    ],
    ['known ingredients', (f) => f.steps[0]!.uses!.push('sugar'), 'unknown ingredient "sugar"'],
    [
      'earlier dependencies',
      (f) => (f.steps[0]!.depends_on = ['bake']),
      '"bake" is not an earlier step',
    ],
    [
      'plausible temperatures',
      (f) => (f.steps[1]!.temperature = { value: 350, unit: 'C', oven_mode: 'fan' }),
      '350 °C is not plausible',
    ],
    [
      'the oven for an oven mode',
      (f) => (f.steps[1]!.equipment = []),
      'an oven mode needs the oven in equipment',
    ],
    [
      'every translated step',
      (f) => delete f.texts.en!.steps.bake,
      'texts.en.steps.bake: is missing',
    ],
    ['every timer label', (f) => delete f.texts.de!.timers, 'texts.de.timers.bake: is missing'],
    [
      'texts that belong somewhere',
      (f) => (f.texts.en!.steps.stir = 'Stir.'),
      'texts.en.steps.stir: refers to nothing',
    ],
    [
      'the description in every language',
      (f) => (f.texts.de!.description = 'Saftig.'),
      'texts.en.description: is missing',
    ],
    [
      'names of new ingredients in variants',
      (f) => delete f.variants![0]!.texts.en!.ingredients,
      'variants.0.texts.en.ingredients.margarine: is missing',
    ],
    [
      'diets that fit',
      (f) => (f.variants![0]!.remove_ingredients = ['eggs']),
      'variants.0.diet_tags: "Butter" does not fit vegan',
    ],
    [
      'diets of the main variant',
      (f) => (f.diet_tags = ['gluten_free']),
      'diet_tags: "Mehl" does not fit gluten_free',
    ],
    [
      'excluded ingredients',
      (f) => (f.variants![0]!.excluded_ingredients = ['Mehl']),
      'variants.0.diet_tags: "Mehl" is excluded',
    ],
    [
      'removals that exist',
      (f) => (f.variants![0]!.remove_steps = ['stir']),
      'variants.0.remove_steps: unknown step "stir"',
    ],
    [
      'the name of the main variant in a third language',
      (f) => (f.texts.fi = { ...f.texts.en!, title: 'Kakku' }),
      'texts.fi.variant: needs the name of the main variant',
    ],
  ])('needs %s', (_, change, expected) => {
    expect(problemsOf(change).join('\n')).toContain(expected);
  });

  test('gives no recipe while something is wrong', () => {
    const file = base();
    delete file.texts.en;
    expect(readRecipeFile(file, 'kuchen').recipe).toBeNull();
  });
});

describe('menus', () => {
  const { recipe } = readRecipeFile(base(), 'kuchen');
  const recipes = new Map([['kuchen', recipe!]]);
  const menu = {
    origin: 'ai' as const,
    authors: [{ name: 'AI (test-model)' }],
    license: 'CC-BY-4.0' as const,
    serve_at: '15:00',
    servings: 8,
    courses: [{ recipe: 'kuchen' }, { recipe: 'kuchen', variant: 'vegan' }],
    texts: { de: { title: 'Kaffee' }, en: { title: 'Coffee' } },
  };

  test('accepts recipes and variants that exist', () => {
    expect(checkMenuFile(menu, recipes)).toEqual([]);
  });

  test('names courses that point at nothing', () => {
    const broken = {
      ...menu,
      courses: [{ recipe: 'brot' }, { recipe: 'kuchen', variant: 'glutenfrei' }],
      texts: { de: { title: 'Kaffee' } },
    };
    expect(checkMenuFile(broken, recipes).map((problem) => problem.message)).toEqual([
      'is missing',
      'unknown recipe "brot"',
      '"kuchen" has no variant "glutenfrei"',
    ]);
  });
});

describe('collection stats', () => {
  test('counts what the recipes cover', () => {
    const { recipe } = readRecipeFile(base(), 'kuchen');
    const stats = new Map(collectionStats([recipe!], 0).map((target) => [target.label, target]));
    const count = (label: string) => stats.get(label)!.count;
    expect(count('recipes')).toBe(1);
    expect(count('vegan')).toBe(1);
    expect(count('vegetarian')).toBe(1);
    expect(count('timers with a range')).toBe(1);
    expect(count('written in °F')).toBe(1);
    expect(count('pan round')).toBe(1);
    expect(count('amount ranges')).toBe(1);
    expect(count('pieces')).toBe(1);
    expect(count('pinch')).toBe(1);
    expect(count('optional ingredients')).toBe(1);
    expect(count('with variants')).toBe(1);
    expect(count('to taste')).toBe(0);
    expect(isMet(stats.get('recipes')!)).toBe(false);
    expect(isMet(stats.get('pan round')!)).toBe(true);
  });
});
