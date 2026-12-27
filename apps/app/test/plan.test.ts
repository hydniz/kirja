import type { IngredientLine, PantryItem, ShoppingItem, Unit } from '@kirja/contracts';
import {
  baseIngredients,
  parseIngredient,
  totalsOf,
  upperEnd,
  type RecipeContent,
} from '@kirja/core';
import { isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, test } from 'vitest';
import { tables } from '@/data/tables';
import {
  addIngredient,
  findPackage,
  loadOwnIngredients,
  mergeIngredients,
  saveFinds,
  valuesOfBase,
} from '@/features/catalog/store';
import * as staples from '@/features/pantry/staples';
import * as pantry from '@/features/pantry/store';
import { loadCatalog, withTitles } from '@/features/plan/dishes';
import * as plan from '@/features/plan/store';
import * as recipes from '@/features/recipes/store';
import * as shopping from '@/features/shopping/store';
import { createTestServer, secondDevice, signUp, type Device, type Server } from './support';

let server: Server;
let anna: Device;
let shopper: shopping.Shopper;
let libraryId: string;

const line = (displayName: string, quantity: number | null, unit: Unit | null): IngredientLine => ({
  id: displayName,
  quantity,
  unit,
  ingredientId: null,
  displayName,
  preparation: null,
  optional: false,
  note: null,
});
const dish = (title: string, items: IngredientLine[]): RecipeContent => ({
  language: 'en',
  title,
  description: '',
  servings: 2,
  yieldText: '',
  difficulty: 'easy',
  times: { prepMin: null, activeMin: null, passiveMin: null, totalMin: null },
  pan: null,
  ingredientGroups: [{ name: null, items }],
  steps: [],
  notes: '',
});
const create = (title: string, items: IngredientLine[]) =>
  recipes.createRecipe(anna.db, shopper, {
    libraryId,
    content: dish(title, items),
    tags: [],
    sourceName: null,
    categoryIds: [],
    photoIds: [],
    origin: 'user',
    source: recipes.manualSource,
  });
const items = async (device = anna) =>
  (await device.db.orm
    .select()
    .from(tables.shoppingItems)
    .where(isNull(tables.shoppingItems.deletedAt))) as ShoppingItem[];
/** The list writes names the way the catalog does: "flour" becomes "Flour". */
const isNamed = (text: string) => (row: { text: string }) =>
  row.text.toLowerCase() === text.toLowerCase();
const item = async (text: string) => (await items()).find(isNamed(text));
const stored = async (text: string): Promise<PantryItem | undefined> =>
  (await staples.loadPantry(anna.db.orm, shopper.householdId)).find(isNamed(text));
/** Puts things in the pantry, given like "1 kg flour". */
const keep = async (texts: string[], location: pantry.Location = 'pantry') => {
  const ids: string[] = [];
  for (const text of texts) {
    const { quantity, unit, name } = parseIngredient(text, 'en');
    ids.push(
      await pantry.addToPantry(anna.db, shopper, {
        text: name,
        quantity: quantity === null ? null : upperEnd(quantity),
        unit,
        location,
        expiresOn: null,
        openedOn: null,
      }),
    );
  }
  return ids;
};
const planned = (recipeId: string, over: Partial<plan.NewEntry> = {}) =>
  plan.planDish(anna.db, shopper, {
    date: '2030-05-06',
    slot: 'dinner',
    recipeId,
    recipeTitle: 'Dish',
    toList: true,
    ...over,
  });

beforeEach(async () => {
  server = await createTestServer();
  anna = await signUp(server, 'Anna');
  const libraries = await anna.db.orm.select().from(tables.libraries);
  const household = libraries.find((row) => row.kind === 'household')!;
  libraryId = household.id;
  shopper = { userId: anna.userId, householdId: household.householdId!, language: 'en' };
});

