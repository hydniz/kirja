import type { Browser, Page } from '@playwright/test';
import { expect, PASSWORD, signUp, test } from './support';

const phone = { locale: 'en-GB', viewport: { width: 390, height: 844 } };
test.use(phone);

const notice = (page: Page) => page.getByText('Session expired. New changes stay on this device.');

async function secondDevice(browser: Browser, email: string) {
  const context = await browser.newContext({ ...phone, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
  return page;
}

test('an expired session says so on every page and keeps the data', async ({ page, context }) => {
  await signUp(page, 'Cook', 'en');
  await context.clearCookies();
  await page.goto('/pantry');
  await expect(notice(page)).toBeVisible();
  // What is written now waits for the next session.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('Rice');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Rice').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/session-expired.png' });
  await page.getByRole('link', { name: 'Plan' }).click();
  await expect(notice(page)).toBeVisible();

  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(notice(page)).toBeHidden();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await expect(page.getByRole('heading', { name: 'Plan', exact: true })).toBeVisible();
  await expect(notice(page)).toBeHidden();
  await page.goto('/pantry');
  await expect(page.getByText('Rice').first()).toBeVisible();
});

test('signing out everywhere removes the data from the other devices', async ({
  page,
  browser,
}) => {
  const email = await signUp(page, 'Cook', 'en');
  const other = await secondDevice(browser, email);
  await other.evaluate(() => {
    localStorage.setItem('cook:some-recipe', '{"notes":"private"}');
    localStorage.setItem('theme', 'dark');
  });
  await page.goto('/settings/account');
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByText(/signed out from another one/)).toBeHidden();

  await other.reload();
  await expect(other.getByText(/signed out from another one/)).toBeVisible();
  await other.screenshot({ path: 'test-results/screens/session-forgotten.png' });
  expect(await other.evaluate(() => localStorage.getItem('cook:some-recipe'))).toBeNull();
  expect(await other.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
  await other.goto('/pantry');
  await expect(other.getByLabel('Password', { exact: true })).toBeVisible();
  await other.context().close();
});
