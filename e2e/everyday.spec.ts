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
  await page.getByLabel('Add to the list').fill('2 onions');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Flour', { exact: true })).toBeVisible();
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

  await page.goto('/settings');
  const reminder = page.getByRole('switch', { name: 'Remind me before something expires' });
  await reminder.click();
  await expect(reminder).toBeChecked();
  await reminder.scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue('08:00');
  await picture(page, 'reminders');
  await page.reload();
  await expect(reminder).toBeChecked();
});