describe('plan and list', () => {
  test('adds up what two dishes need and follows changes of the plan', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    const bread = await create('Bread', [line('Flour', 0.5, 'kg')]);
    const first = await planned(pancakes.recipeId);
    await planned(bread.recipeId, { date: '2030-05-07' });
    expect(await items()).toHaveLength(1);
    expect((await items())[0]!.sources).toHaveLength(2);

    await plan.changeEntry(anna.db, shopper, first, { servings: 4 });
    const [flour] = await items();
    expect(flour!.sources.find((source) => source.planEntryId === first)?.quantity).toBe(400);

    await plan.removeEntry(anna.db, shopper, first);
    expect((await items())[0]!.sources).toHaveLength(1);
    await plan.restoreEntry(anna.db, shopper, first, true);
    expect((await items())[0]!.sources).toHaveLength(2);
  });

  test('leaves dishes alone that are not on the list', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    const id = await planned(pancakes.recipeId, { toList: false });
    await plan.changeEntry(anna.db, shopper, id, { servings: 6 });
    expect(await items()).toEqual([]);
  });

  test('takes a planned dish off the list and leaves it in the plan', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    const id = await planned(pancakes.recipeId);
    await shopping.takePlanFromList(anna.db, shopper, [id]);
    expect(await items()).toEqual([]);
    const day = '2030-05-06';
    expect(await plan.loadPlan(anna.db.orm, shopper.householdId, day, day)).toHaveLength(1);
  });

  test('repeats a dish on several days', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    await planned(pancakes.recipeId, { servings: 3 });
    const load = () => plan.loadPlan(anna.db.orm, shopper.householdId, '2030-05-06', '2030-05-31');
    const [entry] = await load();
    const dates = ['2030-05-14', '2030-05-22'];
    expect(await plan.repeatEntry(anna.db, shopper, entry!, dates, 'lunch')).toHaveLength(2);
    const added = (await load()).slice(1);
    expect(added.map((row) => [row.date, row.slot, row.servings])).toEqual([
      ['2030-05-14', 'lunch', 3],
      ['2030-05-22', 'lunch', 3],
    ]);
  });

  test('takes the servings of the recipe when none are given', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    await planned(pancakes.recipeId);
    const [entry] = await plan.loadPlan(
      anna.db.orm,
      shopper.householdId,
      '2030-05-06',
      '2030-05-06',
    );
    expect(entry!.servings).toBe(2);
  });

  test('copies a week to the same weekdays', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    await planned(pancakes.recipeId, { date: '2030-05-08' });
    await plan.copyWeek(anna.db, shopper, '2030-05-06', '2030-05-13');
    const next = await plan.loadPlan(anna.db.orm, shopper.householdId, '2030-05-13', '2030-05-19');
    expect(next.map((entry) => entry.date)).toEqual(['2030-05-15']);
  });

  test('leftovers stay leftovers in a copied week', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    await planned(pancakes.recipeId, { date: '2030-05-08' });
    await planned(pancakes.recipeId, { date: '2030-05-09', isLeftoverMeal: true });
    const ids = await plan.copyWeek(anna.db, shopper, '2030-05-06', '2030-05-13');
    expect(ids).toHaveLength(2);
    const next = await plan.loadPlan(anna.db.orm, shopper.householdId, '2030-05-13', '2030-05-19');
    expect(next.map((entry) => entry.isLeftoverMeal)).toEqual([false, true]);
  });

  test('a planned dish goes by the name its recipe has now', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    await planned(pancakes.recipeId, { date: '2030-05-08', recipeTitle: 'An old name' });
    const entries = await plan.loadPlan(
      anna.db.orm,
      shopper.householdId,
      '2030-05-08',
      '2030-05-08',
    );
    const shown = await withTitles(anna.db.orm, entries, 'en');
    expect(shown.map((entry) => entry.recipeTitle)).toEqual(['Pancakes']);
    const gone = await withTitles(anna.db.orm, [{ ...entries[0]!, recipeId: 'elsewhere' }], 'en');
    expect(gone[0]!.recipeTitle).toBe('An old name');
  });

  test('puts a single recipe on the list and takes it off again', async () => {
    const pancakes = await create('Pancakes', [line('Flour', 200, 'g')]);
    const versions = await anna.db.orm.select().from(tables.recipeVersions);
    const version = versions.find((row) => row.id === pancakes.versionId)!;
    const { recipeId } = pancakes;
    const id = await shopping.addRecipeToList(anna.db, shopper, { recipeId, version, factor: 2 });
    expect((await items())[0]!.sources[0]).toMatchObject({ planEntryId: id, quantity: 400 });
    await shopping.removeRecipeFromList(anna.db, shopper, id);
    expect(await items()).toEqual([]);
  });

  test('two devices that start a list offline end up with one', async () => {
    const phone = await secondDevice(server, anna);
    phone.online = false;
    await shopping.addTyped(anna.db, shopper, null, '2 lemons');
    await shopping.addTyped(phone.db, shopper, null, '1 l milk');
    phone.online = true;
    await anna.settle();
    await phone.settle();
    await anna.settle();
    const lists = await anna.db.orm.select().from(tables.shoppingLists);
    expect(lists).toHaveLength(1);
    expect(await items()).toHaveLength(2);
    expect(await items(phone)).toHaveLength(2);
  });
});

