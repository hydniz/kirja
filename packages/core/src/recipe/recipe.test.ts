import type { IngredientLine, Step } from '@kirja/contracts';
import { describe, expect, it } from 'vitest';
import { baseIngredients } from '../catalog/base-ingredients';
import { builtInCategories, suggestCategories } from '../catalog/categories';
import { flagsOf, IngredientIndex } from '../catalog/match';
import { timeSplit, type RecipeContent } from './content';
import { checkDiet, mentions } from './diet';
import { diffContent, diffWords } from './diff';
import {
  compareRecipes,
  matchesFilter,
  noFilter,
  sourcesOf,
  timeHistogram,
  type RecipeSummary,
} from './library';
import { recipeToMarkdown } from './markdown';
import { splitStep } from './steps';
import {
  applyTranslation,
  carryTranslation,
  countMissing,
  emptyTranslation,
  pickLanguage,
} from './translation';

const line = (id: string, displayName: string, quantity: number | null = null): IngredientLine => ({
  id,
  quantity,
  unit: quantity === null ? null : 'g',
  ingredientId: null,
  displayName,
  preparation: null,
  optional: false,
  note: null,
});
const step = (id: string, text: string): Step => ({
  id,
  text,
  ingredientLineIds: [],
  mediaIds: [],
  timers: [],
  temperature: null,
  dependsOnStepIds: null,
  canHoldMin: null,
  equipment: [],
});
const base: RecipeContent = {
  language: 'de',
  title: 'Korvapuusti',
  description: '',
  servings: 12,
  yieldText: 'Stück',
  difficulty: 'medium',
  times: { prepMin: 30, activeMin: null, passiveMin: 60, totalMin: null },
  pan: null,
  ingredientGroups: [
    { name: 'Teig', items: [line('milk', 'Milch', 250), line('flour', 'Mehl', 500)] },
    { name: 'Füllung', items: [line('butter', 'Butter', 75)] },
  ],
  steps: [step('a', 'Teig kneten.'), step('b', 'Teig gehen lassen.'), step('c', 'Backen.')],
  notes: '',
};
const edit = (change: (copy: RecipeContent) => void): RecipeContent => {
  const copy = JSON.parse(JSON.stringify(base)) as RecipeContent;
  change(copy);
  return copy;
};

describe('diff', () => {
  it('is empty for equal versions', () =>
    expect(
      diffContent(
        base,
        edit(() => {}),
      ),
    ).toEqual([]));

  it('lists changed, added and removed ingredients', () => {
    const after = edit((copy) => {
      copy.ingredientGroups[1]!.items = [line('butter', 'Butter', 100), line('salt', 'Salz', 2)];
      copy.ingredientGroups[0]!.items.pop();
    });
    const changes = diffContent(base, after);
    expect(changes.map(({ targetId, kind, field }) => [targetId, kind, field])).toEqual([
      ['butter', 'changed', 'amount'],
      ['salt', 'added', null],
      ['flour', 'removed', null],
    ]);
    expect(changes[0]).toMatchObject({ from: { quantity: 75 }, to: { quantity: 100 } });
  });

  it('matches by text when ids differ', () => {
    const imported = edit((copy) => {
      copy.ingredientGroups = [
        { name: 'Teig', items: [line('x1', 'Milch', 300), line('x2', 'Weizenmehl', 500)] },
        { name: 'Füllung', items: [line('x3', 'Butter', 75)] },
      ];
      copy.steps = copy.steps.map((item, i) => ({ ...item, id: `y${i}` }));
    });
    const changes = diffContent(base, imported);
    expect(changes).toMatchObject([
      { targetId: 'x1', kind: 'changed', field: 'amount' },
      { targetId: 'x2', kind: 'added' },
      { targetId: 'flour', kind: 'removed' },
    ]);
  });

  it('reports only the step that was moved', () => {
    const after = edit((copy) => copy.steps.unshift(copy.steps.pop()!));
    expect(diffContent(base, after)).toMatchObject([
      { target: 'step', targetId: 'c', kind: 'moved', from: { position: 3 }, to: { position: 1 } },
    ]);
  });

  it('compares texts word by word', () => {
    expect(diffWords('Teig 45 Minuten gehen lassen', 'Teig 60 Minuten gehen lassen')).toEqual([
      { text: 'Teig ', kind: 'same' },
      { text: '45', kind: 'removed' },
      { text: '60', kind: 'added' },
      { text: ' Minuten gehen lassen', kind: 'same' },
    ]);
    const parts = diffWords('bei 180 Grad backen', 'bei 200 Grad Umluft backen');
    const text = (kind: string) =>
      parts
        .filter((p) => p.kind === 'same' || p.kind === kind)
        .map((p) => p.text)
        .join('');
    expect(text('removed')).toBe('bei 180 Grad backen');
    expect(text('added')).toBe('bei 200 Grad Umluft backen');
  });
});

