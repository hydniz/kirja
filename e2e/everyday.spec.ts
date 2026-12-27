import type { Page } from '@playwright/test';
import { expect, signUp, test, writePancakes } from './support';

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

test('sends the shopping list as text and on paper', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Add to shopping list').click();
  await expect(page.getByText('On the shopping list')).toBeVisible();
  await page.goto('/shopping');
  await expect(page.getByText('Flour', { exact: true })).toBeVisible();
  await page.getByLabel('Add to the list').fill('2 onions');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Onion', { exact: true })).toBeVisible();
  await button(page, 'Lists').click();
  await button(page, 'Send list').click();
  await button(page, 'Copy as text').click();
  await expect(button(page, 'Copied')).toBeVisible();
  await picture(page, 'list-send');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Shopping list\n\n/);
  expect(text).toContain('- 200 g Flour');
  expect(text).toContain('- 2 Onions');

  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await button(page, 'Print').click();
  await expect(page.locator('#print')).toBeAttached();
  await page.emulateMedia({ media: 'print' });
  await picture(page, 'list-print');
  await expect(page.locator('#print').getByText('300 ml')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#print')).toBeHidden();
});

test('shows the plan in a calendar and reminds of what expires', async ({ page, request }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'Plan').click();
  await page.getByRole('dialog').getByRole('button', { name: /^Plan/ }).last().click();
  await expect(page.getByText(/^Pancakes planned for/)).toBeVisible();
  await page.goto('/plan');
  await button(page, 'More').click();
  await button(page, 'In calendar').click();
  await picture(page, 'calendar-off');
  await button(page, 'Create link').click();
  const address = await page.getByText(/\/calendar\/.*\.ics$/).textContent();
  await page.waitForTimeout(500);
  await picture(page, 'calendar-on');
  await expect
    .poll(async () => (await request.get(address!)).text())
    .toMatch(/SUMMARY:\w+: Pancakes/);
  await button(page, 'End link').click();
  await expect(button(page, 'Create link')).toBeVisible();
  expect((await request.get(address!)).status()).toBe(404);
  await page.keyboard.press('Escape');

  await page.goto('/settings/reminders');
  const reminder = page.getByRole('switch', { name: 'Remind me before something expires' });
  await reminder.click();
  await expect(reminder).toBeChecked();
  await reminder.scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Time', { exact: true }).first()).toHaveValue('08:00');
  // The evening before is on from the start.
  await expect(page.getByLabel('Time', { exact: true }).last()).toHaveValue('18:30');
  await picture(page, 'reminders');
  await page.reload();
  await expect(reminder).toBeChecked();
});

/** The days of this week that are over are folded, on a Monday there are none. */
async function showPastDays(page: Page) {
  await expect(page.getByText(/^about \d+ kcal per person$/).first()).toBeVisible();
  const past = page.getByRole('button', { name: /^Mon\b.*dish/ });
  if (await past.isVisible()) await past.click();
}

test('counts the kcal of a day and says what the plan lacks, until turned off', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await page.goto('/plan');
  await button(page, 'Previous week').click();
  const plus = button(page, /^Dish for /);
  await expect(plus).toHaveCount(7);
  for (let day = 0; day < 7; day += 1) {
    await plus.nth(day).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('searchbox').fill('Pancakes');
    await dialog.getByText('Pancakes', { exact: true }).first().click();
    await expect(dialog.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  await expect(page.getByText(/^about \d+ kcal per person$/)).toHaveCount(7);
  await button(page, 'Next week').click();
  await button(page, 'More').click();
  await button(page, 'Copy week').click();
  await page
    .getByRole('dialog')
    .getByText(/Pancakes, Pancakes/)
    .click();
  await showPastDays(page);
  await expect(page.getByText(/^about \d+ kcal per person$/)).toHaveCount(7);
  await expect(page.getByText(/^Your planned dishes have had little .*fiber/)).toBeVisible();
  await page.waitForTimeout(500);
  await picture(page, 'nutrients-plan');
  await button(page, 'What helps').click();
  await expect(page.getByText(/^Good sources: Lentils/)).toBeVisible();
  await page.waitForTimeout(1500);
  await picture(page, 'nutrients-help');
  await page.keyboard.press('Escape');
  await button(page, 'Hide').click();
  await expect(page.getByText(/^Your planned dishes/)).toBeHidden();
  await page.reload();
  await showPastDays(page);
  await expect(page.getByText(/^about \d+ kcal per person$/)).toHaveCount(7);
  await expect(page.getByText(/^Your planned dishes/)).toBeHidden();

  await page.goto('/settings/reminders');
  const hints = page.getByRole('switch', { name: 'Tell me when nutrients are lacking' });
  await expect(hints).toBeChecked();
  await hints.click();
  await expect(hints).not.toBeChecked();
});
