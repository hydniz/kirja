import type { Page } from '@playwright/test';
import { expect, PASSWORD, signUp, test, writePancakes } from './support';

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

test('two timers of a step with the same name run apart', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo-en@example.com');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Lemon pasta with peas' }).last().click();
  await button(page, 'Cook').first().click();
  await button(page, 'Start').click();
  await button(page, /9:00/).click();
  await expect(button(page, /8:\d\d/)).toBeVisible();
  await button(page, /3:00/).click();
  await expect(button(page, /2:\d\d/)).toBeVisible();
});

test('the menu of cook mode has the rest, the cook log asks for more only when wanted', async ({
  page,
}) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Cook').first().click();
  await expect(page.getByRole('checkbox', { name: /flour/ })).toHaveCount(1);
  await button(page, 'More').click();
  await dialog(page).getByRole('button', { name: 'Increase amount' }).click();
  await dialog(page).getByText('All steps at once').click();
  await expect(page.getByText(/^Whisk/).last()).toBeVisible();
  await expect(dialog(page)).toBeHidden();
  await button(page, 'Step by step').click();
  await button(page, 'More').click();
  await dialog(page).getByText('Finish cooking').click();
  await expect(page.getByText(/^Today, \d+ servings$/)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Yesterday' })).toBeHidden();
  await button(page, /^Say more/).click();
  await page.getByRole('radio', { name: 'Yesterday' }).click();
  await expect(page.getByText(/^Yesterday, \d+ servings$/)).toBeVisible();
});

test('the servings of the recipe page count in cook mode and in the cook log', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  const servings = page.getByText(/^\d+ servings$/).filter({ visible: true });
  const before = Number.parseInt((await servings.first().textContent())!, 10);
  const wanted = `${before + 1} servings`;
  await button(page, 'Increase amount').first().click();
  await expect(servings.first()).toHaveText(wanted);
  await button(page, 'Cooked it').click();
  await expect(page.getByText(`Today, ${wanted}`)).toBeVisible();
  await page.goBack();
  // Leaving the recipe by a direct link must not end in a page that cannot be closed.
  await button(page, 'Cook').first().click();
  // The recipe page has such a menu too, and it is still there for a moment.
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'More').click();
  await expect(dialog(page).getByText(String(before + 1), { exact: true })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toBeHidden();
  const cooking = page.url();
  await page.goto('about:blank');
  await page.goto(cooking);
  await button(page, 'Close').click();
  await expect(page.getByRole('heading', { name: 'Pancakes' }).first()).toBeVisible();
});