const index = new IngredientIndex(
  baseIngredients.map((item) => ({
    ...item,
    names: { de: item.de, en: item.en, aliases: item.aliases },
  })),
);

describe('catalog', () => {
  it('has unique keys and plausible numbers', () => {
    expect(new Set(baseIngredients.map(({ key }) => key)).size).toBe(baseIngredients.length);
    for (const { key, densityGPerMl, pieceWeightG, flags, en } of baseIngredients) {
      expect(en, key).toBeTruthy();
      expect(flags, key).not.toContain(undefined);
      if (densityGPerMl !== null) expect(densityGPerMl, key).toBeGreaterThan(0);
      if (pieceWeightG !== null) expect(pieceWeightG, key).toBeGreaterThan(0);
    }
  });

  it.each([
    ['Butter', 'butter'],
    ['weiche Butter', 'butter'],
    ['vegane Butter', 'vegan_butter'],
    ['Karotten', 'carrot'],
    ['große Zwiebeln', 'onion'],
    ['rote Zwiebel', 'red_onion'],
    ['Weizenmehl Type 550', 'flour'],
    ['Buchweizenmehl', 'buckwheat_flour'],
    ['Emmermehl', 'flour'],
    ['large eggs', 'egg'],
    ['butter at room temperature', 'butter'],
    ['Tomaten', 'tomato'],
    ['Crème fraîche', 'creme_fraiche'],
    ['Reis', 'rice'],
    ['Eier', 'egg'],
    ['garlic cloves', 'garlic'],
    ['Hähnchenbrustfilet', 'chicken_breast'],
    // "Beeren" without its ending looks like "beer".
    ['rote Beeren', 'frozen_berries'],
    ['Beeren', 'frozen_berries'],
    ['Johannisbeeren', 'redcurrant'],
    // A thickener, not a flour.
    ['Johannisbrotkernmehl', 'locust_bean_gum'],
  ])('finds %s', (name, key) => expect(index.find(name)?.key).toBe(key));

  it.each(['Einhornstaub', 'Xanthan', ''])('does not guess %s', (name) =>
    expect(index.find(name)).toBeNull(),
  );

  it('respects words that rule something out', () => {
    expect(flagsOf('laktosefreie Milch', ['animal', 'dairy', 'lactose'])).toEqual([
      'animal',
      'dairy',
    ]);
    expect(flagsOf('glutenfreie Nudeln', ['gluten', 'high_carb'])).toEqual(['high_carb']);
    expect(flagsOf('pflanzlicher Joghurt', ['animal', 'dairy', 'lactose'])).toEqual([]);
  });

  it('has fixed ids for categories', () => {
    expect(new Set(builtInCategories.map(({ id }) => id)).size).toBe(builtInCategories.length);
    expect(builtInCategories[0]).toMatchObject({
      key: 'breakfast',
      id: '01900000-0000-7000-8000-000000010000',
    });
  });

  it.each([
    ['Apfelkuchen', ['Äpfel', 'Zucker', 'Mehl'], ['dessert', 'sweet']],
    ['Zwiebelkuchen', ['Zwiebeln', 'Speck', 'Mehl'], ['main', 'savory']],
    ['Linsen-Dal', ['Linsen', 'Zwiebel', 'Knoblauch'], ['main', 'savory']],
    ['Tomatensoße', ['Tomaten', 'Knoblauch'], ['sauce', 'savory']],
    ['Unbekannt', ['Wasser'], []],
  ])('suggests categories for %s', (title, names, keys) =>
    expect(suggestCategories(title, names)).toEqual(keys),
  );
});

