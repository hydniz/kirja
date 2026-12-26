import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { CLIENT_HEADER } from '@kirja/contracts';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import { createPeople, createTestServer, id, recipeRows, type TestDevice } from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let eve: TestDevice;
beforeAll(async () => {
  server = await createTestServer({ MAX_UPLOAD_MB: '1' });
  ({ anna, ben, eve } = await createPeople(server));
});

const photo = (width = 2400, height = 1600) =>
  sharp({ create: { width, height, channels: 3, background: '#b5462e' } })
    .withExif({
      IFD0: { Model: 'SecretCamera' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '60/1 10/1 0/1' },
    })
    .jpeg()
    .toBuffer();

const mediaRow = (device: TestDevice, recipeId: string | null, copiedFrom: string | null = null) =>
  device.row('media', {
    ownerUserId: device.userId,
    recipeId,
    kind: 'photo',
    width: null,
    height: null,
    blurhash: null,
    takenAt: null,
    uploadedAt: null,
    copiedFromMediaId: copiedFrom,
  });

async function upload(device: TestDevice, files: Record<string, Uint8Array>) {
  const form = new FormData();
  for (const [name, data] of Object.entries(files)) {
    form.append(name, new File([new Uint8Array(data)], '../../etc/passwd.html'));
  }
  const response = await server.app.request('/api/media', {
    method: 'POST',
    body: form,
    headers: { Authorization: `Bearer ${device.accessToken}`, [CLIENT_HEADER]: 'native' },
  });
  return (await response.json()) as { results: { id: string; ok: boolean; code: string }[] };
}

const load = (device: TestDevice, mediaId: string, variant = '320', accept = 'image/webp') =>
  server.app.request(`/api/media/${mediaId}/${variant}`, {
    headers: { Authorization: `Bearer ${device.accessToken}`, Accept: accept },
  });

describe('photos', () => {
  test('several at once are resized, stripped of metadata and announced through sync', async () => {
    const library = await anna.library('household');
    const { all, recipe } = recipeRows(anna, library.id);
    const rows = [mediaRow(anna, recipe.id), mediaRow(anna, recipe.id), mediaRow(anna, recipe.id)];
    await anna.save(...all, ...rows.map((row): ['media', object] => ['media', row]));
    const data = await photo();
    const { results } = await upload(anna, Object.fromEntries(rows.map((row) => [row.id, data])));
    expect(results.map((result) => result.ok)).toEqual([true, true, true]);

    const stored = (await ben.rows('media')).find((row) => row.id === rows[0]!.id);
    expect(stored).toMatchObject({ width: 1920, height: 1280, uploadedAt: expect.any(Number) });
    expect(stored!.blurhash).toMatch(/^.{20,}$/);

    const response = await load(ben, rows[0]!.id);
    expect(response.headers.get('content-type')).toBe('image/webp');
    const { format, width } = await sharp(await response.arrayBuffer()).metadata();
    expect([format, width]).toEqual(['webp', 320]);
    const fallback = await load(ben, rows[0]!.id, '960', 'image/*');
    expect((await sharp(await fallback.arrayBuffer()).metadata()).format).toBe('jpeg');

    const files = await readdir(server.mediaRoot, { recursive: true, withFileTypes: true });
    for (const file of files.filter((entry) => entry.isFile())) {
      const content = await readFile(path.join(file.parentPath, file.name));
      expect(content.includes('SecretCamera')).toBe(false);
      expect((await sharp(content).metadata()).exif).toBeUndefined();
    }
  });

  test('are only served to people who may see the recipe', async () => {
    const { all, recipe } = recipeRows(anna, (await anna.library('personal')).id);
    const row = mediaRow(anna, recipe.id);
    await anna.save(...all, ['media', row]);
    await upload(anna, { [row.id]: await photo(100, 100) });
    expect((await load(anna, row.id)).status).toBe(200);
    expect((await load(ben, row.id)).status).toBe(404);
    expect((await load(eve, row.id)).status).toBe(404);
    expect((await server.app.request(`/api/media/${row.id}/320`)).status).toBe(401);
    expect((await load(anna, row.id, '9999')).status).toBe(404);
  });

  test('reject other files, oversized ones and rows of other people', async () => {
    const rows = [mediaRow(anna, null), mediaRow(anna, null), mediaRow(anna, null)];
    await anna.save(...rows.map((row): ['media', object] => ['media', row]));
    const html = new TextEncoder().encode('<script>alert(1)</script>'.repeat(10));
    const broken = Uint8Array.from([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const { results } = await upload(anna, {
      [rows[0]!.id]: html,
      [rows[1]!.id]: broken,
      [rows[2]!.id]: new Uint8Array(1024 * 1024 + 1),
      [id()]: await photo(10, 10),
    });
    expect(results.map((result) => result.code)).toEqual([
      'unsupported_image',
      'unsupported_image',
      'payload_too_large',
      'not_found',
    ]);
    const stolen = await upload(eve, { [rows[0]!.id]: await photo(10, 10) });
    expect(stolen.results[0]!.code).toBe('not_found');
  });

  test('a later edit by the device does not undo what the server knows', async () => {
    const row = mediaRow(anna, null);
    await anna.save(['media', row]);
    await upload(anna, { [row.id]: await photo(50, 40) });
    await anna.save(['media', anna.edit(row, { takenAt: 5 })]);
    const stored = (await anna.rows('media')).find((r) => r.id === row.id);
    expect(stored).toMatchObject({ takenAt: 5, width: 50, uploadedAt: expect.any(Number) });
  });

  test('a copied recipe shares the file, but only of photos the person can see', async () => {
    const row = mediaRow(anna, null);
    await anna.save(['media', row]);
    await upload(anna, { [row.id]: await photo(60, 60) });
    const copy = mediaRow(anna, null, row.id);
    await anna.save(['media', copy]);
    expect((await load(anna, copy.id)).status).toBe(200);
    const [result] = await eve.push(['media', mediaRow(eve, null, row.id)]);
    expect(result!.code).toBe('forbidden');
  });

  test('where the page is in a photo is told only to those who see the photo', async () => {
    const row = mediaRow(anna, null);
    await anna.save(['media', row]);
    const page = await sharp({
      create: { width: 600, height: 800, channels: 3, background: '#332a22' },
    })
      .composite([
        {
          input: { create: { width: 300, height: 400, channels: 3, background: '#f5f2ea' } },
          left: 150,
          top: 200,
        },
      ])
      .jpeg()
      .toBuffer();
    await upload(anna, { [row.id]: page });
    const response = await load(anna, row.id, 'page');
    const { crop } = (await response.json()) as { crop: { x: number; width: number } };
    expect(crop.x).toBeCloseTo(0.24, 1);
    expect(crop.width).toBeCloseTo(0.52, 1);
    expect((await load(eve, row.id, 'page')).status).toBe(404);
  });
});
