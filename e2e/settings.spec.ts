import { expect, signUp, test } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

test('every topic has its page, and a question mark explains a setting', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await page.goto('/settings');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: /^Cooking/ }).click();
  await expect(page).toHaveURL(/\/settings\/cooking$/);

  const help = page.getByRole('button', { name: 'Help with Units' });
  const text = page.getByText(/The recipes themselves stay as they are/);
  await expect(text).toBeHidden();
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  await expect(text).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/settings-help.png' });
  await help.click();
  await expect(text).toBeHidden();

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: /^Reminders/ }).click();
  await page.getByRole('switch', { name: 'Remind on the evening before' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Reminders.*1 on/ })).toBeVisible();
});

test('on wide screens the topics stay next to the open page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signUp(page, 'Cook', 'en');
  await page.goto('/settings');
  // The first page is open right away.
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeVisible();
  await page.getByRole('button', { name: /^Connection/ }).click();
  await expect(page.getByRole('button', { name: 'Sync now' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Connection/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeHidden();
});