describe('diet', () => {
  const flagsFor = (item: IngredientLine) =>
    flagsOf(item.displayName, index.find(item.displayName)?.flags ?? []);
  const check = (
    names: string[],
    dietTags: never[] | ['vegan'] | ['vegan', 'vegetarian'] | ['gluten_free'],
    excluded: string[] = [],
  ) =>
    checkDiet(
      { dietTags, excludedIngredients: excluded },
      names.map((name) => line(name, name)),
      flagsFor,
    ).map(({ name }) => name);

  it('finds what breaks a promise', () => {
    expect(check(['Butter', 'Mehl', 'Eier', 'vegane Butter'], ['vegan'])).toEqual([
      'Butter',
      'Eier',
    ]);
    expect(check(['Speck'], ['vegan', 'vegetarian'])).toEqual(['Speck']);
    expect(check(['Mehl', 'glutenfreies Mehl', 'Sojasauce'], ['gluten_free'])).toEqual([
      'Mehl',
      'Sojasauce',
    ]);
    expect(check(['Kardamom, gemahlen', 'Zimt'], [], ['Kardamom'])).toEqual(['Kardamom, gemahlen']);
  });

  it('says what breaks the diet', () => {
    const rules = { dietTags: ['vegan', 'low_carb'] as const, excludedIngredients: ['Reis'] };
    const flags = ['egg', 'high_carb'] as const;
    const found = checkDiet(rules, [line('a', 'Eierreis')], () => flags);
    expect(found.map((warning) => [warning.dietTag, warning.excluded, warning.flags])).toEqual([
      ['vegan', null, ['egg']],
      ['low_carb', null, ['high_carb']],
      [null, 'Reis', []],
    ]);
  });

  it('does not find short words inside of others', () => {
    expect(mentions('Reis', 'Ei')).toBe(false);
    expect(mentions('Haselnusskerne', 'Haselnüsse')).toBe(false);
    expect(mentions('gemahlene Haselnüsse', 'Haselnuss')).toBe(false);
    expect(mentions('Ei', 'Ei')).toBe(true);
    expect(mentions('rote Zwiebeln', 'Zwiebel')).toBe(true);
    expect(mentions('Basmati Reis', 'Basmatireis')).toBe(true);
  });
});

describe('translation', () => {
  const translation = {
    ...emptyTranslation,
    language: 'en',
    title: 'Cinnamon buns',
    yieldText: 'pieces',
    groups: { '0': 'Dough', '1': 'Filling' },
    ingredients: {
      milk: { displayName: 'milk', preparation: null, note: null },
      flour: { displayName: 'flour', preparation: null, note: null },
      butter: { displayName: 'butter', preparation: null, note: null },
    },
    steps: {
      a: { text: 'Knead the dough.', timerLabels: {} },
      b: { text: 'Let the dough rise.', timerLabels: {} },
      c: { text: 'Bake.', timerLabels: {} },
    },
  };

  it('replaces texts and nothing else', () => {
    expect(countMissing(base, translation)).toBe(0);
    const shown = applyTranslation(base, translation);
    expect(shown.ingredientGroups[0]).toMatchObject({
      name: 'Dough',
      items: [{ id: 'milk', displayName: 'milk', quantity: 250 }, { id: 'flour' }],
    });
    expect(shown.steps[2]!.text).toBe('Bake.');
  });

  it('carries over what did not change', () => {
    const after = edit((copy) => {
      copy.steps[1]!.text = 'Teig 1 Stunde gehen lassen.';
      copy.ingredientGroups[1]!.items[0]!.quantity = 100;
      copy.ingredientGroups.reverse();
    });
    const carried = carryTranslation(base, after, translation);
    expect(carried.groups).toEqual({ '0': 'Filling', '1': 'Dough' });
    expect(Object.keys(carried.steps)).toEqual(['a', 'c']);
    expect(countMissing(after, carried)).toBe(1);
    const mixed = applyTranslation(after, { ...carried, language: 'en' });
    expect(mixed.steps[1]!.text).toBe('Teig 1 Stunde gehen lassen.');
  });

  it('picks the first language a person reads', () => {
    expect(pickLanguage('fi', ['en', 'de'], ['de', 'en'])).toBe('de');
    expect(pickLanguage('en-GB', [], ['en'])).toBe('en-GB');
    expect(pickLanguage('fi', [], ['de'])).toBe('fi');
  });
});

