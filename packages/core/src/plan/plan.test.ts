import type { IngredientLine, ShoppingItem, Unit } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { leftoversOf, rankCookable, rankForLeftovers, type Candidate } from './leftovers';
import { containsWords, correctSearch, suggestNames } from '../text';
import { convertMeasure, nameWithAmount, ProductCatalog, toMeasure } from './products';
import {
  combine,
  needsOf,
  remainingToBuy,
  reserveBought,
  Stock,
  typedSource,
  updateList,
  type Dish,
  type ShoppingLine,
} from './shopping';
import { addDays, monthGrid, startOfWeek, takenBy } from './week';

const catalog = new ProductCatalog([], 'de');
const TODAY = '2026-12-21';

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

const dish = (id: string, lines: IngredientLine[], factor = 1): Dish => ({
  planEntryId: `plan-${id}`,
  recipeId: `recipe-${id}`,
  versionId: `version-${id}`,
  title: id,
  factor,
  lines,
});

let next = 0;
const item = (entry: ShoppingLine, changes: Partial<ShoppingItem> = {}) => ({
  id: `item-${next++}`,
  text: entry.product.name,
  ingredientId: null,
  quantity: entry.quantity,
  unit: entry.unit,
  boughtQuantity: null,
  boughtUnit: null,
  sources: entry.sources,
  ignorePantry: false,
  checkedAt: null,
  pantryItemId: null,
  ...changes,
});
const pantry = (text: string, quantity: number | null, unit: Unit | null, expiresOn?: string) => ({
  id: `pantry-${text}`,
  text,
  ingredientId: null,
  quantity,
  unit,
  expiresOn: expiresOn ?? null,
});
const listFor = (dishes: Dish[]) => combine(dishes.flatMap((entry) => needsOf(entry, catalog)));

describe('own entries', () => {
  const entry = (id: string, de: string, baseKey: string | null) => ({
    id,
    baseKey,
    names: { de, en: null, aliases: [] },
    aisle: 'other',
    flags: [],
    densityGPerMl: null,
    pieceWeightG: null,
    perishability: 'low' as const,
    defaultUnit: null,
    origin: null,
  });
  const riceKey = new ProductCatalog([], 'de').find('Reis').baseKey!;

  test('count before the built-in ones and their copies', () => {
    expect(new ProductCatalog([], 'de').find('Basmatireis').flags).toContain('high_carb');
    const copy = entry('copy', 'Reis', riceKey);
    for (const own of [entry('own', 'Basmatireis', null), entry('own', 'Reis', null)]) {
      const found = new ProductCatalog([copy, own], 'de').find('Basmatireis', 'copy');
      expect(found).toMatchObject({ ingredientId: 'own', flags: [] });
    }
  });

  test('do not take over other things with a similar end', () => {
    const own = entry('own', 'Basmatireis', null);
    expect(new ProductCatalog([own], 'de').find('Reis').baseKey).toBe(riceKey);
  });

  test('are suggested together with the built-in ones', () => {
    const names = new ProductCatalog([entry('own', 'Reiscracker', null)], 'de').names();
    expect(suggestNames(names, 'reiscr', 9)).toEqual(['Reiscracker']);
    expect(suggestNames(names, 'zwieb', 9)).toContain('Zwiebel');
    expect(suggestNames(names, 'basm', 9)).toEqual(['Basmatireis']);
  });
});

describe('spelling', () => {
  test('takes words written together and apart as one product', () => {
    const { key } = catalog.find('Basmatireis');
    expect(catalog.find('Basmati Reis').key).toBe(key);
    expect(catalog.find('Basmati-Reis').key).toBe(key);
    expect(catalog.find('Unbekannte Dinge').key).toBe(catalog.find('Unbekanntedinge').key);
  });

  test('finds texts written the other way', () => {
    expect(containsWords('curry mit basmati reis', 'Basmatireis')).toBe(true);
    expect(containsWords('curry mit basmatireis', 'basmati reis')).toBe(true);
    expect(containsWords('zwei salate', 'eis')).toBe(false);
  });

  test('forgives typing errors in a search', () => {
    const texts = ['gefuellte zucchini mit feta', 'spaghetti mit brokkoli', 'tomatensuppe'];
    expect(correctSearch('Zuchini', texts)).toBe('zucchini');
    expect(correctSearch('zuchin', texts)).toBe('zucchin');
    expect(correctSearch('Spagetti Brokoli', texts)).toBe('spaghetti brokkoli');
    expect(correctSearch('Tomatensupep', texts)).toBe('tomatensuppe');
    // Known words need no help, short and strange ones get none.
    expect(correctSearch('zucchini tomatensuppe', texts)).toBeNull();
    expect(correctSearch('fet', texts)).toBeNull();
    expect(correctSearch('fex', texts)).toBeNull();
    expect(correctSearch('Schokolade', texts)).toBeNull();
    expect(correctSearch('', texts)).toBeNull();
  });

  test('suggests names until one is complete', () => {
    const names = ['Reis', 'Basmatireis', 'Milchreis', 'Basmati Reis'];
    expect(suggestNames(names, 'basm', 5)).toEqual(['Basmatireis']);
    expect(suggestNames(names, 'reis', 5)).toEqual([]);
    expect(suggestNames(names, 'rei', 5)).toEqual(['Reis', 'Milchreis', 'Basmatireis']);
    expect(suggestNames(names, 'basmati-reis', 5)).toEqual([]);
  });
});

