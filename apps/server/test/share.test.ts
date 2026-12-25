import { api, CLIENT_HEADER } from '@kirja/contracts';
import sharp from 'sharp';
import { beforeEach, describe, expect, test } from 'vitest';
import { recipeFromJsonLd } from '../src/ai/json-ld';
import { languagesOf } from '../src/routes/share';
import { createPeople, createTestServer, id, recipeRows, type TestDevice } from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let people: Awaited<ReturnType<typeof createPeople>>;
let anna: TestDevice;
let rows: ReturnType<typeof recipeRows>;

beforeEach(async () => {
  server = await createTestServer();
  people = await createPeople(server);
  anna = people.anna;
  rows = recipeRows(anna, (await anna.library('household')).id);
  await anna.save(...rows.all);
});

const share = (device = anna) =>
  device.call(api.createShareLink, {
    params: { id: rows.recipe.id },
    body: { variantId: rows.variant.id },
  });
const open = (path: string, headers: Record<string, string> = {}) =>
  server.app.request(`/share/${path}`, { headers });

const step = (text: string) => ({
  id: 'one',
  text,
  ingredientLineIds: [],
  mediaIds: [],
  timers: [],
  temperature: null,
  dependsOnStepIds: null,
  canHoldMin: null,
  equipment: [],
});

async function addPhoto(role: 'gallery' | 'source_scan', recipeId = rows.recipe.id) {
  const media = anna.row('media', {
    ownerUserId: anna.userId,
    recipeId,
    kind: 'photo',
    width: null,
    height: null,
    blurhash: null,
    takenAt: null,
    uploadedAt: null,
    copiedFromMediaId: null,
  });
  const link = anna.row('recipeMedia', {
    recipeId: rows.recipe.id,
    mediaId: media.id,
    sortOrder: 0,
    role,
    caption: null,
    variantId: null,
    versionId: null,
  });
  await anna.save(['media', media], ['recipeMedia', link]);
  const jpeg = await sharp({
    create: { width: 60, height: 40, channels: 3, background: '#b5462e' },
  })
    .jpeg()
    .toBuffer();
  const form = new FormData();
  form.append(media.id, new File([new Uint8Array(jpeg)], 'photo.jpg'));
  await server.app.request('/api/media', {
    method: 'POST',
    body: form,
    headers: { Authorization: `Bearer ${anna.accessToken}`, [CLIENT_HEADER]: 'native' },
  });
  return media.id;
}

