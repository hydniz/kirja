import { api, type IngredientLine, type ShoppingItem } from '@kirja/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, test } from 'vitest';
import { tables } from '@/data/tables';
import {
  clearDraft,
  loadDrafts,
  loadElsewhere,
  progressOf,
  saveDraft,
  type CookDraft,
} from '@/features/cook/draft';
import * as plan from '@/features/plan/store';
import { loadWishes, wishFor } from '@/features/plan/wishes';
import * as recipes from '@/features/recipes/store';
import * as shopping from '@/features/shopping/store';
import { createTestServer, secondDevice, signUp, type Device, type Server } from './support';

let server: Server;
let anna: Device;
let shopper: shopping.Shopper;
let libraries: { personal: string; household: string };

const line = (displayName: string): IngredientLine => ({
  id: displayName,
  quantity: 200,
  unit: 'g',
  ingredientId: null,
  displayName,
  preparation: null,
  optional: false,
  note: null,
});
const create = (title: string, libraryId = libraries.household) =>
  recipes.createRecipe(anna.db, shopper, {
    libraryId,
    content: {
      language: 'en',
      title,
      description: '',
      servings: 2,
      yieldText: '',
      difficulty: 'easy',
      times: { prepMin: null, activeMin: null, passiveMin: null, totalMin: null },
      pan: null,
      ingredientGroups: [{ name: null, items: [line('Flour')] }],
      steps: [],
      notes: '',
    },
    tags: [],
    sourceName: null,
    categoryIds: [],
    photoIds: [],
    origin: 'user',
    source: recipes.manualSource,
  });
const items = async (device: Device) =>
  (await device.db.orm
    .select()
    .from(tables.shoppingItems)
    .where(isNull(tables.shoppingItems.deletedAt))) as ShoppingItem[];

beforeEach(async () => {
  server = await createTestServer();
  anna = await signUp(server, 'Anna');
  const rows = await anna.db.orm.select().from(tables.libraries);
  const household = rows.find((row) => row.kind === 'household')!;
  libraries = {
    personal: rows.find((row) => row.kind === 'personal')!.id,
    household: household.id,
  };
  shopper = { userId: anna.userId, householdId: household.householdId!, language: 'en' };
});

describe('wishes', () => {
  let ben: Device;
  let bens: shopping.Shopper;
  beforeEach(async () => {
    const { code } = await anna.api.call(api.createInvite, {
      body: { householdId: shopper.householdId },
    });
    ben = await signUp(server, 'Ben', { inviteCode: code });
    bens = { ...shopper, userId: ben.userId };
  });

  test('of everyone come together until the dish is planned, and come back with an undo', async () => {
    const { recipeId } = await create('Lasagne');
    await anna.settle();
    await ben.settle();
    await wishFor(ben.db, bens, { id: recipeId, title: 'Lasagne' }, true);
    await ben.settle();
    await anna.settle();
    await wishFor(anna.db, shopper, { id: recipeId, title: 'Lasagne' }, true);
    expect(await loadWishes(anna.db.orm, shopper)).toEqual([
      { recipeId, title: 'Lasagne', names: ['Ben', 'Anna'], isMine: true },
    ]);

    const entry = await plan.planDish(anna.db, shopper, {
      date: '2030-05-06',
      slot: 'dinner',
      recipeId,
      recipeTitle: 'Lasagne',
    });
    expect(await loadWishes(anna.db.orm, shopper)).toEqual([]);
    await plan.removeEntry(anna.db, shopper, entry);
    expect(await loadWishes(anna.db.orm, shopper)).toHaveLength(1);

    await wishFor(anna.db, shopper, { id: recipeId, title: 'Lasagne' }, false);
    expect(await loadWishes(anna.db.orm, shopper)).toMatchObject([
      { names: ['Ben'], isMine: false },
    ]);
    await recipes.deleteRecipes(anna.db, [recipeId]);
    expect(await loadWishes(anna.db.orm, shopper)).toEqual([]);
  });

  test('for a private recipe reach the others by its title', async () => {
    const { recipeId } = await create('Secret soup', libraries.personal);
    await wishFor(anna.db, shopper, { id: recipeId, title: 'Secret soup' }, true);
    await anna.settle();
    await ben.settle();
    expect(await loadWishes(ben.db.orm, bens)).toMatchObject([
      { title: 'Secret soup', names: ['Anna'], isMine: false },
    ]);
  });
});

