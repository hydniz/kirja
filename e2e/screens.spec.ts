import type { Page } from '@playwright/test';
import { expect, PASSWORD, register, test } from './support';

const viewports = {
  phone: { width: 390, height: 844 },
  'tablet-portrait': { width: 820, height: 1180 },
  'tablet-landscape': { width: 1180, height: 820 },
  desktop: { width: 1440, height: 900 },
};
const screens = {
  empty: '/',
  plan: '/plan',
  settings: '/settings',
  household: '/settings/household',
  account: '/settings/account',
  'not-found': '/nope',
};

/** Waits until nothing on the page moves any more: sheets, loading photos, local queries. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  let last = '';
  await expect
    .poll(async () => {
      const now = (await page.screenshot()).toString('base64');
      const same = now === last;
      last = now;
      return same;
    })
    .toBe(true);
}

for (const [device, viewport] of Object.entries(viewports)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const language of ['de', 'en'] as const) {
      test.describe(`${device} ${colorScheme} ${language} @screens`, () => {
        test.use({ viewport, colorScheme, locale: language });
        test('captures every screen', async ({ page }) => {
          test.setTimeout(90_000);
          const capture = async (name: string, target: Page = page) => {
            await target.getByRole('heading').first().waitFor();
            await target.evaluate(() => document.fonts.ready);
            await target.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          };
          await page.goto('/');
          await page.getByRole('radio').first().waitFor();
          await capture('welcome');
          await register(page, language === 'de' ? 'Mia' : 'Emma', language);
          await page.getByRole('button', { name: language === 'de' ? 'Fertig' : 'Done' }).waitFor();
          await capture('setup');
          await page.getByRole('button', { name: 'Person', exact: true }).click();
          await page.getByRole('dialog').getByRole('checkbox').first().click();
          await page.getByRole('dialog').getByRole('textbox').first().fill('Paula');
          // The sheet slides in.
          await page.waitForTimeout(400);
          await capture('taster');
          await page
            .getByRole('button', { name: language === 'de' ? 'Speichern' : 'Save' })
            .click();
          await page.getByRole('button', { name: language === 'de' ? 'Fertig' : 'Done' }).click();
          await page
            .getByRole('heading', { name: language === 'de' ? 'Meine Rezepte' : 'My recipes' })
            .waitFor();
          for (const [name, url] of Object.entries(screens)) {
            await page.goto(url);
            await page.getByRole('heading').first().waitFor();
            // Local queries answer within milliseconds, the list of users comes from the server.
            await page.waitForLoadState('networkidle');
            await capture(name);
          }
        });

        test('captures a kitchen in use', async ({ page }) => {
          test.setTimeout(120_000);
          const de = language === 'de';
          const press = (name: string | RegExp) =>
            page.getByRole('button', { name }).last().click();
          const capture = async (name: string) => {
            await page.waitForLoadState('networkidle');
            await settled(page);
            await page.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          };
          await page.goto('/');
          await page.getByLabel(de ? 'E-Mail' : 'Email').fill(`demo-${language}@example.com`);
          await page.getByLabel(de ? 'Passwort' : 'Password').fill(PASSWORD);
          await press(de ? 'Anmelden' : 'Sign in');
          const home = de ? 'Meine Rezepte' : 'My recipes';
          await page.getByRole('button', { name: home }).waitFor();
          await press(home);
          await page
            .getByRole('dialog')
            .getByRole('button', { name: de ? /^Alle/ : /^All/ })
            .click();
          await page.getByText('Korvapuusti').first().waitFor();
          await capture('recipes');
          await press('Filter');
          await capture('filter');
          await page.keyboard.press('Escape');
          await page.getByText('Korvapuusti').last().click();
          await page.getByRole('heading', { name: 'Korvapuusti' }).waitFor();
          await capture('recipe');
          await press(de ? 'Mehr' : 'More');
          await capture('recipe-menu');
          await press(de ? 'Übersetzen' : 'Translate');
          await page.getByRole('dialog').waitFor();
          await page
            .getByRole('dialog')
            .getByText(de ? 'Englisch' : 'English', { exact: true })
            .click();
          await capture('translate');
          await page.goBack();
          await press(de ? 'Bearbeiten' : 'Edit');
          await page.getByRole('heading', { name: de ? 'Zubereitung' : 'Method' }).waitFor();
          await capture('editor');
          await page
            .getByRole('button', { name: de ? 'Optionen 3' : 'Options 3', exact: true })
            .click();
          await capture('step');
          await page.keyboard.press('Escape');
          await page.goBack();
          await press(/Version 3/);
          await page.getByText('Version 2').waitFor();
          await capture('versions');
          await press(de ? 'Vergleichen' : 'Compare');
          await page.getByRole('heading', { name: de ? 'Vergleichen' : 'Compare' }).waitFor();
          await capture('compare');
          await page.goto('/');
          await page
            .getByRole('button', { name: de ? 'Alle Rezepte' : 'All recipes', exact: true })
            .click();
          await page.getByRole('dialog').getByText('Kirja').click();
          await page
            .getByText(de ? 'Laugenbrezeln' : 'Lye pretzels')
            .first()
            .waitFor();
          await capture('collection');
          await page.getByText('Korvapuusti').first().click();
          await page.getByRole('heading', { name: 'Korvapuusti' }).waitFor();
          await capture('collection-recipe');
          for (const name of ['libraries', 'categories', 'recipe/new']) {
            await page.goto(`/${name}`);
            await page.getByRole('heading').first().waitFor();
            await capture(name.replace('recipe/new', 'new'));
          }
        });
      });
    }
  }
}