describe('names next to amounts', () => {
  const written = (name: string, quantity: number | null, unit: Unit | null, language = 'de') =>
    nameWithAmount(new ProductCatalog([], language as 'de' | 'en').find(name), quantity, unit);

  test('use the plural where the catalog knows it', () => {
    expect(written('Ei', 6, null)).toBe('Eier');
    expect(written('Eier', 1, null)).toBe('Ei');
    expect(written('Apfel', 700, 'g')).toBe('Äpfel');
    expect(written('Tomate', 1, 'can')).toBe('Tomaten');
    expect(written('Zitrone', null, null)).toBe('Zitrone');
    expect(written('cherry', 3, null, 'en')).toBe('Cherries');
    expect(written('Feta', 200, 'g')).toBe('Feta');
  });

  test('different kinds of rice stay apart', () => {
    const catalog = new ProductCatalog([], 'de');
    expect(catalog.find('paella rice').name).toBe('Paellareis');
    expect(catalog.find('Milchreis').name).toBe('Milchreis');
    expect(catalog.find('Sushireis').key).not.toBe(catalog.find('Milchreis').key);
  });
});

describe('adding up', () => {
  test('scales and sums without rounding to packages', () => {
    const lines = listFor([
      dish('Brot', [line('Mehl', 500, 'g')], 1.5),
      dish('Kuchen', [line('Mehl', 0.333, 'kg')]),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity: 1083, unit: 'g' });
    expect(lines[0]!.sources.map((source) => source.title)).toEqual(['Brot', 'Kuchen']);
  });

  test('keeps spoons as long as nothing else is added', () => {
    const [oil] = listFor([
      dish('A', [line('Olivenöl', 2, 'tbsp')]),
      dish('B', [line('Olivenöl', 1, 'tbsp')]),
    ]);
    expect(oil).toMatchObject({ quantity: 3, unit: 'tbsp' });
  });

  test('singular, plural and size are the same thing, another flour is not', () => {
    const lines = listFor([
      dish('A', [line('Zwiebel', 1), line('Mehl', 100, 'g')]),
      dish('B', [line('große Zwiebeln', 2), line('Buchweizenmehl', 100, 'g')]),
    ]);
    expect(lines.filter((entry) => entry.product.name.includes('wiebel'))).toHaveLength(1);
    expect(lines.filter((entry) => entry.product.name.toLowerCase().includes('mehl'))).toHaveLength(
      2,
    );
  });

  test('salt without an amount goes along, water is never bought', () => {
    const lines = listFor([
      dish('A', [line('Salz', null), line('Wasser', 500, 'ml')]),
      dish('B', [line('Salz', 10, 'g')]),
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity: 10, unit: 'g' });
    expect(lines[0]!.sources).toHaveLength(2);
  });

  test('converts between weight, volume and pieces only when it is known how', () => {
    const facts = { densityGPerMl: 0.5, pieceWeightG: 100 };
    expect(convertMeasure(toMeasure(1, 'l'), 'mass', facts)).toBe(500);
    expect(convertMeasure(toMeasure(3, null), 'mass', facts)).toBe(300);
    expect(convertMeasure(toMeasure(1, 'bunch'), 'mass', facts)).toBeNull();
  });
});

