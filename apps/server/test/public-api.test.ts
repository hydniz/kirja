import { API_KEY_PREFIX, api, type ApiPermission } from '@kirja/contracts';
import { publicApi, REQUESTS_PER_MINUTE, type PublicEndpoint } from '@kirja/contracts/public-api';
import { addDays, dayOf } from '@kirja/core';
import { beforeEach, describe, expect, test } from 'vitest';
import type { z } from 'zod';
import { isAddressAllowed } from '../src/public-api/keys';
import { createPeople, createTestServer, id, recipeRows, type TestDevice } from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let eve: TestDevice;
let householdId: string;

beforeEach(async () => {
  server = await createTestServer({ TRUST_PROXY: 'true' });
  ({ anna, ben, eve, householdId } = await createPeople(server));
});

type KeyOptions = Partial<z.input<typeof api.createApiKey.body>>;
const everything = [
  ...new Set(Object.values(publicApi as Record<string, PublicEndpoint>).map((e) => e.permission)),
].filter((permission): permission is ApiPermission => permission !== null);

const create = (device: TestDevice, options: KeyOptions = {}) =>
  device.call(api.createApiKey, { body: { name: 'Test', permissions: everything, ...options } });

const ask = (secret: string, path: string, headers: Record<string, string> = {}) =>
  server.app.request(`/api/v1/${path}`, {
    headers: { Authorization: `Bearer ${secret}`, ...headers },
  });

/** Reads and holds the answer against its description, unknown fields included. */
async function read<E extends PublicEndpoint>(
  secret: string,
  endpoint: E,
  query = '',
  entry = '',
): Promise<
  E['response'] extends z.ZodType
    ? z.output<E['response']>['data' & keyof z.output<E['response']>]
    : never
> {
  const path = endpoint.path.replace('/api/v1/', '').replace(':id', entry);
  const response = await ask(secret, query ? `${path}?${query}` : path);
  const body = (await response.json()) as { data: never };
  if (!response.ok) throw new Error(JSON.stringify(body));
  expect(endpoint.response!.parse(body)).toEqual(body);
  return body.data;
}
const codeOf = async (response: Response | Promise<Response>) => {
  const answer = await response;
  return [answer.status, ((await answer.json()) as { code: string }).code];
};

async function addRecipe(device: TestDevice, kind: 'personal' | 'household', title: string) {
  const library = await device.library(kind);
  const rows = recipeRows(device, library.id, title);
  await device.save(...rows.all);
  return { ...rows, libraryId: library.id, id: rows.recipe.id };
}