describe('cook mode on two devices', () => {
  test('goes on where the other one is, and ends on both', async () => {
    const { recipeId, variantId, versionId } = await create('Bread');
    const phone = anna;
    await phone.settle();
    const tablet = await secondDevice(server, anna);
    await tablet.settle();
    const draft: CookDraft = {
      ...{ recipeId, variantId, versionId, language: 'en', servings: 4 },
      ...{ startedAt: Date.now(), activeSeconds: 60, deviations: [], checked: ['Flour'], step: 2 },
    };
    // Only looking leaves nothing behind.
    await saveDraft(phone.db, anna.userId, draft, false);
    expect(await loadDrafts(phone.db.orm, recipeId)).toEqual([]);

    await saveDraft(phone.db, anna.userId, draft, true);
    await phone.settle();
    await tablet.settle();
    const [there] = await loadDrafts(tablet.db.orm, recipeId);
    expect(progressOf(there!)).toBe(progressOf(draft));
    expect(await loadElsewhere(tablet.db.orm, tablet.db.clock.node)).toMatchObject({
      recipeId,
      title: 'Bread',
    });
    expect(await loadElsewhere(phone.db.orm, phone.db.clock.node)).toBeNull();

    await saveDraft(tablet.db, anna.userId, { ...draft, step: 3, activeSeconds: 20 }, true);
    await tablet.settle();
    await phone.settle();
    expect(await loadDrafts(phone.db.orm, recipeId)).toMatchObject([
      { step: 3, activeSeconds: 60 },
    ]);

    await clearDraft(tablet.db, recipeId);
    await tablet.settle();
    await phone.settle();
    // Time that was still counted does not bring it back.
    await saveDraft(phone.db, anna.userId, draft, false);
    expect(await loadDrafts(phone.db.orm, recipeId)).toEqual([]);
  });

  test('forgets a dish after a day', async () => {
    const { recipeId, variantId, versionId } = await create('Bread');
    const draft = { recipeId, variantId, versionId, language: 'en', servings: 4, startedAt: 1 };
    const rest = { activeSeconds: 0, deviations: [], checked: [], step: 1 };
    await saveDraft(anna.db, anna.userId, { ...draft, ...rest }, true);
    const tomorrow = Date.now() + 25 * 60 * 60 * 1000;
    expect(await loadDrafts(anna.db.orm, recipeId, tomorrow)).toEqual([]);
  });
});

test('deleted recipes wait in the trash for 30 days, also on another device', async () => {
  const { recipeId } = await create('Bread');
  await recipes.deleteRecipes(anna.db, [recipeId]);
  await anna.settle();
  const other = await secondDevice(server, anna);
  await other.settle();
  const [row] = await recipes.loadTrash(other.db.orm);
  expect(row).toMatchObject({ id: recipeId, title: 'Bread' });
  const day = 24 * 60 * 60 * 1000;
  expect(await recipes.loadTrash(other.db.orm, Date.now() + 31 * day)).toEqual([]);
  await recipes.restoreRecipes(other.db, [recipeId]);
  expect(await recipes.loadTrash(other.db.orm)).toEqual([]);
});

test('notes on the list are read from what is typed and stay when the amount grows', async () => {
  await shopping.addTyped(anna.db, shopper, null, '1 l milk, lactose-free');
  const [milk] = await items(anna);
  expect(milk).toMatchObject({ text: 'Milk', note: 'lactose-free' });
  await shopping.addTyped(anna.db, shopper, null, '1 l milk');
  expect(await items(anna)).toMatchObject([{ quantity: 2, note: 'lactose-free' }]);
  await shopping.setNote(anna.db, milk!.id, ' ');
  expect((await items(anna))[0]!.note).toBeNull();
});

test('checking off remembers the store', async () => {
  const storeId = await shopping.saveStore(anna.db, shopper.householdId, null, {
    name: 'Corner shop',
    aisleOrder: [],
  });
  await shopping.addTyped(anna.db, shopper, null, 'milk');
  const [milk] = await items(anna);
  await anna.db.write((tx) => tx.update('shoppingLists', milk!.listId, { storeId: storeId! }));
  await shopping.checkOff(anna.db, shopper, milk!.id, { quantity: null, unit: null }, false);
  const [bought] = await anna.db.orm
    .select()
    .from(tables.shoppingItems)
    .where(and(eq(tables.shoppingItems.id, milk!.id)));
  expect(bought).toMatchObject({ storeId, checkedBy: anna.userId });
});
