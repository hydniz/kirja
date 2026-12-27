import { api, type IngredientLine, type Step } from '@kirja/contracts';
import { countMissing, emptyTranslation, type RecipeContent } from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import { localMedia } from '@/data/schema';
import { tables } from '@/data/tables';
import { changesBetween } from '@/features/recipes/changes';
import { loadRecipe, loadSummaries, viewRecipe } from '@/features/recipes/queries';
import * as store from '@/features/recipes/store';
import { createTestServer, type Device, type Server, signUp } from './support';

let server: Server;
let anna: Device;
let ben: Device;
let author: store.Author;
let personal: string;
let shared: string;

const line = (id: string, displayName: string, quantity: number | null = 100): IngredientLine => ({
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
const buns: RecipeContent = {
  language: 'de',
  title: 'Zimtschnecken',
  description: '',
  servings: 12,
  yieldText: 'Stück',
  difficulty: 'medium',
  times: { prepMin: 30, activeMin: null, passiveMin: 60, totalMin: null },
  pan: null,
  ingredientGroups: [
    { name: null, items: [line('m', 'Milch'), line('f', 'Mehl', 500), line('b', 'Butter', 75)] },
  ],
  steps: [step('1', 'Teig kneten.'), step('2', 'Backen.')],
  notes: '',
};
const withButter = (content: RecipeContent, quantity: number): RecipeContent => ({
  ...content,
  ingredientGroups: content.ingredientGroups.map((group) => ({
    ...group,
    items: group.items.map((item) => (item.id === 'b' ? { ...item, quantity } : item)),
  })),
});

const create = (device: Device, by: store.Author, over: Partial<store.NewRecipe> = {}) =>
  store.createRecipe(device.db, by, {
    libraryId: personal,
    content: buns,
    tags: [],
    sourceName: null,
    categoryIds: [],
    photoIds: [],
    origin: 'user',
    source: store.manualSource,
    ...over,
  });
const load = async (device: Device, id: string) => (await loadRecipe(device.db.orm, id))!;
const summary = async (device: Device, id: string, languages = ['de']) =>
  (await loadSummaries(device.db.orm, languages)).find((row) => row.id === id);

beforeAll(async () => {
  server = await createTestServer();
  anna = await signUp(server, 'Anna');
  const libraries = await anna.db.orm.select().from(tables.libraries);
  personal = libraries.find((row) => row.kind === 'personal')!.id;
  const household = libraries.find((row) => row.kind === 'household')!;
  shared = household.id;
  author = { userId: anna.userId, householdId: household.householdId! };
  const { code } = await anna.api.call(api.createInvite, {
    body: { householdId: household.householdId! },
  });
  ben = await signUp(server, 'Ben', { inviteCode: code });
});

describe('editing in a translation', () => {
  const english = {
    ...emptyTranslation,
    title: 'Cinnamon buns',
    yieldText: 'pieces',
    ingredients: {
      m: { displayName: 'Milk', preparation: null, note: null },
      f: { displayName: 'Flour', preparation: null, note: null },
      b: { displayName: 'Butter', preparation: null, note: null },
    },
    steps: {
      '1': { text: 'Knead the dough.', timerLabels: {} },
      '2': { text: 'Bake.', timerLabels: {} },
    },
  };
  async function start() {
    const { recipeId, versionId } = await create(anna, author);
    const { versions } = await load(anna, recipeId);
    await store.saveTranslation(anna.db, author, versions[0]!, 'en', english);
    const data = await load(anna, recipeId);
    const shown = viewRecipe(data, { language: 'en' }, ['en'])!;
    const edited = store.contentOf(withButter(shown.content, 100));
    edited.title = 'Finnish buns';
    return { recipeId, versionId, base: shown.version, translation: shown.translation!, edited };
  }

  test('keeps the original and updates the translation', async () => {
    const { recipeId, base, translation, edited } = await start();
    const input = { content: edited, isMinor: false, changeNote: null };
    const id = await store.saveTranslatedEdit(anna.db, author, base, translation, input);
    const data = await load(anna, recipeId);
    const german = viewRecipe(data, {}, ['de'])!;
    expect(german.version.id).toBe(id);
    expect(german.content).toMatchObject({ title: 'Zimtschnecken', language: 'de' });
    expect(german.content.ingredientGroups[0]!.items[2]).toMatchObject({
      displayName: 'Butter',
      quantity: 100,
    });
    const shown = viewRecipe(data, { language: 'en' }, ['en'])!;
    expect(shown).toMatchObject({ missing: 0, content: { title: 'Finnish buns' } });
  });

  test('versions are compared in the language of the reader, where both have it', async () => {
    const { recipeId, versionId } = await start();
    const content = store.contentOf((await load(anna, recipeId)).versions[0]!);
    await store.saveVersion(anna.db, author, versionId, {
      content: {
        ...content,
        ingredientGroups: [
          { name: null, items: [line('f', 'Mehl', 450), line('b', 'Butter', 75)] },
        ],
      },
      isMinor: false,
      changeNote: null,
    });
    const data = await load(anna, recipeId);
    const [after, before] = data.versions;
    const read = (languages: string[]) => changesBetween(data, before!, after!, languages);
    expect(read(['en', 'de'])).toMatchObject({
      language: 'en',
      changes: expect.arrayContaining([
        expect.objectContaining({ from: expect.objectContaining({ displayName: 'Flour' }) }),
        expect.objectContaining({ from: expect.objectContaining({ displayName: 'Milk' }) }),
      ]),
    });
    expect(read(['fi'])).toMatchObject({ language: 'de' });
    expect(read(['de']).changes).toHaveLength(2);
  });

  test('can become the new original, the old one turns into a translation', async () => {
    const { recipeId, versionId, edited } = await start();
    await store.saveVersion(anna.db, author, versionId, {
      content: edited,
      isMinor: false,
      changeNote: null,
    });
    const data = await load(anna, recipeId);
    expect(data.recipe).toMatchObject({ originalLanguage: 'en', titleCache: 'Finnish buns' });
    const german = viewRecipe(data, { language: 'de' }, ['de'])!;
    expect(german.version.language).toBe('en');
    // Only the title changed, so only that has no German text.
    expect(german.missing).toBe(1);
    expect(german.content.steps[0]!.text).toBe('Teig kneten.');
  });
});

describe('versions', () => {
  test('start at 1 and count up, unchanged content adds none', async () => {
    const { recipeId, versionId } = await create(anna, author);
    const { versions } = await load(anna, recipeId);
    const first = store.contentOf(versions[0]!);
    const save = (content: RecipeContent) =>
      store.saveVersion(anna.db, author, versionId, { content, isMinor: false, changeNote: null });
    expect(await save(first)).toBeNull();
    const second = await save({ ...withButter(first, 100), title: 'Korvapuusti' });

    const data = await load(anna, recipeId);
    expect(data.versions.map((version) => version.number)).toEqual([2, 1]);
    expect(data.versions[0]!.changeSummary).toMatchObject([
      { target: 'title', from: 'Zimtschnecken', to: 'Korvapuusti' },
      { target: 'ingredient', targetId: 'b', field: 'amount' },
    ]);
    expect(data.recipe.titleCache).toBe('Korvapuusti');
    expect(viewRecipe(data, {}, ['de'])).toMatchObject({
      version: { id: second },
      isBest: true,
      languages: ['de'],
    });
  });

  test('a pinned version stays, corrections of it move the pin', async () => {
    const { recipeId, versionId } = await create(anna, author);
    const { variants } = await load(anna, recipeId);
    await store.setBestVersion(anna.db, variants[0]!, versionId);
    const save = (base: string, title: string, isMinor: boolean) =>
      store.saveVersion(anna.db, author, base, {
        content: { ...buns, title },
        isMinor,
        changeNote: null,
      });
    const bold = await save(versionId, 'Mutig', false);
    expect((await load(anna, recipeId)).recipe.titleCache).toBe('Zimtschnecken');
    const fixed = await save(versionId, 'Zimtschnecken neu', true);
    const data = await load(anna, recipeId);
    expect(data.variants[0]!.bestVersionId).toBe(fixed);
    expect(data.recipe.titleCache).toBe('Zimtschnecken neu');
    expect(viewRecipe(data, { versionId: bold! }, ['de'])).toMatchObject({
      isBest: false,
      version: { number: 2 },
    });
  });

  test('editing AI recipes keeps the label', async () => {
    const { recipeId, versionId } = await create(anna, author, { origin: 'ai' });
    const content = withButter(buns, 80);
    await store.saveVersion(anna.db, author, versionId, {
      content,
      isMinor: false,
      changeNote: null,
    });
    const { recipe, versions } = await load(anna, recipeId);
    expect([recipe.origin, versions[0]!.origin, versions[1]!.origin]).toEqual([
      'ai_edited',
      'ai_edited',
      'ai',
    ]);
  });
});

describe('ingredient catalog', () => {
  test('learns each ingredient once', async () => {
    const items = [line('x', 'Sojamilch'), line('y', 'weiche Butter'), line('z', 'Einhornstaub')];
    const content = { ...buns, ingredientGroups: [{ name: null, items }] };
    const { recipeId } = await create(anna, author, { content });
    await create(anna, author, { content });
    const catalog = await anna.db.orm.select().from(tables.ingredients);
    const linked = (await load(anna, recipeId)).versions[0]!.ingredientGroups[0]!.items;
    const entries = linked.map((item) => catalog.find((row) => row.id === item.ingredientId));
    expect(entries.map((entry) => entry?.baseKey)).toEqual(['soy_milk', 'butter', null]);
    expect(entries[2]!.names).toEqual({ de: 'Einhornstaub', en: null, aliases: [] });
    expect(catalog.filter((row) => row.names.de === 'Einhornstaub')).toHaveLength(1);
    expect(catalog.filter((row) => row.baseKey === 'butter')).toHaveLength(1);
  });
});

describe('translations', () => {
  const english = {
    ...emptyTranslation,
    title: 'Cinnamon buns',
    yieldText: 'pieces',
    ingredients: Object.fromEntries(
      [
        ['m', 'milk'],
        ['f', 'flour'],
        ['b', 'butter'],
      ].map(([id, displayName]) => [
        id,
        { displayName: displayName!, preparation: null, note: null },
      ]),
    ),
    steps: {
      '1': { text: 'Knead the dough.', timerLabels: {} },
      '2': { text: 'Bake.', timerLabels: {} },
    },
  };

  test('are found, shown and carried to the next version', async () => {
    const { recipeId, versionId } = await create(anna, author);
    const { versions } = await load(anna, recipeId);
    await store.saveTranslation(anna.db, author, versions[0]!, 'en', english);
    const found = await summary(anna, recipeId, ['en', 'de']);
    expect(found).toMatchObject({ title: 'Cinnamon buns', languages: ['de', 'en'] });
    expect(found!.searchText).toContain('flour');

    const steps = [step('1', 'Teig kneten.'), step('2', 'Bei 200 °C backen.')];
    await store.saveVersion(anna.db, author, versionId, {
      content: { ...buns, steps },
      isMinor: false,
      changeNote: null,
    });
    const data = await load(anna, recipeId);
    const own = data.translations.find((row) => row.versionId === data.versions[0]!.id)!;
    expect(countMissing(data.versions[0]!, own)).toBe(1);
    // Incomplete translations are offered, but not chosen without being asked.
    expect(viewRecipe(data, {}, ['en'])!.content.title).toBe('Zimtschnecken');
    const view = viewRecipe(data, { language: 'en' }, ['de'])!;
    expect(view.content.steps.map(({ text }) => text)).toEqual([
      'Knead the dough.',
      'Bei 200 °C backen.',
    ]);
    expect(view.missing).toBe(1);
  });
});

describe('variants and copies', () => {
  test('a private recipe reaches the household as an independent copy', async () => {
    const photo = await sharp({
      create: { width: 60, height: 40, channels: 3, background: '#b5462e' },
    })
      .jpeg()
      .toBuffer();
    anna.files.sources.set('photo', new Uint8Array(photo));
    const photoId = await anna.media.add('photo', null);
    const [category] = await anna.db.orm.select().from(tables.categories);
    const { recipeId, versionId } = await create(anna, author, {
      photoIds: [photoId],
      categoryIds: [category!.id],
      tags: ['Weihnachten'],
    });
    const vegan = await store.createVariant(anna.db, author, versionId, {
      name: 'Vegan',
      description: '',
      dietTags: ['vegan'],
      excludedIngredients: [],
    });
    await store.saveVersion(anna.db, author, vegan.versionId, {
      content: withButter(buns, 60),
      isMinor: false,
      changeNote: 'Weniger Fett',
    });
    // Copied before the photo was uploaded.
    const copyId = await store.copyRecipe(anna.db, author, recipeId, shared);
    await anna.settle();
    await ben.settle();

    expect(await loadRecipe(ben.db.orm, recipeId)).toBeNull();
    const copy = await load(ben, copyId);
    expect(copy.recipe).toMatchObject({
      libraryId: shared,
      forkedFromRecipeId: recipeId,
      tags: ['Weihnachten'],
    });
    expect(copy.variants.map(({ name }) => name)).toEqual(['Original', 'Vegan']);
    expect(copy.categories.map(({ id }) => id)).toEqual([category!.id]);
    expect(copy.photos).toHaveLength(1);
    expect(copy.recipe.coverMediaId).toBe(copy.photos[0]!.mediaId);
    const view = viewRecipe(copy, { variantId: copy.variants[1]!.id }, ['de'])!;
    expect(view.version).toMatchObject({ number: 2, changeNote: 'Weniger Fett' });
    expect(copy.versions.map(({ id }) => id)).toContain(view.version.parentVersionId);

    const image = await server.app.request(`/api/media/${copy.photos[0]!.mediaId}/320`, {
      headers: { Authorization: `Bearer ${ben.tokens!.accessToken}` },
    });
    expect(image.status).toBe(200);
    const open = await anna.db.orm.select().from(localMedia).where(eq(localMedia.state, 'pending'));
    expect(open).toEqual([]);

    // Ben may change the copy, the original stays as it was.
    const bensAuthor = { userId: ben.userId, householdId: author.householdId };
    await store.saveVersion(ben.db, bensAuthor, copy.versions.at(-1)!.id, {
      content: { ...buns, title: 'Bens Schnecken' },
      isMinor: false,
      changeNote: null,
    });
    await ben.settle();
    await anna.settle();
    expect((await load(anna, copyId)).versions[0]!.title).toBe('Bens Schnecken');
    expect((await load(anna, recipeId)).versions.map(({ title }) => title)).not.toContain(
      'Bens Schnecken',
    );
  });

  test('moving a recipe shares it and moving it back takes it away', async () => {
    const { recipeId } = await create(anna, author);
    await store.moveRecipes(anna.db, [recipeId], shared);
    await anna.settle();
    await ben.settle();
    expect(await summary(ben, recipeId)).toBeDefined();
    await store.moveRecipes(anna.db, [recipeId], personal);
    await anna.settle();
    await ben.settle();
    expect(await loadRecipe(ben.db.orm, recipeId)).toBeNull();
    const left = await ben.db.orm
      .select()
      .from(tables.recipeVersions)
      .where(eq(tables.recipeVersions.recipeId, recipeId));
    expect(left).toEqual([]);
  });

  test('the first variant cannot be deleted, another one can become the first', async () => {
    const { recipeId, versionId } = await create(anna, author);
    const { variantId } = await store.createVariant(anna.db, author, versionId, {
      name: 'Ohne Kardamom',
      description: '',
      dietTags: [],
      excludedIngredients: ['Kardamom'],
    });
    const [first, second] = (await load(anna, recipeId)).variants;
    await store.deleteVariant(anna.db, first!);
    expect((await load(anna, recipeId)).variants).toHaveLength(2);
    await store.setDefaultVariant(anna.db, second!);
    await store.deleteVariant(anna.db, first!);
    expect((await load(anna, recipeId)).variants.map(({ id }) => id)).toEqual([variantId]);
  });
});

test('photos keep a cover', async () => {
  anna.files.sources.set('p', new Uint8Array([1]));
  const ids = [await anna.media.add('p', null), await anna.media.add('p', null)];
  const { recipeId } = await create(anna, author, { photoIds: ids });
  const before = await load(anna, recipeId);
  await store.orderPhotos(anna.db, before.photos.map(({ id }) => id).reverse());
  await store.removePhoto(anna.db, before.photos[0]!, before.recipe);
  const after = await load(anna, recipeId);
  expect(after.photos.map(({ mediaId }) => mediaId)).toEqual([ids[1]]);
  expect(after.recipe.coverMediaId).toBe(ids[1]);
  await store.removePhoto(anna.db, after.photos[0]!, after.recipe);
  expect((await load(anna, recipeId)).recipe.coverMediaId).toBeNull();
});

test('categories are added and removed without duplicates', async () => {
  const [a, b, c] = (await anna.db.orm.select().from(tables.categories)).map(({ id }) => id);
  const { recipeId } = await create(anna, author, { categoryIds: [a!, b!, b!] });
  const { recipe } = await load(anna, recipeId);
  const place = {
    libraryId: personal,
    tags: ['schnell'],
    sourceName: 'Oma',
    categoryIds: [b!, c!],
  };
  await store.setRecipePlace(anna.db, recipe, place);
  const rows = await anna.db.orm
    .select()
    .from(tables.recipeCategories)
    .where(
      and(
        eq(tables.recipeCategories.recipeId, recipeId),
        isNull(tables.recipeCategories.deletedAt),
      ),
    );
  expect(rows.map(({ categoryId }) => categoryId).sort()).toEqual([b, c].sort());
  expect(await summary(anna, recipeId)).toMatchObject({ tags: ['schnell'], sourceName: 'Oma' });
});

test('a recipe nobody marked is found as vegetarian by its ingredients', async () => {
  const { recipeId } = await create(anna, author);
  expect((await summary(anna, recipeId))!.dietTags).toEqual(['vegetarian']);
});

test('several recipes are organized together and set back', async () => {
  const { recipeId: first } = await create(anna, author, { tags: ['schnell'] });
  const { recipeId: second } = await create(anna, author, { tags: ['Oma'] });
  const [main, dessert] = (
    await anna.db.orm.select().from(tables.categories).where(isNull(tables.categories.deletedAt))
  ).map((category) => category.id);
  await store.addCategories(anna.db, first, [main!]);
  const state = async () =>
    Promise.all(
      [first, second].map(async (id) => {
        const { tags, categoryIds } = (await summary(anna, id))!;
        return { tags, categoryIds };
      }),
    );
  const before = await state();
  const takeBack = await store.sortRecipes(
    anna.db,
    [first, second],
    { categoryIds: [dessert!], tags: ['Fest'] },
    { categoryIds: [main!], tags: ['schnell'] },
  );
  expect(await state()).toEqual([
    { tags: ['Fest'], categoryIds: [dessert] },
    { tags: ['Oma', 'Fest'], categoryIds: [dessert] },
  ]);
  await takeBack();
  expect(await state()).toEqual(before);
});

test('saving a recipe is private and reaches the other devices', async () => {
  const { recipeId: id } = await create(anna, author, { libraryId: shared });
  await store.saveForLater(anna.db, author.userId, id, true);
  await store.saveForLater(anna.db, author.userId, id, true);
  expect((await summary(anna, id))?.isSaved).toBe(true);
  await anna.settle();
  await ben.settle();
  expect((await summary(ben, id))?.isSaved).toBe(false);
  await store.saveForLater(anna.db, author.userId, id, false);
  expect((await summary(anna, id))?.isSaved).toBe(false);
});
