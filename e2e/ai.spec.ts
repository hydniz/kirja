import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { answerWith, expect, photo, signUp, test, withAi, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });

/** A server whose answer comes when the test says so. */
async function heldAnswer(page: Page) {
  let outcome: object | null = null;
  const id = randomUUID();
  const job = () => ({
    ...{ id, task: 'any', status: 'running', result: null, error: null, model: 'test' },
    ...{ createdAt: Date.now(), ...outcome },
  });
  await page.route('**/api/ai/jobs', (route) => route.fulfill({ json: job() }));
  await page.route('**/api/ai/jobs/*', (route) => route.fulfill({ json: job() }));
  return {
    done: (result: unknown) => void (outcome = { status: 'done', result }),
    fail: (error: string) => void (outcome = { status: 'failed', error }),
    again: () => void (outcome = null),
  };
}

test('the button for the flow says what it does, what came out and why it failed', async ({
  page,
}) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  const server = await heldAnswer(page);
  const ids: string[] = [];
  page.on('request', (request) => {
    if (!request.url().endsWith('/api/ai/jobs')) return;
    ids.splice(
      0,
      9,
      ...request.postDataJSON().input.recipe.steps.map((step: { id: string }) => step.id),
    );
  });
  await page.goto(`${page.url()}/edit`);
  await button(page, 'Find the flow').click();
  await expect(button(page, 'Finding the flow')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByText('Usually takes a few seconds.')).toBeVisible();
  await button(page, 'Finding the flow').scrollIntoViewIfNeeded();
  await picture(page, 'ai-flow-busy');

  server.fail('ai_busy');
  await expect(page.getByRole('alert')).toContainText('overloaded');
  await picture(page, 'ai-flow-failed');

  server.again();
  await button(page, 'Find the flow: Try again').click();
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(button(page, 'Finding the flow')).toBeVisible();
  server.done({
    steps: ids.map((id, index) => ({
      ...{ id, kind: 'active', minutes: 5, canHoldMin: null, equipment: ['burner'] },
      dependsOn: ids.slice(0, index),
    })),
  });
  await expect(page.getByText('Flow entered for 2 steps.')).toBeVisible();
  await expect(button(page, 'Find the flow')).toBeEnabled();
  await picture(page, 'ai-flow-done');
});

test('a refused task stays on the page of the recipe and can be tried again', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await page.route('**/api/ai/jobs', (route) => route.abort());
  await button(page, 'More').click();
  await page.getByText('Find gaps and mistakes').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await picture(page, 'ai-task-refused');
  await page.unroute('**/api/ai/jobs');
  await answerWith(page, { changes: [], fields: [] });
  await button(page, 'Try again').click();
  await expect(button(page, 'Check')).toBeVisible();
});

test('a search in words tells which filters it has set', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await answerWith(page, {
    ...{ search: '', categories: [], difficulties: [], dietTags: ['vegetarian'] },
    ...{ withIngredients: [], withoutIngredients: ['nuts'], minMinutes: null, maxMinutes: 30 },
    ...{ minRating: null, cooked: 'all', inSeason: false },
  });
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search' }).fill('something quick without meat');
  await button(page, /filter/i)
    .last()
    .click();
  await expect(page.getByRole('status').getByText(/^Set: Vegetarian, up to 30 min/)).toBeVisible();
  await picture(page, 'words-set');
  await button(page, 'Reset').click();
  await expect(page.getByText(/^Set:/)).toBeHidden();
});

test('several recipes are read from photos at once', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  const draft = (title: string) => ({
    ...{ language: 'en', title, description: '', servings: 4, yieldText: '', notes: '' },
    ...{ prepMin: null, activeMin: null, passiveMin: null, totalMin: null, difficulty: null },
    ...{
      ingredientGroups: [{ name: '', lines: ['200 g flour'] }],
      steps: ['Mix.'],
      categories: [],
    },
    ...{ attribution: '', confidence: {} },
  });
  const read: number[] = [];
  await answerWith(page, draft('Soup'));
  page.on('request', (request) => {
    if (request.url().endsWith('/api/ai/jobs'))
      read.push(request.postDataJSON().input.pages.length);
  });
  await page.goto('/recipe/import');
  await expect(button(page, 'Read recipe')).toBeDisabled();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose').click();
  await (await chooser).setFiles([await photo(), await photo(), await photo(), await photo()]);
  await expect(button(page, 'Read 4 recipes')).toBeEnabled();
  await button(page, 'Recipe 2, Belongs to the one before').click();
  await expect(page.getByRole('group', { name: 'Recipe 1' }).getByText('Page 2')).toBeVisible();
  await picture(page, 'import-several');
  await button(page, 'New recipe from here').click();
  await expect(button(page, 'Read 4 recipes')).toBeVisible();
  await button(page, 'Recipe 3, Belongs to the one before').click();
  await button(page, 'Read 3 recipes').click();
  await expect(button(page, 'Check')).toHaveCount(3);
  expect(read).toEqual([1, 2, 1]);
  await picture(page, 'import-several-read');
});

test('a page is shown large and cropped with a finger', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  const crops: ({ x: number; y: number; width: number; height: number } | null)[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/ai/jobs'))
      crops.push(request.postDataJSON().input.pages[0].crop);
  });
  await page.goto('/recipe/import');
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose').click();
  await (await chooser).setFiles([await photo()]);
  await button(page, 'Enlarge Recipe 1, Page 1').click();
  await expect(page.getByRole('img', { name: 'Recipe 1, Page 1' })).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, 'page-large');
  await button(page, 'Crop').click();
  const frame = page.getByRole('slider', { name: 'Left side' });
  await expect(frame).toBeVisible();
  // From somewhere near the upper left corner, without hitting it.
  await page.mouse.move(70, 180);
  await page.mouse.down();
  await page.mouse.move(130, 280, { steps: 6 });
  await page.mouse.up();
  await expect(frame).not.toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('slider', { name: 'Bottom side' }).focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('slider', { name: 'Bottom side' })).toHaveAttribute(
    'aria-valuenow',
    '90',
  );
  await picture(page, 'page-crop');
  await button(page, 'Done').click();
  // Back at the large photo, with the rest darkened.
  await expect(page.getByRole('img', { name: 'Recipe 1, Page 1' })).toBeVisible();
  await page.waitForTimeout(400);
  await picture(page, 'page-cropped');
  await button(page, 'Close').click();
  await expect(page.getByText('Cropped')).toBeVisible();
  await answerWith(page, {});
  await button(page, 'Read recipe').click();
  await expect.poll(() => crops.length).toBeGreaterThan(0);
  expect(crops[0]!.x).toBeGreaterThan(0.1);
  expect(crops[0]!.y + crops[0]!.height).toBeCloseTo(0.9);
});
