import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, signUp, test, withAi, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 }, hasTouch: true });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });

/** A bright page on a dark table. */
async function pageOnTable() {
  const lines = Array.from(
    { length: 14 },
    (_, i) => `<text x="190" y="${330 + i * 45}" font-size="26">200 g flour, line ${i + 1}</text>`,
  );
  const buffer = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200">
      <rect width="900" height="1200" fill="#4d3828"/>
      <rect x="150" y="240" width="600" height="760" fill="#f4f0e6"/>${lines.join('')}</svg>`),
  )
    .jpeg()
    .toBuffer();
  return { name: 'page.jpg', mimeType: 'image/jpeg', buffer };
}

test('a deleted recipe comes back and the search is emptied with one tap', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await page.getByRole('dialog').getByText('Delete', { exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete 1 recipe' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('1 recipe deleted.')).toBeVisible();
  await expect(page.getByText('Pancakes')).toBeHidden();
  await picture(page, 'recipe-deleted');
  await button(page, 'Undo').click();
  await expect(page.getByText('Pancakes')).toBeVisible();
  // It is back on the server as well.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByText('Pancakes')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search' }).fill('soup');
  await expect(page.getByText('Pancakes')).toBeHidden();
  await picture(page, 'search-clear');
  await button(page, 'Clear search').click();
  await expect(page.getByText('Pancakes')).toBeVisible();
  await expect(page.getByLabel('Search', { exact: true })).toBeFocused();
});

test('a photo is enlarged with two fingers and its page is found', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await page.goto('/recipe/import');
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose').click();
  await (await chooser).setFiles([await pageOnTable()]);
  await button(page, 'Enlarge Recipe 1, Page 1').click();
  const photo = page.getByRole('img', { name: 'Recipe 1, Page 1' });
  await expect(photo).toBeVisible();
  await page.waitForTimeout(500);
  const widthOf = async () => (await photo.boundingBox())!.width;
  const before = await widthOf();

  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const pinch = (gap: number): [number, number][] => [
    [195 - gap, 420],
    [195 + gap, 420],
  ];
  await send('touchStart', pinch(40));
  for (let gap = 48; gap <= 120; gap += 8) await send('touchMove', pinch(gap));
  await send('touchEnd', []);
  await expect.poll(widthOf).toBeGreaterThan(before * 2.4);
  await picture(page, 'photo-zoomed');

  // Now one finger moves the photo.
  const left = (await photo.boundingBox())!.x;
  await send('touchStart', [[200, 400]]);
  for (let x = 210; x <= 280; x += 10) await send('touchMove', [[x, 400]]);
  await send('touchEnd', []);
  expect((await photo.boundingBox())!.x - left).toBeGreaterThan(50);

  await page.waitForTimeout(400);
  await page.touchscreen.tap(200, 400);
  await page.touchscreen.tap(200, 400);
  await expect.poll(widthOf).toBeCloseTo(before, 0);
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, -400);
  await expect.poll(widthOf).toBeGreaterThan(before * 1.5);

  await button(page, 'Crop').click();
  await expect(page.getByText(/^Kirja looked for the page/)).toBeVisible();
  const edge = Number(
    await page.getByRole('slider', { name: 'Left side' }).getAttribute('aria-valuenow'),
  );
  expect(edge).toBeGreaterThan(12);
  expect(edge).toBeLessThan(18);
  await picture(page, 'page-found');
});
