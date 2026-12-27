import { readFileSync } from 'node:fs';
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
  display: '/settings/display',
  cooking: '/settings/cooking',
  reminders: '/settings/reminders',
  household: '/settings/household',
  account: '/settings/account',
  'not-found': '/nope',
};

type Texts = { [key: string]: string | Texts };
const texts = Object.fromEntries(
  (['de', 'en'] as const).map((language) => [
    language,
    JSON.parse(readFileSync(`apps/app/src/i18n/${language}.json`, 'utf8')) as Texts,
  ]),
) as Record<'de' | 'en', Texts>;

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

/** Controls and pictures a screen reader would announce without a name. */
async function expectNames(page: Page, name: string) {
  const tree = await page.locator('body').ariaSnapshot();
  const nameless = tree
    .split('\n')
    .filter((line) =>
      /^\s*- (button|link|textbox|checkbox|radio|switch|combobox|slider)(:|$| \[)/.test(line),
    );
  expect.soft(nameless, name).toEqual([]);
  // What is inside a named picture is not announced on its own.
  const pictures = page.locator('img:not([alt], [role=img] *, [aria-hidden=true] *)');
  await expect.soft(pictures, name).toHaveCount(0);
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
            await expectNames(target, name);
            await target.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          };
          await page.goto('/');
          await page.getByRole('radio').first().waitFor();
          await capture('welcome');
          await register(page, language === 'de' ? 'Mia' : 'Emma', language);
          const next = page.getByRole('button', { name: language === 'de' ? 'Weiter' : 'Next' });
          await next.waitFor();
          await capture('setup-look');
          await next.click();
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
          await next.click();
          await capture('setup-reminders');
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
          test.setTimeout(240_000);
          const t = (key: string) =>
            key
              .split('.')
              .reduce<string | Texts>(
                (at, part) => (at as Texts)[part]!,
                texts[language],
              ) as string;
          const button = (name: string) => page.getByRole('button', { name, exact: true }).last();
          const press = (name: string) => button(name).click();
          const dialog = page.getByRole('dialog');
          const close = async () => {
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
          };
          const capture = async (name: string) => {
            await page.waitForLoadState('networkidle');
            await settled(page);
            await expectNames(page, name);
            await page.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          };
          const visit = async (url: string, name: string) => {
            await page.goto(url);
            await page.getByRole('heading').first().waitFor();
            await capture(name);
          };

          await page.goto('/');
          await page.getByLabel(t('account.email')).fill(`demo-${language}@example.com`);
          await page.getByLabel(t('account.password')).fill(PASSWORD);
          await press(t('account.signIn'));
          await press(t('recipes.title'));
          await dialog.getByRole('button', { name: new RegExp(`^${t('libraries.all')}`) }).click();
          await page.getByText('Korvapuusti').first().waitFor();
          await capture('recipes');
          await press(t('recipes.new'));
          await capture('new-menu');
          await close();
          await page.getByRole('button', { name: new RegExp(`^${t('filter.title')}`) }).click();
          await capture('filter');
          await close();

          await page.getByText('Korvapuusti').last().click();
          await page.getByRole('heading', { name: 'Korvapuusti' }).waitFor();
          await capture('recipe');
          const recipe = new URL(page.url()).pathname;
          await press(t('common.more'));
          await capture('recipe-menu');
          await close();
          await press(t('plan.add'));
          await capture('plan-recipe');
          await close();
          await visit(`${recipe}/versions`, 'versions');
          await visit(`${recipe}/photos`, 'photos');
          await visit(`${recipe}/log`, 'log');
          await visit(`${recipe}/edit`, 'editor');
          await visit(
            `${recipe}/translate?language=${language === 'de' ? 'en' : 'de'}`,
            'translate',
          );
          await visit(recipe.replace('recipe', 'cook'), 'cook-prepare');
          await press(t('cook.begin'));
          await capture('cook');

          for (const [name, url] of Object.entries({
            new: '/recipe/new',
            import: '/recipe/import',
            libraries: '/libraries',
            categories: '/categories',
            week: '/plan',
            history: '/plan/history',
            leftovers: '/plan/leftovers',
            shopping: '/shopping',
            store: '/shopping/store',
            pantry: '/pantry',
            'what-to-cook': '/pantry/cook',
            'pantry-photos': '/pantry/scan',
            catalog: '/settings/catalog',
            meal: '/meal',
          })) {
            await visit(url, name);
          }
          await page.goto('/pantry');
          await press(t('common.add'));
          await capture('pantry-new');
          await page.goto('/plan');
          await page.getByRole('heading').first().waitFor();
          await page.keyboard.press('t');
          await capture('timer');

          // The collection with one of its menus as a cook plan.
          await page.goto('/');
          await press(t('recipes.allRecipes'));
          await dialog.getByText('Kirja', { exact: true }).click();
          await page.getByRole('heading', { name: 'Kirja' }).waitFor();
          await capture('collection');
          await page.getByLabel(t('recipes.search')).fill('Tiramisu');
          await page
            .getByRole('link', { name: /Tiramis/ })
            .first()
            .click();
          await page.getByRole('heading', { name: /Tiramis/ }).waitFor();
          await capture('collection-recipe');
          await page.goto('/meal');
          await page.getByText(/^(Sonntagsessen|Traditional German Sunday)/).click();
          await dialog.waitFor({ state: 'hidden' });
          await capture('meal-dishes');
          await press(t('meal.create'));
          await capture('timeline');
        });

        test('captures the administration', async ({ page }) => {
          await page.goto('/');
          const t = texts[language] as { account: Record<string, string> };
          await page.getByLabel(t.account.email!).fill('admin@example.com');
          await page.getByLabel(t.account.password!).fill(PASSWORD);
          await page.getByRole('button', { name: t.account.signIn }).click();
          await page.getByRole('heading', { name: 'My recipes' }).waitFor();
          for (const name of ['server', 'users']) {
            await page.goto(`/settings/${name}`);
            await page.getByRole('heading').first().waitFor();
            await page.waitForLoadState('networkidle');
            await settled(page);
            await page.screenshot({
              path: `test-results/screens/${name}-${device}-${colorScheme}-${language}.png`,
            });
          }
        });
      });
    }
  }
}
