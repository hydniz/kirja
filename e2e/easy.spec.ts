import type { Page } from '@playwright/test';
import { expect, register, signUp, test, withAi, writePancakes } from './support';

test.use({
  locale: 'en-GB',
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  permissions: ['clipboard-read', 'clipboard-write', 'notifications'],
});

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });
const chooseDisplay = (page: Page, display: object) =>
  page.evaluate((value) => localStorage.setItem('display', JSON.stringify(value)), display);

test('the first setup asks about type size, reminders and the AI features', async ({ page }) => {
  await withAi(page);
  await page.goto('/');
  await register(page, 'Mia', 'en');
  await expect(page.getByRole('radio', { name: 'Very large' })).toBeVisible();
  await page.getByRole('radio', { name: 'Large', exact: true }).click();
  await picture(page, 'wizard-look');
  await button(page, 'Next').click();
  await picture(page, 'wizard-kitchen');
  await button(page, 'Next').click();
  await expect(page.getByRole('heading', { name: 'Should Kirja remind you?' })).toBeVisible();
  await picture(page, 'wizard-reminders');
  await button(page, 'Next').click();
  await picture(page, 'wizard-ai');
  await button(page, /^What for/).click();
  await page.getByRole('switch', { name: /^Import recipes/ }).click();
  await expect(button(page, /^What for.*6 of 7 on/)).toBeVisible();
  await picture(page, 'wizard-ai-groups');
  await button(page, 'Done').click();
  await expect(page.getByRole('heading', { name: 'My recipes' })).toBeVisible();
  await picture(page, 'large-recipes');

  // The answer counts everywhere and can be changed.
  await button(page, 'New').click();
  await expect(page.getByText('Write it yourself')).toBeVisible();
  await expect(page.getByText('From photos')).toBeHidden();
  await page.goto('/settings/ai');
  await expect(page.getByRole('heading', { name: 'AI features' }).first()).toBeVisible();
  await picture(page, 'settings-ai');
  await expect(page.getByRole('switch', { name: /^Import recipes/ })).not.toBeChecked();
  await expect(page.getByRole('switch', { name: /^Pantry from photos/ })).toBeChecked();
  await page.getByRole('switch', { name: 'Use AI features' }).click();
  await expect(page.getByRole('switch')).toHaveCount(1);
});

test('the simple view shows today, the recipes and shopping, and nothing gets lost', async ({
  page,
}) => {
  await signUp(page, 'Otto', 'en');
  await writePancakes(page);
  await button(page, 'Plan').click();
  await page.getByRole('dialog').getByRole('button', { name: /^Plan/ }).last().click();
  await expect(page.getByText(/^Pancakes planned for/)).toBeVisible();
  await chooseDisplay(page, { textSize: 'large', simple: true, calm: true });

  await page.goto('/');
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, 'simple-today');
  await page.getByRole('link', { name: 'Recipes', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(button(page, /^Filter/)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Recipes', exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, 'simple-recipes');
  await page
    .getByRole('link', { name: /Pancakes/ })
    .or(button(page, /Pancakes/))
    .first()
    .click();
  await expect(page.getByText('Whisk flour').filter({ visible: true })).toBeVisible();
  await expect(button(page, 'Edit')).toBeHidden();
  await page.waitForTimeout(400);
  await picture(page, 'simple-recipe');
  // The page behind is inert, but still in the document.
  await button(page, 'Cook').first().click();
  await expect(button(page, 'Start')).toBeVisible();
  await picture(page, 'simple-prepare');
  await button(page, 'Start').click();
  await picture(page, 'simple-step');
  await button(page, 'Next').click();
  await button(page, 'Done').click();
  await expect(page.getByText('How was it?')).toBeVisible();
  await picture(page, 'simple-log');
  await button(page, 'Save').click();

  await page.goto('/shopping');
  await page.getByLabel('Add to the list').fill('2 onions');
  await button(page, 'Add').click();
  await expect(page.getByText('Onion', { exact: true })).toBeVisible();
  await picture(page, 'simple-shopping');

  await chooseDisplay(page, {});
  await page.goto('/today');
  await expect(page).toHaveURL(/\/$/);
  await expect(button(page, /^Filter/)).toBeVisible();
});

test('an account set up for someone signs in with its code and looks as chosen', async ({
  page,
  browser,
}) => {
  await signUp(page, 'Kim', 'en');
  await page.goto('/settings/household');
  await button(page, 'Set up for someone').click();
  await page.getByLabel('Name of the person').fill('Otto');
  await page.waitForTimeout(400);
  await picture(page, 'helped-new');
  await button(page, 'Create account').click();
  await button(page, 'Copy link').click();
  await picture(page, 'helped-code');
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const other = await browser.newContext({
    locale: 'en-GB',
    viewport: { width: 390, height: 844 },
  });
  const tablet = await other.newPage();
  await tablet.goto(link);
  await expect(button(tablet, 'Start')).toBeVisible();
  await picture(tablet, 'helped-start');
  await button(tablet, 'Start').click();
  await expect(tablet).toHaveURL(/\/today$/);
  await expect(tablet.getByText('Nothing is planned for today.')).toBeVisible();
  await picture(tablet, 'helped-today');
  await tablet.goto('/settings/account');
  await expect(tablet.getByRole('heading', { name: 'Set e-mail and password' })).toBeVisible();
  await tablet.getByRole('heading', { name: 'Otto' }).waitFor();
  await picture(tablet, 'helped-account');

  // The code is used up, and whoever is signed in already keeps their data.
  await page.goto(link);
  await expect(page.getByText(/^Kim is already signed in/)).toBeVisible();
  await page.goto('/settings/household');
  await button(page, /Otto/).first().click();
  await expect(button(page, 'Show code')).toBeVisible();
  await other.close();
});

test('cook mode reads a step aloud and explains kitchen words', async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const voice = { lang: 'en-GB', localService: true, default: true, name: 'Test' };
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voice],
        cancel: () => undefined,
        speak: (utterance: { text: string }) => said.push(utterance.text),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    });
    Object.assign(window, {
      SpeechSynthesisUtterance: class {
        constructor(readonly text: string) {}
      },
    });
  });
  const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page, 'Whisk flour and milk, then fold in the eggs.\nLet it simmer.');
  await button(page, 'fold in').click();
  await expect(page.getByText(/^Mix gently from the bottom/)).toBeVisible();
  await picture(page, 'term');
  await button(page, 'Cook').click();
  await button(page, 'Start').click();
  await button(page, 'Read aloud').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await picture(page, 'read-aloud');
  expect((await said())[0]).toContain('200 grams');
  await page.getByText('Read every step').click();
  await button(page, 'Next').click();
  await expect.poll(async () => (await said()).at(-1)).toBe('Let it simmer.');

  await page.goBack();
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await button(page, 'More').click();
  await button(page, 'Print large').click();
  await page.emulateMedia({ media: 'print' });
  await page.screenshot({ path: 'test-results/screens/print-large.png', fullPage: true });
  await expect(page.locator('#print.large')).toBeVisible();
});