describe('the list', () => {
  const soup = dish('Suppe', [line('Zwiebel', 2), line('Butter', 50, 'g')]);
  const all = new Set(['plan-Suppe', 'plan-Kuchen']);

  test('changed servings change the amount, a removed dish takes its items along', () => {
    const items = listFor([soup]).map((entry) => item(entry));
    const more = updateList(items, [{ ...soup, factor: 2 }], all, catalog);
    expect(more.insert).toEqual([]);
    expect(more.update.map(({ line }) => line.quantity).sort()).toEqual([100, 4]);
    expect(updateList(items, [], all, catalog).remove).toHaveLength(2);
    expect(updateList(items, [soup], all, catalog)).toEqual({ insert: [], update: [], remove: [] });
  });

  test('what was bought for a dish is not asked for again', () => {
    const items = listFor([soup]).map((entry) => item(entry, { checkedAt: 1 }));
    expect(updateList(items, [soup], all, catalog).insert).toEqual([]);
    const { insert } = updateList(items, [{ ...soup, factor: 1.5 }], all, catalog);
    expect(insert.map(({ quantity }) => quantity).sort((a, b) => a! - b!)).toEqual([1, 25]);
  });

  test('typed amounts stay when the plan changes', () => {
    const product = catalog.find('Zwiebel');
    const added = updateList(
      listFor([soup]).map((entry) => item(entry)),
      [],
      new Set(),
      catalog,
      [{ product, source: typedSource(3, null) }],
    );
    expect(added.update[0]!.line.quantity).toBe(5);
    const items = [item(added.update[0]!.line)];
    expect(updateList(items, [], all, catalog).update[0]!.line.quantity).toBe(3);
  });

  test('the pantry is subtracted, except from what someone typed in', () => {
    const [onions, butter] = listFor([soup]).map((entry) => item(entry));
    const stock = () =>
      new Stock([pantry('Zwiebeln', 1, null), pantry('Butter', 250, 'g')], catalog);
    const left = remainingToBuy([onions!, butter!], stock(), catalog);
    expect(left.get(onions!.id)).toEqual({ quantity: 1, covered: false, partly: true });
    expect(left.get(butter!.id)).toMatchObject({ covered: true });
    const ignoring = { ...butter!, ignorePantry: true };
    expect(remainingToBuy([ignoring], stock(), catalog).get(ignoring.id)?.quantity).toBe(50);
    const typed = { ...butter!, sources: [typedSource(50, 'g')] };
    expect(remainingToBuy([typed], stock(), catalog).get(typed.id)?.covered).toBe(false);
  });

  test('what was bought for a planned dish is not available for the next one', () => {
    const [bought] = listFor([dish('Suppe', [line('Butter', 250, 'g')])]).map((entry) =>
      item(entry, { checkedAt: 1, pantryItemId: 'pantry-Butter' }),
    );
    const [open] = listFor([dish('Kuchen', [line('Butter', 100, 'g')])]).map((entry) =>
      item(entry),
    );
    const stock = new Stock([pantry('Butter', 250, 'g')], catalog);
    reserveBought([bought!], stock, catalog, new Set(['plan-Suppe']));
    expect(remainingToBuy([open!], stock, catalog).get(open!.id)?.quantity).toBe(100);
  });
});

describe('leftovers', () => {
  const candidate = (title: string, lines: IngredientLine[]): Candidate => ({
    recipeId: title,
    variantId: title,
    title,
    needs: needsOf(dish(title, lines), catalog),
  });

  test('nothing is left when exactly the needed amount was bought', () => {
    const stock = new Stock([pantry('Sahne', 200, 'ml')], catalog);
    const needs = needsOf(dish('Suppe', [line('Sahne', 200, 'ml')]), catalog);
    expect(leftoversOf(stock, needs, TODAY)).toEqual([]);
  });

  test('ranks by what would spoil and by what is missing', () => {
    const stock = new Stock(
      [pantry('Sahne', 200, 'ml', addDays(TODAY, 2)), pantry('Reis', 1, 'kg')],
      catalog,
    );
    const left = leftoversOf(stock, [], TODAY);
    expect(left[0]!.product.name).toContain('ahne');
    const ranked = rankForLeftovers(
      [
        candidate('Milchreis', [line('Reis', 200, 'g'), line('Milch', 1, 'l')]),
        candidate('Rahmsuppe', [line('Sahne', 200, 'ml')]),
        candidate('Toast', [line('Toastbrot', 2, 'slice')]),
      ],
      left,
    );
    expect(ranked.map(({ dish: { title } }) => title)).toEqual(['Rahmsuppe', 'Milchreis']);
    expect(ranked[1]!.missing.map(({ product }) => product.name)).toEqual(['Milch']);
  });

  test('cookable dishes need most of their ingredients at home', () => {
    const left = leftoversOf(new Stock([pantry('Reis', null, null)], catalog), [], TODAY);
    const ranked = rankCookable(
      [
        candidate('Reis', [line('Reis', 200, 'g'), line('Salz', null)]),
        candidate('Braten', [
          line('Rindfleisch', 1, 'kg'),
          line('Karotten', 3),
          line('Reis', 1, 'g'),
        ]),
        candidate('Salat', [line('Kopfsalat', 1)]),
      ],
      left,
    );
    expect(ranked[0]!.dish.title).toBe('Reis');
    expect(ranked.map(({ dish: { title } }) => title)).not.toContain('Salat');
  });
});

describe('weeks', () => {
  test('start where people expect it', () => {
    expect(startOfWeek('2026-12-27', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-27', 0)).toBe('2026-12-27');
  });
  test('a month fills whole weeks', () => {
    const days = monthGrid('2026-02-14', 1);
    expect(days.length % 7).toBe(0);
    expect(days).toContain('2026-02-28');
    expect(days[0]).toBe('2026-01-26');
  });
});

describe('meals that are taken', () => {
  const entry = (id: string, slot: 'dinner' | 'snack') => ({ id, slot, date: '2030-05-06' });
  const entries = [entry('a', 'dinner'), entry('b', 'snack')];

  test('finds another dish for the same meal of a day', () => {
    expect(takenBy(entries, ['2030-05-06'], 'dinner')).toEqual([entries[0]]);
    expect(takenBy(entries, ['2030-05-07'], 'dinner')).toEqual([]);
    expect(takenBy(entries, ['2030-05-06'], 'lunch')).toEqual([]);
  });

  test('leaves out the entry itself and things in between', () => {
    expect(takenBy(entries, ['2030-05-06'], 'dinner', 'a')).toEqual([]);
    expect(takenBy(entries, ['2030-05-06'], 'snack')).toEqual([]);
  });
});
