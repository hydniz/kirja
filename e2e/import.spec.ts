import type { Page } from '@playwright/test';
import { answerWith, expect, photo, signUp, test, withAi, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });
const draft = (title: string, ingredients: string[]) => ({
  ...{ language: 'en', title, description: '', servings: 4, yieldText: '', notes: '' },
  ...{ prepMin: null, activeMin: null, passiveMin: null, totalMin: null, difficulty: null },
  ...{ ingredientGroups: [{ name: '', lines: ingredients }], steps: ['Mix.'], categories: [] },
  ...{ attribution: '', confidence: {} },
});

test('several links are read, and a recipe one has already is noticed', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await answerWith(page, draft('Fluffy pancakes', ['200 g wheat flour', '300 ml milk', '2 eggs']));
  await page.goto('/recipe/import?kind=url');
  await page.getByLabel('Links').fill('https://example.com/one\nexample');
  await expect(button(page, 'Load recipe')).toBeVisible();
  await page.getByLabel('Links').fill('https://example.com/one\nhttps://example.com/two');
  await picture(page, 'import-links');
  await button(page, 'Load 2 recipes').click();
  await expect(button(page, 'Check')).toHaveCount(2);
  await button(page, 'Check').first().click();
  await expect(page.getByText(/^You may have this already: “Pancakes”/)).toBeVisible();
  await picture(page, 'import-similar');
  await button(page, 'View').click();
  await expect(page.getByRole('heading', { name: 'Pancakes', exact: true })).toBeVisible();
  await page.goBack();
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog', { name: 'Save the recipe twice?' })).toBeVisible();
  await picture(page, 'import-save-twice');
  await button(page, 'Save anyway').click();
  await expect(page.getByRole('heading', { name: 'Fluffy pancakes' })).toBeVisible();
});

test('a picture is pasted into the import', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await page.goto('/recipe/import');
  await expect(button(page, 'Choose')).toBeVisible();
  const { buffer } = await photo();
  await page.evaluate((data) => {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
  }, buffer.toString('base64'));
  await expect(page.getByRole('group', { name: 'Recipe 1' })).toBeVisible();
  await expect(button(page, 'Read recipe')).toBeEnabled();
});

test.describe('shared from another app', () => {
  test.use({ serviceWorkers: 'allow' });

  /** What the browser sends when someone picks Kirja in the share sheet. */
  const share = (page: Page, fields: Record<string, string>, picture?: string) =>
    page.evaluate(
      ({ fields, picture }) => {
        const form = document.createElement('form');
        Object.assign(form, {
          method: 'post',
          action: '/share-in',
          enctype: 'multipart/form-data',
        });
        for (const [name, value] of Object.entries(fields)) {
          form.append(Object.assign(document.createElement('input'), { name, value }));
        }
        if (picture) {
          const bytes = Uint8Array.from(atob(picture), (char) => char.charCodeAt(0));
          const files = new DataTransfer();
          files.items.add(new File([bytes], 'page.jpg', { type: 'image/jpeg' }));
          const input = Object.assign(document.createElement('input'), {
            ...{ type: 'file', name: 'photos' },
          });
          input.files = files.files;
          form.append(input);
        }
        document.body.append(form);
        form.submit();
      },
      { fields, picture },
    );

  test('links, texts and photos wait in the import', async ({ page }) => {
    await withAi(page);
    await signUp(page, 'Cook', 'en');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await share(page, { title: 'Soup', text: 'Nice! https://example.com/soup' });
    await expect(page.getByLabel('Links')).toHaveValue('https://example.com/soup');
    await picture(page, 'import-shared-link');

    await share(page, {}, (await photo()).buffer.toString('base64'));
    await expect(page.getByRole('group', { name: 'Recipe 1' })).toBeVisible();

    await share(page, { text: 'Mix 200 g flour with 2 eggs and fry.' });
    await expect(page.getByLabel('Recipe text')).toHaveValue(
      'Mix 200 g flour with 2 eggs and fry.',
    );
    // It was taken over, a second look finds nothing.
    await page.waitForTimeout(500);
    await page.reload();
    await expect(button(page, 'Choose')).toBeVisible();
  });
});

test('a PDF becomes photos of its pages', async ({ page }) => {
  await withAi(page);
  await page.route('**/api/pdf-pages', async (route) => {
    const isBroken = route.request().postDataBuffer()?.toString() === 'broken';
    if (isBroken) {
      return route.fulfill({ status: 400, json: { code: 'bad_request', message: '' } });
    }
    const picture = (await photo()).buffer.toString('base64');
    return route.fulfill({ json: { pages: [picture, picture, picture], total: 3 } });
  });
  await signUp(page, 'Cook', 'en');
  await page.goto('/recipe/import?kind=photo');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'PDF files' }).click();
  const pdf = (name: string, text: string) => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(text),
  });
  await (await chooser).setFiles([pdf('soup.pdf', 'fine'), pdf('cake.pdf', 'broken')]);
  await expect(page.getByText('cake.pdf cannot be read.')).toBeVisible();
  // All pages of one file are one recipe, until someone says otherwise.
  await expect(page.getByRole('group', { name: /^Recipe/ })).toHaveCount(1);
  await page.screenshot({ path: 'test-results/screens/import-pdf.png', fullPage: true });
  await page.getByRole('button', { name: 'Recipe 1, Each page is a recipe' }).click();
  await expect(page.getByRole('group', { name: /^Recipe/ })).toHaveCount(3);
});
