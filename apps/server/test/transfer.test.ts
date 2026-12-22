import { CLIENT_HEADER, exportDataSchema, type ImportResult } from '@kirja/contracts';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import { openZip } from '../src/transfer/zip';
import { createPeople, createTestServer, recipeRows, type TestDevice } from './support';

type Server = Awaited<ReturnType<typeof createTestServer>>;
let home: Server;
let away: Server;
let anna: TestDevice;
let eve: TestDevice;
let file: Uint8Array;

const headersOf = (device: TestDevice) => ({
  Authorization: `Bearer ${device.accessToken}`,
  [CLIENT_HEADER]: 'native',
});

async function download(server: Server, device: TestDevice): Promise<Uint8Array> {
  const response = await server.app.request('/api/export', { headers: headersOf(device) });
  expect(response.status).toBe(200);
  return new Uint8Array(await response.arrayBuffer());
}

const send = async (server: Server, device: TestDevice, data: Uint8Array, household?: string) =>
  server.app.request(`/api/import?household=${household ?? (await device.householdId())}`, {
    method: 'POST',
    body: new Uint8Array(data),
    headers: headersOf(device),
  });

async function upload(server: Server, device: TestDevice, data: Uint8Array) {
  const response = await send(server, device, data);
  expect(response.status).toBe(200);
  return (await response.json()) as ImportResult;
}

async function unzip(data: Uint8Array) {
  const folder = await mkdtemp(path.join(tmpdir(), 'kirja-test-'));
  const target = path.join(folder, 'export.zip');
  await writeFile(target, data);
  const zip = await openZip(target);
  const json = Buffer.from(await zip.read('data.json', 10_000_000)).toString('utf8');
  zip.close();
  return { names: zip.names, data: exportDataSchema.parse(JSON.parse(json)) };
}

beforeAll(async () => {
  [home, away] = await Promise.all([createTestServer(), createTestServer()]);
  ({ anna, eve } = await createPeople(home));
  const library = await anna.library('personal');
  const { all, recipe } = recipeRows(anna, library.id, 'Runebergintorttu');
  const photo = anna.row('media', {
    ownerUserId: anna.userId,
    recipeId: recipe.id,
    kind: 'photo',
    width: null,
    height: null,
    blurhash: null,
    takenAt: null,
    uploadedAt: null,
    copiedFromMediaId: null,
  });
  await anna.save(...all, ['media', photo]);
  const form = new FormData();
  const picture = await sharp({
    create: { width: 800, height: 600, channels: 3, background: '#b5462e' },
  })
    .jpeg()
    .toBuffer();
  form.append(photo.id, new File([new Uint8Array(picture)], 'photo.jpg'));
  await home.app.request('/api/media', { method: 'POST', body: form, headers: headersOf(anna) });
  file = await download(home, anna);
});

describe('export', () => {
  test('holds the own recipes with their photos', async () => {
    const { names, data } = await unzip(file);
    expect(data.tables.recipes!.map((row) => row.titleCache)).toEqual(['Runebergintorttu']);
    expect(names).toContain(`media/${String(data.tables.media![0]!.id)}.jpg`);
  });

  test('holds nothing of people from elsewhere', async () => {
    const { data } = await unzip(await download(home, eve));
    expect(data.tables.recipes).toEqual([]);
  });

  test('needs a session', async () => {
    expect((await home.app.request('/api/export')).status).toBe(401);
  });
});

describe('import', () => {
  test('brings everything to another server and only once', async () => {
    const carl = await away.signUp('Carl');
    const before = (await carl.rows('libraries')).length;
    const first = await upload(away, carl, file);
    expect(first).toMatchObject({ recipes: 1, photos: 1, failed: 0 });
    const [recipe] = await carl.rows('recipes');
    expect(recipe).toMatchObject({ titleCache: 'Runebergintorttu', createdByUserId: carl.userId });
    expect(await carl.rows('libraries')).toHaveLength(before);
    const versions = await carl.rows('recipeVersions');
    expect(versions.map((row) => row.recipeId)).toEqual([recipe!.id]);
    const [photo] = await carl.rows('media');
    expect(photo).toMatchObject({ recipeId: recipe!.id, ownerUserId: carl.userId, width: 800 });

    const second = await upload(away, carl, file);
    expect(second).toMatchObject({ recipes: 0, photos: 0, entries: 0, failed: 0 });
  });

  test('changes nothing where everything is still there', async () => {
    expect(await upload(home, anna, file)).toMatchObject({ entries: 0, failed: 0 });
  });

  test('gives someone else on the same server a copy of their own', async () => {
    expect(await upload(home, eve, file)).toMatchObject({ recipes: 1, photos: 1, failed: 0 });
    expect(await eve.rows('recipes')).toHaveLength(1);
    expect((await anna.rows('recipes')).map((row) => row.createdByUserId)).toEqual([anna.userId]);
  });

  test('refuses other files, other households and requests without a session', async () => {
    const dora = await away.signUp('Dora');
    const wrong = await send(away, dora, new TextEncoder().encode('not a zip'));
    expect(await wrong.json()).toMatchObject({ code: 'validation_failed' });
    const foreign = await send(away, dora, file, '019b0000-0000-7000-8000-000000000000');
    expect(foreign.status).toBe(403);
    const anonymous = await away.app.request('/api/import', { method: 'POST', body: 'x' });
    expect(anonymous.status).toBeGreaterThanOrEqual(401);
  });
});
