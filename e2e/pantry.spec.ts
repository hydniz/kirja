import type { Page } from '@playwright/test';
import { answerWith, expect, photo, signUp, test, withAi, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const newItem = async (page: Page) => {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
};

async function photograph(page: Page, subject: string) {
  await page.goto('/pantry/scan');
  await page.getByRole('radio', { name: subject }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose', exact: true }).click();
  await (await chooser).setFiles([await photo()]);
  await page.getByRole('button', { name: 'Read photos' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
}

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
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await newItem(page);
  await page.getByRole('dialog').getByRole('radio', { name: 'Freezer' }).click();
  await expect(page.getByRole('button', { name: 'Receipt' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/pantry-form-ai.png' });
  await page.getByRole('button', { name: 'From photos' }).click();
  await expect(page).toHaveURL(/scan/);
  await expect(page.getByRole('radio', { name: 'Freezer' })).toBeChecked();
  await page.screenshot({ path: 'test-results/screens/pantry-scan.png' });
});

test('a receipt and a photo tell what a recipe costs and how much energy it has', async ({
  page,
}) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  const recipe = page.url();
  await answerWith(page, {
    currency: 'EUR',
    paidOn: '2026-12-01',
    items: [
      ['1 kg wheat flour', 'WHEAT FLOUR 1KG', 0.8, 'pantry', 'high'],
      ['10 eggs', 'FR EGGS 10PK', 3, 'fridge', 'high'],
      ['1 l milk', 'MLK 3.5', null, 'fridge', 'low'],
    ].map(([text, printed, price, place, confidence]) => ({
      text,
      printed,
      price,
      place,
      confidence,
    })),
  });
  await photograph(page, 'Receipt');
  await expect(page.getByText('WHEAT FLOUR 1KG')).toBeVisible();
  await expect(page.getByText('€3.80')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/receipt-review.png', fullPage: true });
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/\/pantry$/);
  await expect(page.getByText('Milk').first()).toBeVisible();

  await answerWith(page, {
    items: [
      { text: '1 l milk', kcalPer100: 64, kcalPer: 'ml', kcalFromLabel: true, confidence: 'high' },
      { text: '10 eggs', kcalPer100: 137, kcalPer: 'g', kcalFromLabel: false, confidence: 'high' },
    ],
  });
  await photograph(page, 'Fridge');
  await page.getByText('kcal per 100 g, estimated').waitFor();
  await page.screenshot({ path: 'test-results/screens/scan-review.png', fullPage: true });
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/\/pantry$/);

  await page.goto(recipe);
  // 200 g flour and 2 eggs: 0.16 + 0.60 for four people, milk and sugar are unknown.
  await expect(page.getByText('from €0.76')).toBeVisible();
  await expect(page.getByText('No price: Milk, Sugar')).toBeVisible();
  // Milk from its label, eggs from the photo, flour and sugar with typical values.
  await expect(page.getByText('311', { exact: true })).toBeVisible();
  await expect(page.getByText('kcal partly estimated')).toBeVisible();
  await expect(page.getByText(/^No kcal/)).toBeHidden();
  await page.getByRole('button', { name: 'Fill in' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/totals.png' });

  await page.getByRole('button', { name: 'Fill in' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Milk/ }).click();
  await page.getByLabel('Paid').fill('1.20');
  await page.getByRole('button', { name: /^Unit/ }).click();
  await page.getByRole('option', { name: 'l', exact: true }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/totals-fill.png' });
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  // The list comes back for the next ingredient.
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Sugar/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('from €1.12')).toBeVisible();
  await expect(page.getByText('No price: Sugar')).toBeVisible();

  await page.getByRole('button', { name: 'Plan', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('/plan');
  await expect(page.getByText('Ingredients this week: from €1.12')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/plan-price.png' });

  await page.goto('/settings/catalog?search=Milk');
  await page.getByText('Milk', { exact: true }).last().click();
  await expect(page.getByRole('dialog').getByText('€1.20, 1 l')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(
    page.getByRole('dialog').getByText('kcal per 100 ml', { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/catalog-price.png' });

  await page.goto('/settings/catalog?search=Honey');
  await page.getByText('Honey', { exact: true }).last().click();
  await expect(page.getByRole('dialog').getByText('kcal per 100 g, estimated')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/catalog-typical.png' });
  await page.getByRole('dialog').getByRole('button', { name: 'Fill in' }).click();
  await expect(page.getByLabel('kcal')).toHaveAttribute('placeholder', '305');
  await expect(page.getByLabel('kcal')).toHaveValue('');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/finds-typical.png' });
});

test('prices are shown in the chosen currency', async ({ page }) => {
  await page.route('**/api/exchange-rates', (route) =>
    route.fulfill({ json: { day: '2026-12-23', rates: { CHF: 0.9, USD: 1.1 } } }),
  );
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  const recipe = page.url();
  await page.goto('/settings');
  await page.getByRole('button', { name: /^Currency/ }).click();
  await page.screenshot({ path: 'test-results/screens/currency.png', fullPage: true });
  await page.getByRole('option', { name: 'Euro (EUR)' }).click();
  await expect(page.getByRole('button', { name: 'Currency, Euro' })).toBeVisible();

  const dialog = page.getByRole('dialog');
  await page.goto('/settings/catalog?search=Milk');
  await page.getByText('Milk', { exact: true }).last().click();
  await dialog.getByRole('button', { name: 'Fill in' }).click();
  await expect(dialog.getByRole('button', { name: 'Currency, Euro' })).toBeVisible();
  await dialog.getByLabel('Paid').fill('0.80');
  await dialog.getByLabel('For amount').fill('500');
  await dialog.getByRole('button', { name: /^Unit/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/unit-open.png' });
  // Escape closes the list only.
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('option')).toHaveCount(0);
  await expect(dialog.getByLabel('Paid')).toHaveValue('0.80');
  await page.keyboard.press('Enter');
  await dialog.getByRole('option', { name: 'l', exact: true }).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Unit, ml' })).toBeFocused();
  await expect(dialog.getByText('€0.80 for 500 ml is €1.60 per l.')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/price-form.png' });
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeHidden();

  await page.goto('/settings');
  await page.getByRole('button', { name: /^Currency/ }).click();
  await page.getByRole('option', { name: 'Swiss Franc (CHF)' }).click();
  await expect(page.getByRole('button', { name: 'Currency, Swiss Franc' })).toBeVisible();
  await page.goto(recipe);
  await expect(page.getByText(/^from CHF/).first()).toBeVisible();
  await expect(page.getByText('Converted with the rates of')).toBeVisible();
  await page.getByText('Converted with the rates of').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/price-converted.png' });
});
