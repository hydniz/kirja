import type { Page } from '@playwright/test';
import { expect, PASSWORD, signUp, test, watchForProblems, withAi } from './support';

const phone = { width: 390, height: 844 };
// Everywhere else the explanations are off, see playwright.config.ts.
test.use({ locale: 'de-DE', viewport: phone, storageState: { cookies: [], origins: [] } });

const card = (page: Page) => page.getByRole('dialog');
const next = (page: Page) => page.getByRole('button', { name: 'Weiter', exact: true });

/** Goes through the tour of the page and returns the titles. */
async function readTour(page: Page, picture?: string) {
  const titles: string[] = [];
  const done = page.getByRole('button', { name: 'Verstanden' });
  for (;;) {
    await expect(card(page)).toBeVisible();
    const title = await card(page).getByRole('heading').innerText();
    expect(titles).not.toContain(title);
    titles.push(title);
    if (picture) {
      await page.waitForTimeout(500);
      await page.screenshot({ path: `test-results/screens/${picture}-${titles.length}.png` });
    }
    if (await done.isVisible()) break;
    await next(page).click();
    await expect(card(page).getByRole('heading')).not.toHaveText(title);
  }
  await done.click();
  await expect(card(page)).toBeHidden();
  return titles;
}

/** Longer than a tour takes to start. */
async function expectNoTour(page: Page) {
  await page.waitForTimeout(2500);
  await expect(card(page)).toBeHidden();
}

test('explains a page once, and AI when the server offers it later', async ({ page }) => {
  await signUp(page, 'Mia');
  const first = await readTour(page, 'tour-library');
  expect(first.length).toBeGreaterThan(2);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
  await expectNoTour(page);

  await page.getByRole('link', { name: 'Plan' }).click();
  await readTour(page, 'tour-plan');

  await withAi(page);
  await page.goto('/');
  await page.reload();
  const added = await readTour(page, 'tour-ai');
  expect(added).toHaveLength(2);
  for (const title of added) expect(first).not.toContain(title);
});

test('can be used with the keyboard and be skipped', async ({ page }) => {
  await signUp(page, 'Mia');
  await expect(card(page)).toBeVisible();
  const title = card(page).getByRole('heading');
  const first = await title.innerText();
  await expect(card(page).locator('[tabindex="-1"][aria-describedby]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title).not.toHaveText(first);
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText(first);
  await page.keyboard.press('ArrowRight');
  await expect(title).not.toHaveText(first);
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText(first);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
  await expectNoTour(page);
});

test('the help turns explanations off and shows them again', async ({ page }) => {
  await signUp(page, 'Mia');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await page.goto('/settings');
  await readTour(page, 'tour-settings');
  await page.getByRole('button', { name: 'Hilfe' }).click();
  await expect(page.getByRole('heading', { name: 'Hilfe' })).toBeVisible();
  await page.getByRole('button', { name: 'Geht Kirja ohne Internet?' }).click();
  await expect(page.getByText(/Rezepte, Plan und Listen liegen auf dem Gerät/)).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/help.png', fullPage: true });

  const toggle = page.getByRole('switch');
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.goto('/pantry');
  await expectNoTour(page);

  await page.goto('/settings/help');
  await page.getByRole('button', { name: /^Vorrat/ }).click();
  await expect(page).toHaveURL(/pantry/);
  await readTour(page, 'tour-pantry');
});

test('the pages of a kitchen in use explain what is on them', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watchForProblems(page);
  await page.goto('/');
  await page.getByLabel('E-Mail').fill('demo-de@example.com');
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  const skip = page.getByRole('button', { name: 'Überspringen' });
  await skip.click();
  await expect(card(page)).toBeHidden();
  await page.goto('/');
  await page
    .getByRole('link', { name: /\d+ min/i })
    .first()
    .click();
  await expect(page).toHaveURL(/recipe\/[\w-]+$/);
  const recipe = page.url();
  expect((await readTour(page, 'tour-recipe')).length).toBeGreaterThan(2);
  const others = {
    editor: `${recipe}/edit`,
    cook: recipe.replace('/recipe/', '/cook/'),
    log: `${recipe}/log`,
    leftovers: '/plan/leftovers',
    history: '/plan/history',
    shopping: '/shopping',
    pantryCook: '/pantry/cook',
    catalog: '/settings/catalog',
    household: '/settings/household',
  };
  for (const [name, url] of Object.entries(others)) {
    await page.goto(url);
    await test.step(name, () => readTour(page, `tour-${name}`));
  }
  expect(problems).toEqual([]);
});

test('an admin sees the health of the server and how to back it up', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.getByLabel('E-Mail').fill('admin@example.com');
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await readTour(page, 'tour-wide');
  await page.goto('/settings/server');
  await expect(page.getByText('./kirja.sh schedule')).toBeAttached();
  await readTour(page, 'tour-server');
  await expect(page.getByText('Freier Speicher')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/server-health.png' });
});