describe('steps', () => {
  it('marks times, temperatures and ingredients', () => {
    const timer = {
      id: 't',
      label: 'Backen',
      durationSec: 900,
      maxDurationSec: null,
      kind: 'passive' as const,
    };
    const parts = splitStep(
      {
        text: 'Den Feta zugeben und bei 180 °C Umluft 15 Minuten backen.',
        timers: [timer],
        temperature: null,
      },
      [line('feta', 'Feta')],
    );
    expect(parts.map(({ kind, text }) => [kind, text])).toEqual([
      ['text', 'Den '],
      ['ingredient', 'Feta'],
      ['text', ' zugeben und bei '],
      ['temperature', '180 °C Umluft'],
      ['text', ' '],
      ['timer', '15 Minuten'],
      ['text', ' backen.'],
    ]);
    expect(parts.map(({ text }) => text).join('')).toContain('15 Minuten backen.');
  });

  it('finds plurals and parts of compounds', () => {
    const lines = [line('o', 'große Zwiebeln'), line('f', 'Weizenmehl'), line('t', 'Mehl')];
    const parts = splitStep(
      { text: 'Zwiebel schneiden, Mehl sieben.', timers: [], temperature: null },
      lines,
    );
    expect(parts.filter((part) => part.kind === 'ingredient')).toEqual([
      { kind: 'ingredient', text: 'Zwiebel', lineId: 'o' },
      { kind: 'ingredient', text: 'Mehl', lineId: 't' },
    ]);
  });
});

it('exports Markdown', () => {
  expect(
    recipeToMarkdown(
      { ...base, notes: 'Mit *viel* Zimt.' },
      { url: 'https://example.com/r', attribution: null },
    ),
  ).toMatchInlineSnapshot(`
    "# Korvapuusti

    12 Stück  
    Zeit: 1 Std. 30 Min.

    ## Zutaten

    ### Teig

    - 250 g Milch
    - 500 g Mehl

    ### Füllung

    - 75 g Butter

    ## Zubereitung

    1. Teig kneten.
    2. Teig gehen lassen.
    3. Backen.

    ## Notizen

    Mit \\*viel\\* Zimt.

    Quelle: <https://example.com/r>
    "
  `);
});

