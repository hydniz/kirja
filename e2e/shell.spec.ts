import { expect, signUp, test, watchForProblems } from './support';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

test('moves between the four areas with real URLs', async ({ page }) => {
  await signUp(page, 'Nav');
  await page.getByRole('link', { name: 'Einkauf' }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await page.getByRole('link', { name: 'Vorrat' }).click();
  await expect(page.getByRole('heading', { name: 'Vorrat' })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/\/pantry$/);
});

test('keeps the chosen language and theme after a reload', async ({ page }) => {
  await signUp(page, 'Prefs');
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('loads without console errors, outside requests or policy violations', async ({ page }) => {
  const problems = watchForProblems(page);
  await signUp(page, 'Clean');
  await page.goto('/settings/household');
  await expect(page.getByRole('heading', { name: 'Mitglieder' })).toBeVisible();
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true);
  expect(problems).toEqual([]);
});
