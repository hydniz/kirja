import type { Page } from '@playwright/test';
import { expect, signUp, test } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const newItem = async (page: Page) => {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
};

test('adds something to the pantry', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await newItem(page);
  await expect(page.getByRole('button', { name: 'From photos' })).toBeHidden();
  await page.getByRole('dialog').getByRole('textbox').first().fill('Rice');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Rice').first()).toBeVisible();
});

test('offers photos in the form for new items when the server has AI', async ({ page }) => {
  await page.route('**/api/meta', async (route) => {
    const response = await route.fetch();
    const meta = await response.json();
    await route.fulfill({
      response,
      json: { ...meta, features: { ...meta.features, ai: true, aiPhotoImport: true } },
    });
  });
  await signUp(page, 'Cook', 'en');
  await newItem(page);
  await page.getByRole('dialog').getByRole('radio', { name: 'Freezer' }).click();
  await page.getByRole('button', { name: 'From photos' }).click();
  await expect(page).toHaveURL(/scan/);
  await expect(page.getByRole('radio', { name: 'Freezer' })).toBeChecked();
  await page.screenshot({ path: 'test-results/screens/pantry-scan.png' });
});
