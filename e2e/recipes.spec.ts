import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, PASSWORD, signUp, test, watchForProblems, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
/** Text on the screen. The page for printing repeats much of it out of sight. */
const shown = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).filter({ visible: true });
const sheet = (page: Page) => page.getByRole('dialog');
const back = (page: Page) => button(page, 'Back').last().click();

test('writes a recipe from pasted text and scales it', async ({ page }) => {
  const problems = watchForProblems(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await expect(shown(page, '200 g')).toBeVisible();
  await expect(shown(page, 'Topping')).toBeVisible();
  await button(page, 'Increase amount').click();
  await expect(shown(page, '250 g')).toBeVisible();
  await expect(shown(page, '5 servings')).toBeVisible();
  // Units are a setting, the recipe page follows it.
  await back(page);
  await expect(page.getByRole('heading', { name: 'My recipes' })).toBeVisible();
  await page.goto('/settings/cooking');
  await page.getByRole('radio', { name: 'Imperial' }).click();
  await page.waitForTimeout(500);
  await page.goto('/');
  await page.getByText('Pancakes').first().click();
  await expect(shown(page, '250 g')).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
  await expect(page.getByText('Let rest for').filter({ visible: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test('keeps every change as a version and compares them', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Edit').click();
  await page.getByLabel('Ingredient 2', { exact: true }).fill('350 ml milk');
  await button(page, 'Save').click();
  await expect(sheet(page).getByText('350 ml')).toBeVisible();
  await sheet(page).getByLabel('Note on the change').fill('Batter was too thick');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('checkbox', { name: '350 ml milk' })).toBeVisible();

  await button(page, /Version 2/).click();
  await expect(page.getByText('Batter was too thick')).toBeVisible();
  await button(page, 'Compare').click();
  await expect(page.getByText('300 ml').last()).toBeVisible();
  await back(page);

  // The first version can be the best one again.
  await page.getByText('Version 1', { exact: true }).click();
  await button(page, 'Mark as best').click();
  await expect(shown(page, '300 ml')).toBeVisible();
  await expect(button(page, 'Mark as best')).toBeHidden();
});

test('asks before changes get lost', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Edit').click();
  await page.getByLabel('Title').fill('Crepes');
  await back(page);
  await expect(sheet(page).getByText('Discard changes')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('Crepes');
  await back(page);
  await sheet(page).getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
});

test('edits rows with the keyboard alone', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Edit').click();
  const line = (number: number) => page.getByLabel(`Ingredient ${number}`, { exact: true });
  await line(2).press('End');
  await line(2).press('Enter');
  await expect(line(3)).toBeFocused();
  await page.keyboard.type('1 pinch salt');
  await expect(line(3)).toHaveValue('1 pinch salt');
  // On a phone only the row that is edited has buttons.
  await expect(button(page, /^Move$/)).toHaveCount(1);
  await button(page, /^Move$/).press('ArrowUp');
  await expect(line(2)).toHaveValue('1 pinch salt');
  await line(2).fill('');
  await line(2).press('Backspace');
  await expect(line(2)).toHaveValue('300 ml milk');
});

test('drags a row to another place', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Edit').click();
  await page.getByLabel('Ingredient 1', { exact: true }).click();
  const handle = (await page
    .getByRole('button', { name: 'Move', exact: true })
    .first()
    .boundingBox())!;
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 4 });
  await page.mouse.move(x, y + 92, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Ingredient 3', { exact: true })).toHaveValue('200 g wheat flour');
  await expect(page.getByLabel('Ingredient 1', { exact: true })).toHaveValue('300 ml milk');
});

test('branches off a variant and warns when it breaks its promise', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await button(page, 'New variant').click();
  await sheet(page).getByRole('checkbox', { name: 'Vegan' }).click();
  await sheet(page).getByRole('button', { name: 'Add' }).click();
  // Only the milk is replaced, the eggs stay.
  await page.getByLabel('Ingredient 2', { exact: true }).fill('300 ml oat drink');
  await button(page, 'Save').click();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('radio', { name: 'Vegan' })).toBeChecked();
  await expect(shown(page, 'oat drink')).toBeVisible();
  await expect(button(page, 'Vegan eggs')).toBeVisible();
  await page.getByRole('radio', { name: 'Original' }).click();
  await expect(shown(page, 'oat drink')).toBeHidden();
});

