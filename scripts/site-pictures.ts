import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { bun, dish } from './demo/pictures';
import { root } from './lib';

/**
 * Takes the pictures for the website in site/ from a running server with the demo content, and
 * draws the dishes around them. Start a fresh server first, because the pictures change the demo:
 *
 *   PORT=4191 WEB_ROOT=apps/app/dist npx tsx --tsconfig apps/app/tsconfig.json \
 *     apps/server/test/e2e-server.ts
 *   pnpm site:pictures
 *
 * The buttons for AI only show up when the server was started with values for AI_PROVIDER and the
 * others from .env.example. Nothing is sent to the provider.
 */
const base = process.env.KIRJA_URL ?? 'http://localhost:4191';
const support = readFileSync(path.join(root, 'apps/server/test/support.ts'), 'utf8');
const password = /PASSWORD = '(.+)'/.exec(support)![1]!;
const folder = path.join(root, 'site/images');
const size = { width: 390, height: 844 };

/** Where the finger is on the way to the next picture, in percent of the screen. */
const taps: Record<string, [number, number]> = {};

async function takeAll(page: Page, language: 'de' | 'en') {
  const t = <T>(de: T, en: T) => (language === 'de' ? de : en);
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name }).filter({ visible: true });
  const dialog = page.getByRole('dialog');
  const open = async (to: string) => {
    await page.goto(`${base}/${to}`);
    await page.waitForTimeout(1500);
  };
  const shot = async (name: string) => {
    await page.waitForTimeout(700);
    await sharp(await page.screenshot())
      .resize({ width: 600 })
      .webp({ quality: 82 })
      .toFile(path.join(folder, `${name}-${language}.webp`));
  };
  const tap = async (name: string, target: Locator, click = true) => {
    const box = (await target.boundingBox())!;
    const percent = (value: number, of: number) => Math.round((value / of) * 1000) / 10;
    taps[`${name}-${language}`] = [
      percent(box.x + box.width / 2, size.width),
      percent(box.y + box.height / 2, size.height),
    ];
    if (click) await target.click();
  };
  const openRecipe = async (title: string | RegExp) => {
    await page.getByRole('link', { name: title }).last().click();
    await page.waitForTimeout(1000);
    return /recipe\/([^?/]+)/.exec(page.url())![1]!;
  };

  await page.goto(base);
  await page.evaluate(() => localStorage.setItem('tips', 'off'));
  await page.reload();
  await page.getByRole('textbox').first().fill(`demo-${language}@example.com`);
  await page.locator('input[type=password]').fill(password);
  await button(t('Anmelden', 'Sign in')).click();
  await page.getByRole('link', { name: t('Einkauf', 'Shopping') }).waitFor();
  await page.waitForTimeout(3000);

  await shot('collect-1');
  await tap('collect-1', button(t(/^Neu$/, /^New$/)).first());
  await shot('collect-2');
  await tap('collect-2', dialog.getByText(t('Rezept aus Foto', 'Recipe from photo')), false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const pasta = await openRecipe(t('Zitronenpasta mit Erbsen', 'Lemon pasta with peas'));
  await shot('recipe');
  await tap('recipe', button(t(/^Kochen$/, /^Cook$/)).first(), false);
  const curry = await (await open(''), openRecipe(t(/Kichererbsen-Curry/, /Chickpea curry/)));
  const salad = await (await open(''), openRecipe('Fattoush'));

  await open('plan');
  await button(t('Nächste Woche', 'Next week')).click();
  await shot('plan-1');
  // The Tuesday, which is still free.
  await tap('plan-1', button(t(/^Gericht für/, /^Dish for/)).nth(1));
  await page.waitForTimeout(500);
  await dialog.getByRole('searchbox').fill('Fatt');
  await shot('plan-2');
  await tap('plan-2', dialog.getByText('Fattoush').first());
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await shot('plan-3');

  await open('shopping');
  await shot('shop-1');
  await tap('shop-1', page.getByRole('checkbox').nth(0));
  await shot('shop-2');
  await tap('shop-2', page.getByRole('checkbox').nth(1));
  await shot('shop-3');
  await open('pantry');
  await shot('pantry');
  await open('settings/ai');
  await shot('ai');

  await open(`recipe/${pasta}/log`);
  await shot('log-1');
  await tap('log-1', button(t('5 Sterne', '5 stars')).first());
  await page.getByRole('textbox').first().fill(t('Mehr Zitrone', 'More lemon'));
  await shot('log-2');
  await tap('log-2', button(t('Speichern', 'Save')).first());
  await page.waitForTimeout(1500);
  await open('plan/history');
  await shot('log-3');

  await open('');
  await button(t('Meine Rezepte', 'My recipes')).first().click();
  await dialog.getByText(t('Backen', 'Baking')).click();
  await page.waitForTimeout(500);
  const buns = await openRecipe('Korvapuusti');
  await open(`recipe/${buns}/versions`);
  await shot('versions');

  // Both leave something on other pages, so they come last.
  await open(`cook/${pasta}`);
  await shot('cook-1');
  await tap('cook-1', button(t(/^Los$/, /^Start$/)).first());
  await shot('cook-2');
  await tap('cook-2', button(/9:00/).first());
  await page.waitForTimeout(1500);
  await shot('cook-3');
  await button(t('Timer beenden', 'Stop timer')).last().click();
  await page.waitForTimeout(700);
  await open(`meal?recipes=${[pasta, curry, salad].join()}`);
  await button(t(/^Planen$/, /^Plan$/))
    .last()
    .click();
  await page.waitForTimeout(1500);
  await shot('meal');
}

/** The dishes on the table of the start page, without a background. */
function drawDishes() {
  const write = (name: string, box: string, content: string) =>
    writeFileSync(
      path.join(folder, `${name}.svg`),
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#2b1d10" flood-opacity=".28"/></filter></defs>${content.replace(/(\d+\.\d)\d+/g, '$1').replace(/\n\s*/g, '')}</svg>\n`,
    );
  write(
    'pasta',
    '290 90 1020 1040',
    dish('#f6f1e8', '#f0dd9a', 7, [
      { color: '#f3d479', count: 90, size: 46, shape: 'stick' },
      { color: '#7fa648', count: 46, size: 20 },
      { color: '#fff6cf', count: 26, size: 12, shape: 'stick' },
    ]),
  );
  write(
    'soup',
    '290 90 1020 1040',
    dish('#43606a', '#d9772f', 3, [
      { color: '#b7452b', count: 34, size: 9 },
      { color: '#5d8446', count: 14, size: 24, shape: 'leaf' },
    ]),
  );
  write('bun', '0 0 500 480', bun(250, 230, 210, 0.6));
}

mkdirSync(folder, { recursive: true });
drawDishes();
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
for (const language of ['de', 'en'] as const) {
  const page = await browser.newPage({
    locale: language === 'de' ? 'de-DE' : 'en-GB',
    viewport: size,
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(10_000);
  await takeAll(page, language);
  await page.close();
}
await browser.close();
console.log(taps);
