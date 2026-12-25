import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, signUp, test, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const newItem = async (page: Page) => {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
};

/** Lets the app believe that the server has a model. */
async function withAi(page: Page) {
  await page.route('**/api/meta', async (route) => {
    const response = await route.fetch();
    const meta = await response.json();
    await route.fulfill({
      response,
      json: { ...meta, features: { ...meta.features, ai: true, aiPhotoImport: true } },
    });
  });
}

/** Answers every task with `result`, without a model. */
async function answerWith(page: Page, result: unknown) {
  const id = randomUUID();
  const reply = (task: string) => ({
    json: { id, task, status: 'done', result, error: null, model: 'test', createdAt: Date.now() },
  });
  let task = '';
  await page.route('**/api/ai/jobs', async (route) => {
    task = route.request().postDataJSON().task;
    await route.fulfill(reply(task));
  });
  await page.route(`**/api/ai/jobs/${id}`, (route) => route.fulfill(reply(task)));
}

async function photograph(page: Page, subject: string) {
  await page.goto('/pantry/scan');
  await page.getByRole('radio', { name: subject }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose', exact: true }).click();
  const jpeg = await sharp({
    create: { width: 300, height: 500, channels: 3, background: '#f7f3ec' },
  })
    .jpeg()
    .toBuffer();
  await (await chooser).setFiles([{ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg }]);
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
  await page.getByLabel('Price').fill('1.20');
  await page.getByRole('dialog').getByRole('radio', { name: 'l', exact: true }).click();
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
  await expect(page.getByText('from €1.12')).toBeVisible();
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