describe('managing keys', () => {
  test('shows a key once, lists, changes, replaces and deletes it', async () => {
    const { key, secret } = await create(anna, { name: ' Display ', permissions: ['plan:read'] });
    expect(secret).toMatch(new RegExp(`^${API_KEY_PREFIX}[\\w-]{43}$`));
    expect(key).toMatchObject({ name: 'Display', hint: secret.slice(-4), lastUsedAt: null });
    const listed = await (await anna.request(api.apiKeys)).text();
    expect(listed).toContain(key.id);
    expect(listed).not.toContain(secret);
    expect(listed).not.toContain('keyHash');

    expect(await codeOf(ask(secret, 'pantry'))).toEqual([403, 'forbidden']);
    const params = { id: key.id };
    await anna.call(api.updateApiKey, { params, body: { permissions: ['pantry:read'] } });
    expect((await ask(secret, 'pantry')).status).toBe(200);
    expect(await codeOf(ask(secret, 'meal-plan'))).toEqual([403, 'forbidden']);

    const replaced = await anna.call(api.replaceApiKey, { params });
    expect(replaced.key).toMatchObject({ id: key.id, permissions: ['pantry:read'] });
    expect(await codeOf(ask(secret, 'pantry'))).toEqual([401, 'unauthorized']);
    expect((await ask(replaced.secret, 'pantry')).status).toBe(200);
    expect((await anna.call(api.apiKeys)).keys[0]!.lastUsedAt).not.toBeNull();

    await anna.call(api.removeApiKey, { params });
    expect(await codeOf(ask(replaced.secret, 'pantry'))).toEqual([401, 'unauthorized']);
    expect((await anna.call(api.apiKeys)).keys).toEqual([]);
  });

  test('is only for the person who made the key', async () => {
    const { key } = await create(anna);
    const params = { id: key.id };
    expect((await ben.call(api.apiKeys)).keys).toEqual([]);
    expect(await ben.fails(api.updateApiKey, { params, body: { name: 'Mine' } })).toBe('not_found');
    expect(await ben.fails(api.replaceApiKey, { params })).toBe('not_found');
    expect(await ben.fails(api.removeApiKey, { params })).toBe('not_found');
  });

  test('offers only what the person sees', async () => {
    const body = { name: 'Test', permissions: everything };
    const foreign = await anna.library('personal');
    expect(
      await eve.fails(api.createApiKey, { body: { ...body, householdIds: [householdId] } }),
    ).toBe('not_found');
    expect(await ben.fails(api.createApiKey, { body: { ...body, libraryIds: [foreign.id] } })).toBe(
      'not_found',
    );
    for (const wrong of [
      { permissions: [] },
      { householdIds: [] },
      { allowedAddresses: ['somewhere'] },
      { permissions: ['recipes:write' as never] },
    ]) {
      expect(await anna.fails(api.createApiKey, { body: { ...body, ...wrong } })).toBe(
        'validation_failed',
      );
    }
  });
});

describe('what a key opens', () => {
  test('only the public API, and sessions do not open that', async () => {
    const { secret } = await create(anna);
    for (const path of ['/api/keys', '/api/me', '/api/sync/pull?cursor=0&epoch=0', '/api/export']) {
      const response = await server.app.request(path, {
        headers: { Authorization: `Bearer ${secret}` },
      });
      expect([401, 404]).toContain(response.status);
    }
    expect(await codeOf(ask(anna.accessToken, 'key'))).toEqual([401, 'unauthorized']);
    const cookie = { Cookie: `kirja_access=${anna.accessToken}` };
    const bare = await server.app.request('/api/v1/key', { headers: cookie });
    expect(await codeOf(bare)).toEqual([401, 'unauthorized']);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await server.app.request('/api/v1/recipes', {
        method,
        headers: { Authorization: `Bearer ${secret}` },
      });
      expect(response.status).toBe(404);
    }
  });

  test('every address needs its permission', async () => {
    const { secret } = await create(anna, { permissions: ['profile:read'] });
    for (const { path, permission } of Object.values(publicApi) as PublicEndpoint[]) {
      const response = await ask(secret, path.replace('/api/v1/', '').replace(':id', id()));
      const isOpen = permission === null || permission === 'profile:read';
      expect([path, response.status]).toEqual([path, isOpen ? 200 : 403]);
      if (!isOpen) {
        expect(((await response.json()) as { details: unknown }).details).toEqual({ permission });
      }
    }
    expect((await read(secret, publicApi.profile)).email).toBe(anna.email);
  });

  test('ends with its date, while paused and with the access of the person', async () => {
    const past = await create(ben, { expiresAt: Date.now() - 1 });
    expect(await codeOf(ask(past.secret, 'key'))).toEqual([401, 'unauthorized']);

    const { key, secret } = await create(ben);
    const params = { id: key.id };
    await ben.call(api.updateApiKey, { params, body: { isPaused: true } });
    expect(await codeOf(ask(secret, 'key'))).toEqual([401, 'unauthorized']);
    await ben.call(api.updateApiKey, { params, body: { isPaused: false } });
    expect(await read(secret, publicApi.households)).toHaveLength(1);

    await anna.call(api.removeMember, { params: { id: householdId, userId: ben.userId } });
    expect(await read(secret, publicApi.households)).toEqual([]);
    await anna.call(api.adminUpdateUser, { params: { id: ben.userId }, body: { disabled: true } });
    expect(await codeOf(ask(secret, 'key'))).toEqual([401, 'unauthorized']);
  });

  test('can be limited to addresses', async () => {
    const { secret } = await create(anna, { allowedAddresses: ['192.168.1.0/24', '2001:db8::7'] });
    const from = (address: string) => ask(secret, 'key', { 'X-Forwarded-For': address });
    expect((await from('192.168.1.20')).status).toBe(200);
    expect((await from('::ffff:192.168.1.20')).status).toBe(200);
    expect((await from('2001:DB8::7')).status).toBe(200);
    expect(await codeOf(from('192.168.2.20'))).toEqual([403, 'forbidden']);
    expect(isAddressAllowed(['10.0.0.1'], 'unknown')).toBe(false);
    expect(isAddressAllowed(null, 'unknown')).toBe(true);
  });

  test('has a limit of its own, and wrong keys do not lock out right ones', async () => {
    const { secret } = await create(anna);
    const other = await create(anna);
    for (let i = 0; i < REQUESTS_PER_MINUTE; i += 1) await ask(secret, 'key');
    const limited = await ask(secret, 'key');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
    const wrong = await Promise.all(
      Array.from({ length: 30 }, async () => (await ask('kirja_wrong', 'key')).status),
    );
    expect(wrong).toContain(429);
    expect((await ask(other.secret, 'key')).status).toBe(200);
  });
});

