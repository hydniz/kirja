import { test } from '@playwright/test';

const viewports = {
  phone: { width: 390, height: 844 },
  'tablet-portrait': { width: 820, height: 1180 },
  'tablet-landscape': { width: 1180, height: 820 },
  desktop: { width: 1440, height: 900 },
};
const screens = { recipes: '/', plan: '/plan', settings: '/settings', 'not-found': '/nope' };

for (const [device, viewport] of Object.entries(viewports)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const language of ['de', 'en']) {
      test.describe(`${device} ${colorScheme} ${language} @screens`, () => {
        test.use({ viewport, colorScheme, locale: language });
        test('captures every screen', async ({ page }) => {
          for (const [name, url] of Object.entries(screens)) {
            await page.goto(url);
            await page.getByRole('heading').first().waitFor();
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          }
        });
      });
    }
  }
}