describe('purchases', () => {
  const buy = async (text: string, quantity: number, unit: Unit | null, toPantry = true) => {
    const { id } = (await item(text))!;
    await shopping.checkOff(anna.db, shopper, id, { quantity, unit }, toPantry);
    return id;
  };

  test('go to the pantry and come back out when unchecked', async () => {
    await shopping.addTyped(anna.db, shopper, null, '500 g flour');
    const id = await buy('flour', 1, 'kg');
    expect(await stored('flour')).toMatchObject({ quantity: 1, unit: 'kg', location: 'pantry' });
    await shopping.changeBought(anna.db, shopper, id, { quantity: 2, unit: 'kg' });
    expect(await stored('flour')).toMatchObject({ quantity: 2, unit: 'kg' });
    await shopping.uncheck(anna.db, id);
    expect(await stored('flour')).toBeUndefined();
    expect(await item('flour')).toMatchObject({ checkedAt: null, boughtQuantity: null });
  });

  test('are added to what is there in its unit', async () => {
    await keep(['1 kg flour']);
    await shopping.addTyped(anna.db, shopper, null, '500 g flour');
    await buy('flour', 500, 'g');
    expect(await stored('flour')).toMatchObject({ quantity: 1.5, unit: 'kg' });
  });

  test('stay out of the pantry when the household does not want that', async () => {
    await shopping.addTyped(anna.db, shopper, null, '500 g flour');
    await buy('flour', 500, 'g', false);
    expect(await stored('flour')).toBeUndefined();
  });
});