describe('recipes', () => {
  test('come with everything, scaled and only from libraries of the key', async () => {
    const shared = await addRecipe(anna, 'household', 'Korvapuusti');
    const secretRecipe = await addRecipe(anna, 'personal', 'Secret soup');
    const all = await create(anna);
    expect((await read(all.secret, publicApi.recipes)).map(({ title }) => title)).toEqual([
      'Korvapuusti',
      'Secret soup',
    ]);

    const recipe = await read(all.secret, publicApi.recipe, 'servings=6', shared.id);
    expect(recipe).toMatchObject({ title: 'Korvapuusti', servings: 6, totalMinutes: 90 });
    expect(recipe.ingredientGroups[0]!.ingredients[0]).toMatchObject({ quantity: 125, unit: 'ml' });
    expect(recipe.variants).toMatchObject([{ id: shared.variant.id, isDefault: true }]);

    const limited = await create(anna, { libraryIds: [shared.libraryId] });
    expect(await read(limited.secret, publicApi.recipes)).toHaveLength(1);
    expect(await read(limited.secret, publicApi.libraries)).toHaveLength(1);
    for (const path of ['', '/versions', '/photos']) {
      const response = ask(limited.secret, `recipes/${secretRecipe.id}${path}`);
      expect(await codeOf(response)).toEqual([404, 'not_found']);
    }
    const bens = await create(ben);
    expect(await codeOf(ask(bens.secret, `recipes/${secretRecipe.id}`))).toEqual([
      404,
      'not_found',
    ]);
  });

  test('can be searched, filtered and read page by page', async () => {
    const { secret } = await create(anna);
    const names = ['Crème brûlée', 'Dal', 'Dal with spinach'];
    const added = [];
    for (const name of names) added.push(await addRecipe(anna, 'personal', name));
    const titles = async (query: string) =>
      (await read(secret, publicApi.recipes, query)).map(({ title }) => title);
    expect(await titles('search=creme')).toEqual(['Crème brûlée']);
    expect(await titles('search=dal')).toEqual(['Dal', 'Dal with spinach']);

    await anna.save([
      'recipes',
      anna.edit(added[0]!.recipe, { tags: ['sweet'], archivedAt: Date.now() }),
    ]);
    expect(await titles('')).toEqual(['Dal', 'Dal with spinach']);
    expect(await titles('archived=all&tag=sweet')).toEqual(['Crème brûlée']);
    expect(await titles(`updatedSince=${new Date(Date.now() + 60_000).toISOString()}`)).toEqual([]);

    const pages = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const response = await ask(secret, `recipes?limit=1${cursor && `&cursor=${cursor}`}`);
      const page = (await response.json()) as {
        data: { title: string }[];
        nextCursor: string | null;
      };
      pages.push(page.data.map(({ title }) => title));
      cursor = page.nextCursor;
    }
    expect(pages).toEqual([['Dal'], ['Dal with spinach']]);

    await anna.save(['recipes', anna.edit(added[1]!.recipe, { deletedAt: Date.now() })]);
    expect(await titles('search=dal')).toEqual(['Dal with spinach']);
    expect(await codeOf(ask(secret, `recipes/${added[1]!.id}`))).toEqual([404, 'not_found']);
    for (const query of ['serach=dal', 'limit=0', 'limit=500', 'archived=maybe']) {
      expect(await codeOf(ask(secret, `recipes?${query}`))).toEqual([422, 'validation_failed']);
    }
  });

  test('change their date with a new version and can show the old one', async () => {
    const { secret } = await create(anna);
    const { id: recipeId, version, variant } = await addRecipe(anna, 'personal', 'Bread');
    const before = await read(secret, publicApi.recipe, '', recipeId);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const next = anna.row('recipeVersions', {
      ...version,
      id: id(),
      number: 2,
      title: 'Rye bread',
    });
    await anna.save(['recipeVersions', next]);
    const after = await read(secret, publicApi.recipe, '', recipeId);
    expect(after.title).toBe('Rye bread');
    expect(after.updatedAt > before.updatedAt).toBe(true);
    const old = await read(secret, publicApi.recipe, `versionId=${version.id}`, recipeId);
    expect(old).toMatchObject({ title: 'Bread', variantId: variant.id });
    const versions = await read(secret, publicApi.recipeVersions, '', recipeId);
    expect(versions.map(({ number, isShown }) => [number, isShown])).toEqual([
      [2, true],
      [1, false],
    ]);
    expect(await codeOf(ask(secret, `recipes/${recipeId}?versionId=${id()}`))).toEqual([
      404,
      'not_found',
    ]);
  });

  test('are translated into the language that was asked for', async () => {
    const { secret } = await create(anna);
    const { id: recipeId, version } = await addRecipe(anna, 'personal', 'Cinnamon rolls');
    const translation = anna.row('recipeTranslations', {
      recipeId,
      versionId: version.id,
      language: 'de',
      title: 'Zimtschnecken',
      description: '',
      notes: '',
      yieldText: 'Stück',
      groups: {},
      ingredients: { milk: { displayName: 'Milch', preparation: null, note: null } },
      steps: {},
      origin: 'user',
      aiModel: null,
      translatedFromLanguage: 'en',
      createdByUserId: anna.userId,
    });
    await anna.save(['recipeTranslations', translation]);
    const german = await read(secret, publicApi.recipe, 'language=de', recipeId);
    expect(german).toMatchObject({ title: 'Zimtschnecken', language: 'de', yield: 'Stück' });
    expect(german.ingredientGroups[0]!.ingredients[0]!.name).toBe('Milch');
    expect(german.languages).toEqual(['en', 'de']);
    expect(await read(secret, publicApi.recipes, 'search=zimt&language=fr')).toMatchObject([
      { title: 'Cinnamon rolls', language: 'en' },
    ]);
  });
});

