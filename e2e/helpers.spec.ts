import type { Browser, Page } from '@playwright/test';
import { expect, PASSWORD, signUp, test, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 }, hasTouch: true });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({
    locale: 'en-GB',
    viewport: { width: 820, height: 1180 },
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
  return page;
}

test('the amount of one ingredient changes all others', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Change the amount of wheat flour').click();
  const amount = page.getByRole('textbox', { name: 'This is how much you have' });
  await expect(amount).toHaveValue('200 g');
  await amount.fill('3 pieces');
  await expect(page.getByText(/Write an amount that fits/)).toBeVisible();
  await amount.fill('300');
  await page.waitForTimeout(400);
  await picture(page, 'amount-sheet');
  await button(page, 'Convert').click();
  await expect(page.getByText('450 ml').first()).toBeVisible();
  await expect(page.getByText('6 servings').first()).toBeVisible();
  await page.waitForTimeout(400);
  await picture(page, 'amount-recipe');
});

test('finds recipes despite typing errors and brings back deleted ones', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await page.goto('/');
  const search = page.getByLabel('Search', { exact: true });
  await search.fill('pancaeks');
  await expect(page.getByText(/^No exact matches/)).toBeVisible();
  await picture(page, 'search-corrected');
  await page.getByText('Pancakes').first().click();
  await button(page, 'More').click();
  await page.getByRole('dialog').getByText('Delete').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(button(page, 'Undo')).toBeVisible();
  await page.goto('/settings/trash');
  await expect(page.getByText('Pancakes', { exact: true })).toBeVisible();
  await picture(page, 'trash');
  await button(page, 'Bring back Pancakes').click();
  await expect(page.getByText('There is nothing here right now.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Pancakes').first()).toBeVisible();
});

test('goes on cooking on another device', async ({ page, browser }) => {
  const email = await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await page.waitForTimeout(2000);
  const tablet = await signIn(browser, email);
  await button(page, 'Cook').click();
  await button(page, 'Start').click();
  await expect(page.getByText('Step 1 of 2')).toBeVisible();
  await page.waitForTimeout(2000);
  await tablet.reload();
  await expect(tablet.getByText(/^You are cooking Pancakes on another device/)).toBeVisible();
  await picture(tablet, 'cook-elsewhere');
  await button(tablet, 'Continue cooking').click();
  await expect(tablet.getByText('Step 1 of 2')).toBeVisible();
  await button(tablet, 'Next').click();
  await expect(tablet.getByText('Step 2 of 2')).toBeVisible();
  await expect(page.getByText('Step 2 of 2')).toBeVisible({ timeout: 15_000 });

  await button(tablet, 'Done').last().click();
  await button(tablet, 'Save').click();
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible({ timeout: 15_000 });
  await expect(button(page, 'Cook')).toBeVisible();
  await tablet.context().close();
});

test('a note says which one to buy', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await page.goto('/shopping');
  await page.getByLabel('Add to the list').fill('1 l milk, lactose-free');
  await page.keyboard.press('Enter');
  await expect(page.getByText('lactose-free', { exact: true })).toBeVisible();
  await picture(page, 'note');
});

test('the list learns the way through the store', async ({ page }) => {
  await page.clock.install({ time: Date.now() - 4 * 24 * 60 * 60 * 1000 });
  await signUp(page, 'Cook', 'en');
  await page.goto('/shopping');
  for (let trip = 0; trip < 2; trip++) {
    for (const name of ['Milk', 'Bread', 'Carrot']) {
      await page.getByLabel('Add to the list').fill(name);
      await page.keyboard.press('Enter');
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    for (const name of ['Milk', 'Bread', 'Carrot']) {
      await page
        .getByRole('checkbox', { name: new RegExp(name) })
        .first()
        .click();
      await page.clock.fastForward('03:00');
      await page.waitForTimeout(500);
    }
    await page.clock.fastForward('24:00:00');
  }
  await page.reload();
  await expect(page.getByText(/^You walk through the store/)).toBeVisible();
  await picture(page, 'walk');
  await button(page, 'Sort like that').click();
  await expect(page.getByRole('heading', { name: /store/i })).toBeVisible();
  await picture(page, 'walk-store');
});

test('wishes stand on top when planning, and the week goes on paper', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo-en@example.com');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
  await page.evaluate(() => localStorage.setItem('tips', 'off'));
  await page.goto('/plan');
  await button(page, /^Dish for/)
    .last()
    .click();
  await expect(page.getByText('Wished for by Noah').first()).toBeVisible();
  await picture(page, 'wishes');
  // A dialog listens to the key only once it has slid in.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 1000 });
  }).toPass();

  await button(page, 'More').click();
  await button(page, 'Share the week').click();
  await page.waitForTimeout(400);
  await picture(page, 'week-send');
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await button(page, 'Print').click();
  await page.emulateMedia({ media: 'print' });
  await picture(page, 'week-print');
  await expect(page.locator('#print h3')).toHaveCount(7);
});
