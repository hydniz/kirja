import { expect, test } from '@playwright/test';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

test('moves between the four areas with real URLs', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
  await page.getByRole('link', { name: 'Einkauf' }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await page.getByRole('link', { name: 'Vorrat' }).click();
  await expect(page.getByRole('heading', { name: 'Vorrat' })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/\/pantry$/);
});

test('keeps the chosen language and theme after a reload', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('loads without console errors, outside requests or policy violations', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('request', (request) => {
    const { hostname, protocol } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') problems.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true);
  expect(problems).toEqual([]);
});