describe('what belongs to a household', () => {
  const plan = (device: TestDevice, household: string, date: string, title: string) =>
    device.save([
      'mealPlanEntries',
      device.row('mealPlanEntries', {
        householdId: household,
        date,
        slot: 'dinner',
        recipeId: id(),
        variantId: null,
        versionId: null,
        recipeTitle: title,
        servings: 2,
        tasterIds: [],
        note: '',
        isLeftoverMeal: false,
      }),
    ]);

  test('follows the households of the key', async () => {
    const today = dayOf(Date.now());
    const { householdId: second } = await anna.call(api.createHousehold, {
      body: { name: 'Cabin', locale: 'en' },
    });
    await plan(anna, householdId, addDays(today, 1), 'Dal');
    await plan(anna, second, today, 'Pizza');
    await plan(anna, householdId, addDays(today, 30), 'Later');

    const all = await create(anna);
    const titles = async (secret: string, query = '') =>
      (await read(secret, publicApi.mealPlan, query)).map(({ recipeTitle }) => recipeTitle);
    expect(await titles(all.secret)).toEqual(['Pizza', 'Dal']);
    expect(await titles(all.secret, `householdId=${householdId}&to=${addDays(today, 30)}`)).toEqual(
      ['Later'],
    );

    const limited = await create(anna, { householdIds: [second] });
    expect(await titles(limited.secret)).toEqual(['Pizza']);
    expect(await codeOf(ask(limited.secret, `meal-plan?householdId=${householdId}`))).toEqual([
      404,
      'not_found',
    ]);
    const libraries = await read(limited.secret, publicApi.libraries);
    expect(libraries.some((library) => library.householdId === householdId)).toBe(false);
    expect(libraries.some((library) => library.kind === 'personal')).toBe(true);
    expect(
      await codeOf(ask(all.secret, `meal-plan?from=${today}&to=${addDays(today, 400)}`)),
    ).toEqual([422, 'validation_failed']);
  });

  test('shopping, pantry and ingredients', async () => {
    const list = anna.row('shoppingLists', {
      householdId,
      name: '',
      isMain: true,
      storeId: null,
      archivedAt: null,
    });
    const item = (text: string, checkedAt: number | null) =>
      anna.row('shoppingItems', {
        householdId,
        listId: list.id,
        ingredientId: null,
        text,
        quantity: 2,
        unit: null,
        boughtQuantity: null,
        boughtUnit: null,
        sources: [],
        aisle: 'produce',
        manual: true,
        ignorePantry: false,
        checkedAt,
        checkedBy: null,
        pantryItemId: null,
        note: null,
        storeId: null,
      });
    const stock = (text: string, expiresOn: string | null) =>
      anna.row('pantryItems', {
        householdId,
        ingredientId: null,
        text,
        quantity: null,
        unit: null,
        location: 'fridge',
        expiresOn,
        expiresIsGuess: null,
        openedOn: null,
        checkedOn: null,
      });
    await anna.save(['shoppingLists', list]);
    await anna.save(
      ['shoppingItems', item('Leek', Date.now())],
      ['shoppingItems', item('Apples', null)],
      ['pantryItems', stock('Rice', null)],
      ['pantryItems', stock('Milk', '2027-02-01')],
      ['pantryItems', stock('Cream', '2027-01-05')],
    );
    const { secret } = await create(ben);
    expect(await read(secret, publicApi.shoppingLists)).toMatchObject([
      { id: list.id, openItems: 1, checkedItems: 1 },
    ]);
    const main = await read(secret, publicApi.shoppingList, '', 'main');
    expect(main.items.map(({ name }) => name)).toEqual(['Apples', 'Leek']);
    const open = await read(secret, publicApi.shoppingList, 'items=open', list.id);
    expect(open.items.map(({ name }) => name)).toEqual(['Apples']);
    const names = async (query = '') =>
      (await read(secret, publicApi.pantry, query)).map(({ name }) => name);
    expect(await names()).toEqual(['Cream', 'Milk', 'Rice']);
    expect(await names('bestBeforeUntil=2027-01-31')).toEqual(['Cream']);
    expect(await names('place=freezer')).toEqual([]);
    expect(await read(secret, publicApi.ingredients)).toEqual([]);

    const outside = await create(eve);
    expect(await read(outside.secret, publicApi.pantry)).toEqual([]);
    expect(await codeOf(ask(outside.secret, `shopping-lists/${list.id}`))).toEqual([
      404,
      'not_found',
    ]);
  });
});