test('translates a recipe and shows it in the language of the reader', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await button(page, 'Translate').click();
  await sheet(page).getByText('German', { exact: true }).click();
  await page.getByLabel('Title').fill('Pfannkuchen');
  await button(page, 'Save').click();
  // The page speaks the language of the recipe, which is German now.
  await expect(page.getByRole('heading', { name: 'Pfannkuchen' })).toBeVisible();
  await expect(page.getByText('Übersetzung unvollständig')).toBeVisible();
  await page.getByRole('radio', { name: 'Englisch' }).click();
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
});

test('sorts recipes into libraries and categories, finds and deletes them', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await back(page);
  await button(page, 'My recipes').click();
  await sheet(page).getByRole('button', { name: 'New library' }).click();
  await sheet(page).getByLabel('Name').fill('Sunday');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Sunday' })).toBeVisible();
  await expect(page.getByText('This library is empty.')).toBeVisible();
  await button(page, 'Sunday').click();
  await sheet(page).getByText('My recipes').click();

  await button(page, 'Select').click();
  await page.getByText('Pancakes').click();
  await button(page, 'Move').click();
  await sheet(page).getByText('Sunday').click();
  await expect(page.getByText('Pancakes')).toBeHidden();
  await button(page, 'My recipes').click();
  await sheet(page).getByText('Sunday').click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByText('Pancakes')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search' }).fill('milk');
  await expect(page.getByText('Pancakes')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search' }).fill('salmon');
  await expect(page.getByText('Nothing found.')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search' }).fill('');

  await page.getByText('Pancakes').click();
  await button(page, 'More').click();
  await button(page, 'Delete').click();
  await sheet(page).getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Pancakes')).toBeHidden();
});

test('tells working from waiting time and finds recipes by where they come from', async ({
  page,
}) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Edit').click();
  await page.getByLabel('Active', { exact: true }).fill('15');
  await page.getByLabel('Source', { exact: true }).fill('Grandma');
  await button(page, 'Save').click();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  // The rest of the batter is waiting time, frying is work.
  await expect(shown(page, 'Hands-on 15 min')).toBeVisible();
  await expect(shown(page, 'Waiting 10 min')).toBeVisible();
  await expect(shown(page, '25 min')).toBeVisible();

  await page.getByText('From Grandma').click();
  await expect(button(page, 'Filter, 1 active')).toBeVisible();
  await expect(page.getByText('1 result').filter({ visible: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Pancakes/ }).filter({ visible: true }),
  ).toBeVisible();
});

test('swipes a recipe into the archive and back', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await back(page);
  const row = page.getByRole('link', { name: /Pancakes/ });
  const swipe = async () => {
    const box = (await row.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width - 20, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 240, y, { steps: 12 });
    await page.mouse.up();
  };
  await swipe();
  await button(page, 'Archive').click();
  await expect(page.getByText('Pancakes archived')).toBeVisible();
  await expect(row).toBeHidden();
  await button(page, 'Undo').click();
  await expect(row).toBeVisible();

  await swipe();
  await button(page, 'Archive').click();
  await expect(row).toBeHidden();
  await page.getByRole('button', { name: 'My recipes', exact: true }).click();
  await sheet(page).getByText('Archive', { exact: true }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(row).toBeVisible();
  await swipe();
  await button(page, 'Restore').click();
  await expect(page.getByText('Pancakes restored')).toBeVisible();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await sheet(page).getByText('My recipes').click();
  await expect(row).toBeVisible();
});

test('reads the collection and edits a recipe of it as an own copy', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await button(page, 'My recipes').click();
  await sheet(page).getByText('Kirja').click();
  // The list is long, a tap while it still scrolls only stops it.
  await page.getByRole('searchbox', { name: 'Search' }).fill('Shakshuka');
  await expect(page.getByText('1 result')).toBeVisible();
  await page.getByText('Shakshuka').click();
  await expect(page.getByRole('heading', { name: 'Shakshuka' })).toBeVisible();
  await expect(page.getByText('AI', { exact: true }).last()).toBeVisible();
  await expect(shown(page, '4 servings')).toBeVisible();

  // The dialog that chose the library may still be on its way out, it has such a button too.
  await expect(sheet(page)).toHaveCount(0);
  await button(page, 'Edit').click();
  await page.getByLabel('Amount', { exact: true }).first().fill('2');
  await button(page, 'Save').click();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(shown(page, '2 servings')).toBeVisible();
  await button(page, /Version 2/).click();
  await expect(page.getByText('Version 1', { exact: true })).toBeVisible();
  await back(page);

  // The copy is in the own library, the collection stays as it was.
  await back(page);
  await page.getByRole('button', { name: 'Kirja', exact: true }).click();
  await sheet(page).getByText('My recipes').click();
  await expect(page.getByText('Shakshuka')).toBeVisible();
  await page.getByRole('button', { name: 'My recipes', exact: true }).click();
  await sheet(page).getByText('Kirja').click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('Shakshuka');
  await expect(page.getByText('1 result')).toBeVisible();
  await page.getByText('Shakshuka').click();
  await expect(shown(page, '4 servings')).toBeVisible();
});

