import { expect, signUp, test, watchForProblems } from './support';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

test('moves between the four areas with real URLs', async ({ page }) => {
  await signUp(page, 'Nav');
  await page.getByRole('link', { name: 'Einkauf' }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await page.getByRole('link', { name: 'Vorrat' }).click();
  await expect(page.getByRole('heading', { name: 'Vorrat', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/\/pantry$/);
});

test('keeps the chosen language and theme after a reload', async ({ page }) => {
  await signUp(page, 'Prefs');
  await page.goto('/settings/display');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Display' })).toBeVisible();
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

test('a click on the open area leads back to its first page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signUp(page, 'Area');
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await page.getByRole('button', { name: 'Zutatenkatalog' }).click();
  await expect(page).toHaveURL(/\/settings\/catalog$/);
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test.describe('as an installed app', () => {
  test.use({ serviceWorkers: 'allow' });

  test('starts without a network', async ({ page, context }) => {
    await signUp(page, 'Keep');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await context.setOffline(true);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true);
  });

  test('describes itself for the home screen', async ({ request }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json();
    for (const { src } of manifest.icons) expect((await request.get(src)).ok()).toBe(true);
  });
});

test('t opens a new timer anywhere but in a text field', async ({ page }) => {
  await signUp(page, 'Keys');
  await page.keyboard.press('/');
  await page.keyboard.type('tart');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: 'Plan' }).click();
  await page.keyboard.press('t');
  await expect(page.getByRole('dialog', { name: 'Timer' })).toBeVisible();
});

test('the color of buttons can be chosen and stays', async ({ page }) => {
  await signUp(page, 'Colors');
  await page.goto('/settings/display');
  await page.getByRole('radio', { name: 'Blau' }).click();
  await page.goto('/plan');
  const list = page.getByRole('button', { name: 'Auf die Liste' });
  await expect(list).toHaveCSS('background-color', 'rgb(59, 91, 146)');
});
