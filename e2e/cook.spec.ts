import type { Page } from '@playwright/test';
import { expect, signUp, test } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter({ visible: true });
const dialog = (page: Page) => page.getByRole('dialog');

/** Opens a recipe of the collection that comes with the server. */
async function openFromCollection(page: Page, title: string) {
  await button(page, 'My recipes').click();
  await dialog(page).getByText('Kirja').click();
  await page.getByRole('searchbox', { name: 'Search' }).fill(title);
  await page.getByRole('link', { name: title }).first().click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('two timers go on after a reload, the cooked dish is in the history', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await openFromCollection(page, 'Tzatziki');
  await button(page, 'Cook').first().click();
  await button(page, 'Start').click();
  await expect(page.getByText(/^Step 1 of/)).toBeVisible();

  for (const [name, minutes] of [
    ['Eggs', '7'],
    ['Rice', '15'],
  ] as const) {
    await page.goto('/plan');
    await page.getByRole('heading', { name: 'Plan' }).waitFor();
    await page.keyboard.press('t');
    await dialog(page).getByLabel('Name').fill(name);
    await dialog(page).getByLabel('Minutes').fill(minutes);
    await dialog(page).getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  // Closed and opened again.
  await page.reload();
  await expect(page.getByText('Eggs', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Rice', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^6:\d\d$/).first()).toBeVisible();
  await expect(page.getByText(/^14:\d\d$/).first()).toBeVisible();

  await page.goto('/');
  await page.getByText('Tzatziki').first().click();
  await button(page, 'Cooked it').click();
  await button(page, '4 stars').first().click();
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: 'Cook log' })).toBeHidden();
  await page.goto('/plan/history');
  await expect(page.getByText('Tzatziki').first()).toBeVisible();
});