test('a new variant is written in the language the recipe was read in', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await button(page, 'My recipes').click();
  await sheet(page).getByText('Kirja').click();
  // Written in Finnish, with translations into German and English.
  await page.getByRole('searchbox', { name: 'Search' }).fill('Korvapuusti');
  await page.getByText('Korvapuusti').click();
  await button(page, 'More').click();
  await sheet(page).getByText('New variant').click();
  await sheet(page).getByLabel('Name', { exact: true }).fill('With almonds');
  await sheet(page).getByRole('button', { name: 'Add' }).click();
  await expect(page.getByLabel('Step 1', { exact: true })).toHaveValue(/yeast/i);
});

test('photos appear on the second device of a person', async ({ page, browser }) => {
  const email = await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await button(page, 'Photos').click();
  const color = { r: 200, g: 120, b: 40 };
  const buffer = await sharp({
    create: { width: 900, height: 700, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
  // The second device only sees the photo once the first one has uploaded it.
  const uploaded = page.waitForResponse(
    (response) => response.url().endsWith('/api/media') && response.request().method() === 'POST',
  );
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose').click();
  await (await chooser).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByLabel('Caption')).toBeVisible();
  await page.getByLabel('Caption').fill('First try');
  await page.getByLabel('Caption').blur();
  await back(page);
  await expect(button(page, /Photo 1 of 1/)).toBeVisible();
  expect((await uploaded).ok()).toBe(true);

  const other = await browser.newContext({ locale: 'en-GB' });
  const second = await other.newPage();
  await second.goto('/');
  await second.getByLabel('Email').fill(email);
  await second.getByLabel('Password').fill(PASSWORD);
  await second.getByRole('button', { name: 'Sign in' }).click();
  await second.getByText('Pancakes').first().click();
  const image = button(second, /Photo 1 of 1/)
    .locator('img')
    .first();
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(300);
  await other.close();
});

test('works offline and catches up later', async ({ page, context }) => {
  await signUp(page, 'Cook', 'en');
  await context.setOffline(true);
  await writePancakes(page);
  await back(page);
  await button(page, 'Settings').click();
  await button(page, /^Connection/).click();
  await expect(page.getByText(/changes? waiting/).last()).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/changes? waiting/)).toBeHidden();
  await page.reload();
  await page.goto('/');
  await expect(page.getByText('Pancakes')).toBeVisible();
});

test('prints the recipe alone', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#print h1')).toHaveText('Pancakes');
  await expect(page.locator('#print li').first()).toBeVisible();
  await expect(button(page, 'More')).toBeHidden();
});

test.describe('with a keyboard', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('slash searches, n starts a recipe, list and recipe stand side by side', async ({
    page,
  }) => {
    await signUp(page, 'Cook', 'en');
    await writePancakes(page);
    await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible();
    await page.keyboard.press('/');
    await expect(page.getByRole('searchbox', { name: 'Search' })).toBeFocused();
    await page.keyboard.type('nn');
    await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('nn');
    await page.getByRole('searchbox', { name: 'Search' }).fill('');
    await page.getByRole('searchbox', { name: 'Search' }).blur();
    await page.keyboard.press('n');
    await expect(page.getByLabel('Title')).toBeFocused();
    await expect(page.getByLabel('Title')).toHaveValue('');
  });
});

test('shares a page that needs no account, until the link ends', async ({ page, browser }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await sheet(page).getByText('Public link').click();
  await button(page, 'Create link').click();
  const address = await sheet(page)
    .getByText(/\/share\//)
    .innerText();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/share-link.png' });

  const context = await browser.newContext({
    locale: 'de-DE',
    viewport: { width: 390, height: 844 },
  });
  const guest = await context.newPage();
  const problems = watchForProblems(guest);
  await guest.goto(address);
  await expect(guest.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
  await expect(guest.getByText('200 g')).toBeVisible();
  await guest.evaluate(() => document.fonts.ready);
  await guest.screenshot({ path: 'test-results/screens/shared-page.png', fullPage: true });
  expect(problems).toEqual([]);

  await button(page, 'End link').click();
  await expect(button(page, 'Create link')).toBeVisible();
  expect((await guest.reload())!.status()).toBe(404);
  await context.close();
});