describe('public links', () => {
  test('show the best version without an account', async () => {
    const { token } = await share();
    const response = await open(token);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    const page = await response.text();
    expect(page).toContain('<h1>Korvapuusti</h1>');
    expect(page).toContain('250 ml');
    for (const secret of ['Anna', anna.userId, people.householdId, rows.recipe.id]) {
      expect(page).not.toContain(secret);
    }

    const next = anna.row('recipeVersions', {
      ...rows.version,
      id: id(),
      number: 2,
      parentVersionId: rows.version.id,
      title: 'Better buns',
    });
    await anna.save(['recipeVersions', next]);
    expect(await (await open(token)).text()).toContain('<h1>Better buns</h1>');
  });

  test('write texts of people as text', async () => {
    const evil = '</script><script>alert(1)</script><img src=x onerror=alert(1)>"';
    const version = anna.row('recipeVersions', {
      ...rows.version,
      id: id(),
      number: 2,
      title: evil,
      description: evil,
      notes: evil,
      steps: [step(evil)],
    });
    await anna.save(['recipeVersions', version]);
    const page = await (await open((await share()).token)).text();
    expect(page).not.toContain('<script>');
    expect(page).not.toContain('<img src=x');
    expect(page.match(/<\/script>/g)).toHaveLength(1);
  });

  test('can be imported by another server', async () => {
    const version = anna.row('recipeVersions', {
      ...rows.version,
      id: id(),
      number: 2,
      steps: [step('Heat the milk <gently>.')],
    });
    await anna.save(['recipeVersions', version]);
    const page = await (await open((await share()).token)).text();
    const draft = recipeFromJsonLd(page, 'de');
    expect(draft).toMatchObject({ title: 'Korvapuusti', language: 'en' });
    expect(JSON.stringify(draft)).toContain('250 ml milk');
    expect(JSON.stringify(draft)).toContain('Heat the milk');
  });

  test('speak the language of the reader once everything is translated', async () => {
    const translation = anna.row('recipeTranslations', {
      recipeId: rows.recipe.id,
      versionId: rows.version.id,
      language: 'de',
      title: 'Zimtschnecken',
      description: '',
      notes: '',
      yieldText: null,
      groups: {},
      ingredients: { milk: { displayName: 'Milch', preparation: null, note: null } },
      steps: {},
      origin: 'user',
      aiModel: null,
      translatedFromLanguage: 'en',
      createdByUserId: anna.userId,
    });
    await anna.save(['recipeTranslations', translation]);
    const { token } = await share();
    const german = { 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.5' };
    expect(await (await open(token, german)).text()).toContain('<h1>Korvapuusti</h1>');
    await anna.save(['recipeTranslations', anna.edit(translation, { yieldText: 'Stück' })]);
    const page = await (await open(token, german)).text();
    expect(page).toContain('<h1>Zimtschnecken</h1>');
    expect(page).toContain('Zutaten');
    expect(await (await open(`${token}?lang=en`, german)).text()).toContain('Korvapuusti</h1>');
  });

  test('show photos of the dish, not photographed pages or photos of other recipes', async () => {
    const dish = await addPhoto('gallery');
    const scan = await addPhoto('source_scan');
    const other = recipeRows(anna, rows.recipe.libraryId);
    await anna.save(...other.all);
    const foreign = await addPhoto('gallery', other.recipe.id);
    const { token } = await share();
    const page = await (await open(token)).text();
    expect(page).toContain(dish);
    expect(page).not.toContain(scan);
    expect(page).not.toContain(foreign);
    const status = async (path: string) => (await open(path)).status;
    expect(await status(`${token}/photo/${dish}/960`)).toBe(200);
    expect(await status(`${token}/photo/${scan}/960`)).toBe(404);
    expect(await status(`${token}/photo/${foreign}/960`)).toBe(404);
    expect(await status(`wrong/photo/${dish}/960`)).toBe(404);
  });

  test('belong to the recipe: one per variant, managed by all who may edit it', async () => {
    const link = await share();
    expect(link.token).toMatch(/^[\w-]{43}$/);
    expect(await share(people.ben)).toEqual(link);
    const params = { id: rows.recipe.id };
    expect((await people.ben.call(api.shareLinks, { params })).links).toEqual([link]);
    const { eve } = people;
    expect(await eve.fails(api.shareLinks, { params })).toBe('not_found');
    const body = { variantId: rows.variant.id };
    expect(await eve.fails(api.createShareLink, { params, body })).toBe('not_found');
    expect(await eve.fails(api.removeShareLink, { params: { id: link.id } })).toBe('not_found');

    await people.ben.call(api.removeShareLink, { params: { id: link.id } });
    expect((await open(link.token)).status).toBe(404);
    expect((await share()).token).not.toBe(link.token);
  });

  test('end with the recipe and with the access of the person who made them', async () => {
    const { token } = await share(people.ben);
    expect((await open(token)).status).toBe(200);
    await anna.call(api.removeMember, {
      params: { id: people.householdId, userId: people.ben.userId },
    });
    expect((await open(token)).status).toBe(404);

    const again = await share();
    expect(again.token).not.toBe(token);
    expect((await open(again.token)).status).toBe(200);
    await anna.save(['recipes', anna.edit(rows.recipe, { deletedAt: Date.now() })]);
    expect((await open(again.token)).status).toBe(404);
    expect((await open('nothing')).status).toBe(404);
  });
});

test('reads the languages a browser asks for', () => {
  expect(languagesOf('en;q=0.5, de-DE, *;q=0.1, fr;q=0')).toEqual(['de-DE', 'en']);
  expect(languagesOf(undefined)).toEqual([]);
});
