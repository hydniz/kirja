import type { Page } from '@playwright/test';
import { register, test } from './support';

const viewports = {
  phone: { width: 390, height: 844 },
  'tablet-portrait': { width: 820, height: 1180 },
  'tablet-landscape': { width: 1180, height: 820 },
  desktop: { width: 1440, height: 900 },
};
const screens = {
  recipes: '/',
  plan: '/plan',
  settings: '/settings',
  household: '/settings/household',
  account: '/settings/account',
  'not-found': '/nope',
};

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
          await page.getByRole('button', { name: 'Person' }).click();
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
      });
    }
  }
}