describe('library', () => {
  const now = Date.UTC(2026, 11, 20);
  const recipe = (over: Partial<RecipeSummary>): RecipeSummary => ({
    id: 'r',
    libraryId: 'l1',
    versionId: 'v',
    isSaved: false,
    title: 'Linsen-Dal',
    coverMediaId: null,
    languages: ['de'],
    categoryIds: ['main', 'savory'],
    tags: [],
    sourceName: 'Oma',
    archivedAt: null,
    origin: 'user',
    difficulty: 'easy',
    totalMin: 40,
    variantCount: 1,
    dietTags: ['vegan'],
    ingredients: ['rote linsen', 'kreuzkuemmel'],
    searchText: 'linsen dal rote linsen kreuzkuemmel',
    createdAt: 1,
    rating: 4,
    lastCookedAt: now - 9 * 86_400_000,
    cookCount: 2,
    likedBy: ['paula'],
    dislikedBy: ['mama'],
    ...over,
  });
  const facets = new Map([
    ['main', 'course'],
    ['side', 'course'],
    ['savory', 'flavor'],
    ['sweet', 'flavor'],
  ]);
  it.each([
    [{}, true],
    [{ search: 'Kreuzkümmel dal' }, true],
    [{ search: 'feta' }, false],
    [{ search: 'Rotelinsen' }, true],
    [{ withIngredients: ['Rotelinsen'] }, true],
    [{ categoryIds: ['side', 'main'] }, true],
    [{ categoryIds: ['main', 'sweet'] }, false],
    [{ libraryIds: ['l2'] }, false],
    [{ languages: ['en'] }, false],
    [{ languages: ['de-AT'] }, true],
    [{ maxMinutes: 30 }, false],
    [{ minRating: 4 }, true],
    [{ cooked: 'never' }, false],
    [{ cooked: 'not_recently' }, false],
    [{ dietTags: ['vegan'] }, true],
    [{ withIngredients: ['Linsen'] }, true],
    [{ withoutIngredients: ['Linsen'] }, false],
    [{ likedBy: 'paula' }, true],
    [{ notDislikedBy: 'mama' }, false],
  ] as const)('%j', (filter, expected) =>
    expect(matchesFilter(recipe({}), { ...noFilter, ...filter }, facets, now)).toBe(expected),
  );

  it('hides AI recipes on request', () => {
    const ai = recipe({ origin: 'ai_edited' });
    expect(matchesFilter(ai, { ...noFilter, origin: 'without_ai' }, facets, now)).toBe(false);
    const from = (sources: string[]) => matchesFilter(ai, { ...noFilter, sources }, facets, now);
    expect([from(['Oma']), from(['Opa', 'Oma']), from(['Opa'])]).toEqual([true, true, false]);
    expect(
      sourcesOf([{ sourceName: 'Opa' }, ...[1, 2].map(() => ({ sourceName: 'Oma' }))]),
    ).toEqual(['Oma', 'Opa']);
    const photo = recipe({ origin: 'imported_photo' });
    expect(matchesFilter(photo, { ...noFilter, origin: 'without_ai' }, facets, now)).toBe(true);
    expect(matchesFilter(photo, { ...noFilter, origin: 'humans' }, facets, now)).toBe(false);
  });

  it('filters by a range of minutes and counts recipes per range', () => {
    const within = (
      totalMin: number | null,
      minMinutes: number | null,
      maxMinutes: number | null,
    ) => matchesFilter(recipe({ totalMin }), { ...noFilter, minMinutes, maxMinutes }, facets, now);
    expect(within(25, 20, 30)).toBe(true);
    expect(within(15, 20, null)).toBe(false);
    expect(within(null, 20, null)).toBe(false);
    expect(within(500, null, null)).toBe(true);
    const counts = timeHistogram([
      { totalMin: 5 },
      { totalMin: 10 },
      { totalMin: 25 },
      { totalMin: 2000 },
      { totalMin: null },
    ]);
    expect(counts[0]).toBe(2);
    expect(counts[3]).toBe(1);
    expect(counts.at(-1)).toBe(1);
  });

  it('keeps recipes that fit every chosen taster', () => {
    const needs = new Map([
      ['lena', { dietTags: ['lactose_free' as const], avoidIngredients: ['koriander'] }],
    ]);
    const fits = (changes: Parameters<typeof recipe>[0]) =>
      matchesFilter(recipe(changes), { ...noFilter, fitsFor: ['lena'] }, facets, now, (id) =>
        needs.get(id),
      );
    expect(fits({ dietTags: ['lactose_free'] })).toBe(true);
    expect(fits({ dietTags: [] })).toBe(false);
    expect(fits({ dietTags: ['lactose_free'], ingredients: ['koriander'] })).toBe(false);
    expect(fits({ dietTags: ['lactose_free'], dislikedBy: ['lena'] })).toBe(false);
  });

  it('sorts', () => {
    const list = [
      recipe({ title: 'Öl', rating: null }),
      recipe({ title: 'Apfel', rating: 5 }),
      recipe({ title: 'Pizza' }),
    ];
    const titles = (sort: 'name' | 'rating') =>
      [...list].sort(compareRecipes(sort, 'de')).map(({ title }) => title);
    expect(titles('name')).toEqual(['Apfel', 'Öl', 'Pizza']);
    expect(titles('rating')).toEqual(['Apfel', 'Pizza', 'Öl']);
  });

  it('the cheapest and lightest come first, unknown ones last', () => {
    const list = ['Pizza', 'Apfel', 'Öl', 'Brot'].map((title) => recipe({ id: title, title }));
    const costs = new Map([
      ['Pizza', { price: 2.5, kcal: 900 }],
      ['Apfel', { price: null, kcal: 52 }],
      ['Brot', { price: 0.4, kcal: null }],
    ]);
    const titles = (sort: 'price' | 'energy') =>
      [...list].sort(compareRecipes(sort, 'de', costs)).map(({ title }) => title);
    expect(titles('price')).toEqual(['Brot', 'Pizza', 'Apfel', 'Öl']);
    expect(titles('energy')).toEqual(['Apfel', 'Pizza', 'Brot', 'Öl']);
  });

  it('only saved ones are left when asked for', () => {
    const wanted = { ...noFilter, savedOnly: true };
    expect(matchesFilter(recipe({}), wanted, new Map(), now)).toBe(false);
    expect(matchesFilter(recipe({ isSaved: true }), wanted, new Map(), now)).toBe(true);
  });
});

