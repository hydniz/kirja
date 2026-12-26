import sharp from 'sharp';
import { expect, test } from 'vitest';
import { findPage } from '../src/media/page-edges';

const draw = (svg: string) =>
  sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200">${svg}</svg>`),
  )
    .jpeg()
    .toBuffer();
const table =
  '<rect width="900" height="1200" fill="#5b4330"/>' +
  Array.from(
    { length: 12 },
    (_, i) => `<rect y="${i * 100}" width="900" height="40" fill="#6b5140"/>`,
  ).join('');
const lines = (x: number, y: number, width: number) =>
  Array.from(
    { length: 20 },
    (_, i) => `<rect x="${x}" y="${y + i * 28}" width="${width}" height="8" fill="#222"/>`,
  ).join('');

test('a page on a table is found, also when it lies askew', async () => {
  const crop = await findPage(
    await draw(
      `${table}<g transform="rotate(3 450 600)">
        <rect x="180" y="240" width="540" height="780" fill="#f3efe4"/>${lines(230, 300, 420)}</g>`,
    ),
  );
  expect(crop).not.toBeNull();
  // Nothing of the page may be missing, and most of the table is gone.
  expect(crop!.x).toBeGreaterThan(0.1);
  expect(crop!.x).toBeLessThan(0.2);
  expect(crop!.y).toBeGreaterThan(0.1);
  expect(crop!.y).toBeLessThan(0.21);
  expect(crop!.x + crop!.width).toBeGreaterThan(0.79);
  expect(crop!.y + crop!.height).toBeGreaterThan(0.84);
  expect(crop!.width * crop!.height).toBeLessThan(0.6);
});

test('nothing is guessed without a clear page', async () => {
  const page = `<rect width="900" height="1200" fill="#f3efe4"/>${lines(80, 100, 700)}`;
  expect(await findPage(await draw(page))).toBeNull();
  expect(await findPage(await draw(table))).toBeNull();
  const plate = `${table}<circle cx="450" cy="600" r="380" fill="#fff"/>`;
  expect(await findPage(await draw(plate))).toBeNull();
});