describe('pantry', () => {
  test('takes used amounts out and removes what is used up', async () => {
    const ids = await keep(['1 kg flour', '3 eggs', 'salt']);
    await pantry.deduct(anna.db, shopper, [
      { id: ids[0]!, taken: 250 },
      { id: ids[1]!, taken: 3 },
      { id: ids[2]!, taken: 5 },
    ]);
    expect(await stored('flour')).toMatchObject({ quantity: 0.75, unit: 'kg' });
    expect(await stored('eggs')).toBeUndefined();
    expect(await stored('salt')).toMatchObject({ quantity: null });
  });

  test('staples go on the list once when they run low', async () => {
    const always = { quantity: null, unit: null };
    const [flour, milk] = await keep(['1 kg flour', '1 l milk']);
    await staples.setStaple(anna.db, shopper, 'flour', { quantity: 500, unit: 'g' });
    await staples.setStaple(anna.db, shopper, 'milk', always);
    expect(await items()).toEqual([]);
    // Nothing of it is there, so it is wanted from the start.
    await staples.setStaple(anna.db, shopper, 'butter', always);
    expect(await item('butter')).toMatchObject({ quantity: null, manual: true });

    await pantry.deduct(anna.db, shopper, [{ id: flour!, taken: 400 }]);
    expect(await item('flour')).toBeUndefined();
    await pantry.deduct(anna.db, shopper, [{ id: flour!, taken: 200 }]);
    const listed = (await item('flour'))!;
    expect(listed).toBeDefined();
    // Taken off by hand it stays off, although even less is left.
    await shopping.removeItems(anna.db, [listed.id]);
    await pantry.deduct(anna.db, shopper, [{ id: flour!, taken: 100 }]);
    expect(await item('flour')).toBeUndefined();

    const added = await pantry.removePantryItems(anna.db, shopper, [milk!]);
    expect(await item('milk')).toMatchObject({ id: added[0] });
    await pantry.restorePantryItems(anna.db, [milk!], added);
    expect(await item('milk')).toBeUndefined();
    expect(await stored('milk')).toBeDefined();
  });

  test('a staple that a dish needs too is bought although some is at home', async () => {
    const [flour] = await keep(['1 kg flour']);
    await staples.setStaple(anna.db, shopper, 'flour', { quantity: 500, unit: 'g' });
    await planned((await create('Bread', [line('Flour', 300, 'g')])).recipeId);
    await pantry.deduct(anna.db, shopper, [{ id: flour!, taken: 600 }]);
    expect(await items()).toHaveLength(1);
    expect(await item('flour')).toMatchObject({ quantity: 300, ignorePantry: true });
  });

  test('merging two ingredients keeps the price and finds everything under both names', async () => {
    const blank = { ...valuesOfBase(baseIngredients[0]!), aisle: 'other', flags: [] };
    const named = (en: string) => ({ ...blank, names: { de: null, en, aliases: [] } });
    await addIngredient(anna.db, shopper.householdId, named('Zatar'));
    await addIngredient(anna.db, shopper.householdId, named('Mountain blend'));
    const paid = { amount: 2, currency: 'EUR', quantity: 50, unit: 'g', paidOn: '2030-01-01' };
    const price = paid as Parameters<typeof saveFinds>[3]['price'];
    await saveFinds(anna.db, shopper, 'Mountain blend', { price });
    await keep(['50 g mountain blend']);

    const own = await loadOwnIngredients(anna.db.orm, shopper.householdId);
    const [into, from] = ['Zatar', 'Mountain blend'].map((name) =>
      own.find((entry) => entry.names.en === name),
    );
    const find = async (name: string, id: string | null = null) =>
      (await loadCatalog(anna.db.orm, shopper.householdId, 'en')).find(name, id);
    const pair = { from: from!, into: into! };
    const takeBack = await mergeIngredients(anna.db, shopper.householdId, 'en', pair);
    const { text, ingredientId } = (await stored('mountain blend'))!;
    expect(await find(text, ingredientId)).toMatchObject({ ingredientId: into!.id, name: 'Zatar' });
    expect(await find('Zatar')).toMatchObject({ price });

    await takeBack();
    expect(await find(text, ingredientId)).toMatchObject({ ingredientId: from!.id, price });
    expect(await find('Zatar')).toMatchObject({ price: null });

    // Into a built-in one, which the household has no copy of yet.
    const flour = baseIngredients.find(({ key }) => key === 'flour')!;
    const undo = await mergeIngredients(anna.db, shopper.householdId, 'en', {
      from: from!,
      into: flour,
    });
    expect(await find(text, ingredientId)).toMatchObject({
      baseKey: 'flour',
      isKnown: true,
      price,
    });
    await undo();
    expect(await find('flour')).toMatchObject({ ingredientId: null, price: null });
  });

  test('a photo changes only the place it shows', async () => {
    await keep(['6 eggs', '200 g butter', '1 l milk'], 'fridge');
    await keep(['1 kg flour']);
    const eggs = (await stored('eggs'))!;
    const butter = (await stored('butter'))!;
    await pantry.applyScan(
      anna.db,
      shopper,
      'fridge',
      [
        { text: '2 eggs', existing: eggs, mode: 'replace', energy: null, expiresOn: null },
        { text: '250 g butter', existing: butter, mode: 'add', energy: null, expiresOn: null },
        { text: '1 cucumber', existing: null, mode: 'replace', energy: null, expiresOn: null },
      ],
      true,
    );
    expect(await stored('eggs')).toMatchObject({ quantity: 2 });
    expect(await stored('butter')).toMatchObject({ quantity: 450 });
    expect(await stored('cucumber')).toMatchObject({ quantity: 1, location: 'fridge' });
    expect(await stored('milk')).toBeUndefined();
    expect(await stored('flour')).toMatchObject({ quantity: 1, unit: 'kg' });
  });

  test('a photo without an amount keeps the known one', async () => {
    await keep(['200 g butter', '1 l milk'], 'fridge');
    const butter = (await stored('butter'))!;
    const lines = [
      { text: 'butter', existing: butter, mode: 'replace' as const, energy: null, expiresOn: null },
    ];
    await pantry.applyScan(anna.db, shopper, 'fridge', lines, false);
    expect(await stored('butter')).toMatchObject({ quantity: 200, unit: 'g' });
    expect(await stored('milk')).toBeDefined();
  });

  test('a receipt fills the pantry and tells what a dish costs', async () => {
    await keep(['6 eggs'], 'fridge');
    await pantry.applyPurchase(
      anna.db,
      shopper,
      [
        { text: '1 kg flour', place: 'pantry', existing: null, price: 0.8 },
        { text: '10 eggs', place: 'fridge', existing: (await stored('eggs'))!, price: 3 },
        { text: '1 dragon fruit', place: 'fridge', existing: null, price: null },
      ],
      { currency: 'EUR', paidOn: '2030-05-06' },
    );
    expect(await stored('flour')).toMatchObject({ quantity: 1, unit: 'kg', location: 'pantry' });
    expect(await stored('eggs')).toMatchObject({ quantity: 6 });
    expect(await stored('dragon fruit')).toMatchObject({ location: 'fridge' });

    const catalog = await loadCatalog(anna.db.orm, shopper.householdId, 'en');
    const lines = [line('flour', 500, 'g'), line('eggs', 2, null), line('dragon fruit', 1, null)];
    const { price } = totalsOf(lines, 1, catalog);
    expect(price).toMatchObject({ value: 1, currency: 'EUR', missing: ['dragon fruit'] });
  });

  test('what is bought gets a date, printed ones count more than expected ones', async () => {
    const buy = (text: string, expiresOn: string | null = null) =>
      pantry.applyPurchase(
        anna.db,
        shopper,
        [{ text, place: 'fridge', existing: null, price: null, expiresOn }],
        { currency: 'EUR', paidOn: '2030-05-06' },
      );
    const all = async (text: string) =>
      (await staples.loadPantry(anna.db.orm, shopper.householdId)).filter(isNamed(text));

    await buy('1 l milk');
    await buy('1 l milk');
    const [milk, ...others] = await all('milk');
    expect(milk).toMatchObject({ quantity: 2, expiresIsGuess: true });
    expect(milk!.expiresOn).not.toBeNull();
    expect(others).toEqual([]);
    // Another date is another package.
    await buy('1 l milk', '2031-01-02');
    expect(await all('milk')).toHaveLength(2);
    expect(await all('milk')).toContainEqual(
      expect.objectContaining({ quantity: 1, expiresOn: '2031-01-02', expiresIsGuess: false }),
    );
    await buy('1 kg flour');
    expect(await stored('flour')).toMatchObject({ expiresOn: null, expiresIsGuess: null });

    // A photo of what was checked off before only adds the date.
    await buy('500 g yogurt');
    const yogurt = (await stored('yogurt'))!;
    const line = { text: '500 g yogurt', place: 'fridge' as const, existing: yogurt, price: null };
    await pantry.applyPurchase(anna.db, shopper, [{ ...line, expiresOn: '2031-02-03' }], {
      currency: 'EUR',
      paidOn: '2030-05-06',
    });
    expect(await all('yogurt')).toMatchObject([
      { quantity: 500, expiresOn: '2031-02-03', expiresIsGuess: false },
    ]);
  });

  test('a scanned package is known the next time', async () => {
    const code = '4006381333931';
    const { householdId } = shopper;
    const name = async () => (await findPackage(anna.db.orm, householdId, code))?.text;
    expect(await name()).toBeUndefined();
    const amount = { quantity: 1, unit: 'l' as const };
    await saveFinds(anna.db, shopper, 'Milk', { package: { code, text: 'Milk', ...amount } });
    expect(await findPackage(anna.db.orm, householdId, code)).toEqual({
      code,
      text: 'Milk',
      ...amount,
    });
    // Corrected: the number belongs to one product only.
    const text = 'Oat drink';
    await saveFinds(anna.db, shopper, text, { package: { code, text, ...amount } });
    expect(await name()).toBe(text);
    await saveFinds(anna.db, shopper, 'Milk', {
      package: { code: '96385074', text: 'Milk', quantity: null, unit: null },
    });
    expect(await name()).toBe(text);
  });

  test('typical values of the built-in catalog are never stored', async () => {
    const productOf = async (name: string) =>
      (await loadCatalog(anna.db.orm, shopper.householdId, 'en')).find(name);
    expect((await productOf('honey')).typicalEnergy).toMatchObject({ isEstimate: true });
    await saveFinds(anna.db, shopper, 'honey', {
      price: { amount: 5, currency: 'EUR', quantity: 500, unit: 'g', paidOn: '2030-05-06' },
    });
    await addIngredient(anna.db, shopper.householdId, {
      ...valuesOfBase(baseIngredients.find(({ key }) => key === 'maple_syrup')!),
    });
    const rows = await anna.db.orm.select().from(tables.ingredients);
    for (const name of ['Honey', 'Maple syrup']) {
      const row = rows.find(({ names }) => names.en === name);
      expect(row).toMatchObject({ energy: null });
      expect(row).not.toHaveProperty('typicalEnergy');
      expect(await productOf(name)).toMatchObject({ energy: null, typicalEnergy: { per: 'g' } });
    }
  });

  test('newer prices and values from labels win', async () => {
    const productOf = async (name: string) =>
      (await loadCatalog(anna.db.orm, shopper.householdId, 'en')).find(name);
    const pay = (amount: number, paidOn: string) =>
      pantry.applyPurchase(
        anna.db,
        shopper,
        [{ text: '1 l milk', place: 'fridge', existing: null, price: amount }],
        { currency: 'EUR', paidOn },
      );
    await pay(1.2, '2030-05-06');
    await pay(0.9, '2029-01-01');
    expect((await productOf('milk')).price).toMatchObject({ amount: 1.2 });
    await pay(1.4, '2030-06-01');
    expect((await productOf('milk')).price).toMatchObject({ amount: 1.4 });

    const see = (kcal: number, isEstimate: boolean) =>
      pantry.applyScan(
        anna.db,
        shopper,
        'fridge',
        [
          {
            text: '1 l milk',
            existing: null,
            mode: 'replace',
            energy: { kcal, per: 'ml', isEstimate },
            expiresOn: null,
          },
        ],
        false,
      );
    await see(60, true);
    expect((await productOf('milk')).energy).toMatchObject({ kcal: 60, isEstimate: true });
    await see(64, false);
    await see(50, true);
    expect((await productOf('milk')).energy).toMatchObject({ kcal: 64, isEstimate: false });
    // The price stayed, and there is still only one entry for milk.
    expect((await productOf('milk')).price).toMatchObject({ amount: 1.4 });
    const rows = await anna.db.orm.select().from(tables.ingredients);
    expect(rows.filter((row) => row.baseKey === 'milk')).toHaveLength(1);
  });
});