describe('working and waiting time', () => {
  const times = { prepMin: null, activeMin: null, passiveMin: null, totalMin: null };
  const timer = (minutes: number, kind: 'active' | 'passive') => ({
    id: `t${minutes}${kind}`,
    label: '',
    durationSec: minutes * 60,
    maxDurationSec: null,
    kind,
  });
  const steps = [
    { ...step('s1', 'Knead.'), timers: [timer(10, 'active')] },
    { ...step('s2', 'Let rise.'), timers: [timer(60, 'passive'), timer(30, 'passive')] },
  ];

  it('uses the times the author gave', () => {
    const split = timeSplit({
      times: { ...times, prepMin: 10, activeMin: 20, passiveMin: 90 },
      steps,
    });
    expect(split).toEqual({ total: 120, work: 30, wait: 90 });
  });

  it('takes the waiting time from the steps and the rest of the total as work', () => {
    expect(timeSplit({ times: { ...times, totalMin: 120 }, steps })).toEqual({
      total: 120,
      work: 30,
      wait: 90,
    });
  });

  it('adds the waiting timers to a working time given alone', () => {
    expect(timeSplit({ times: { ...times, activeMin: 15 }, steps })).toEqual({
      total: 105,
      work: 15,
      wait: 90,
    });
  });

  it('fills the missing part from the total', () => {
    expect(timeSplit({ times: { ...times, activeMin: 25, totalMin: 40 }, steps: [] })).toEqual({
      total: 40,
      work: 25,
      wait: 15,
    });
  });

  it('shows no split when nothing waits', () => {
    const given = { ...times, activeMin: 25, passiveMin: 0, totalMin: 25 };
    expect(timeSplit({ times: given, steps: [] })).toEqual({ total: 25, work: null, wait: null });
  });

  it('shows no split when it cannot be told', () => {
    expect(timeSplit({ times: { ...times, totalMin: 30 }, steps: [] })).toEqual({
      total: 30,
      work: null,
      wait: null,
    });
    expect(timeSplit({ times: { ...times, totalMin: 60 }, steps })).toEqual({
      total: 60,
      work: null,
      wait: null,
    });
  });
});