describe('cook log', () => {
  test('hides what others said without the permission', async () => {
    const { id: recipeId, variant, version } = await addRecipe(anna, 'household', 'Dal');
    const [taster] = await anna.rows('tasters');
    const entry = (finishedAt: number, household: string | null) =>
      anna.row('cookSessions', {
        recipeId,
        variantId: variant.id,
        versionId: version.id,
        userId: anna.userId,
        householdId: household,
        startedAt: null,
        finishedAt,
        activeSeconds: 840,
        servings: 2,
        deviations: [],
        ratingOverall: 5,
        ratingTaste: null,
        effort: null,
        result: 'great',
        cookAgain: 'yes',
        notes: '',
        resultingVersionId: null,
      });
    const first = entry(Date.parse('2026-12-01T18:00:00Z'), householdId);
    const second = entry(Date.parse('2026-12-01T18:00:00Z'), null);
    const third = entry(Date.parse('2026-12-03T18:00:00Z'), householdId);
    await anna.save(['cookSessions', first], ['cookSessions', second], ['cookSessions', third]);
    const person =
      taster ??
      anna.row('tasters', {
        householdId,
        name: 'Jona',
        linkedUserId: null,
        preferencesText: '',
        dietTags: [],
        avoidIngredients: [],
      });
    if (!taster) await anna.save(['tasters', person]);
    await anna.save([
      'tasterFeedback',
      anna.row('tasterFeedback', {
        recipeId,
        sessionId: third.id,
        tasterId: person.id,
        verdict: 'loved',
        note: null,
      }),
    ]);

    const full = await create(anna);
    const log = await read(full.secret, publicApi.cookLog, 'limit=1');
    expect(log).toMatchObject([
      { recipeTitle: 'Dal', activeMinutes: 14, feedback: [{ verdict: 'loved' }] },
    ]);
    const seen = new Set<string>();
    let cursor = '';
    for (let page = 0; page < 3; page += 1) {
      const response = await ask(full.secret, `cook-log?limit=1${cursor && `&cursor=${cursor}`}`);
      const body = (await response.json()) as { data: { id: string }[]; nextCursor: string };
      seen.add(body.data[0]!.id);
      cursor = body.nextCursor;
    }
    expect(seen.size).toBe(3);
    expect(cursor).toBeNull();
    expect(await read(full.secret, publicApi.cookLog, 'to=2026-12-01')).toHaveLength(2);
    expect(await codeOf(ask(full.secret, 'cook-log?cursor=wrong'))).toEqual([
      422,
      'validation_failed',
    ]);

    const quiet = await create(anna, { permissions: ['cookLog:read'] });
    expect((await read(quiet.secret, publicApi.cookLog))[0]!.feedback).toBeNull();
  });
});

describe('documentation', () => {
  test('the page needs no key and exists in both languages', async () => {
    const german = await server.app.request('/api/docs', { headers: { 'Accept-Language': 'de' } });
    expect(german.status).toBe(200);
    const text = await german.text();
    expect(text).toContain('<html lang="de">');
    for (const { path } of Object.values(publicApi)) expect(text).toContain(`GET ${path}`);
    expect(text).not.toContain('{base}');
    expect(text).not.toMatch(/undefined|\[object/);
    const english = await server.app.request('/api/docs?lang=en');
    expect(await english.text()).toContain('<html lang="en">');
  });

  test('OpenAPI describes every address in English', async () => {
    const response = await server.app.request('/api/v1/openapi.json');
    const document = (await response.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(document.paths)).toHaveLength(Object.keys(publicApi).length);
    expect(JSON.stringify(document)).not.toContain('Kennung');
    expect(JSON.stringify(document)).toContain('"names":{"type":"object","properties":{"de"');
  });
});
