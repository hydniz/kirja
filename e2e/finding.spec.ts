import type { Page } from '@playwright/test';
import { expect, signUp, test, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 }, hasTouch: true });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png` });

test('saves a recipe, finds it again, organizes several and sorts by kcal', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await button(page, 'More').click();
  await button(page, 'Save for later').click();
  await button(page, 'More').click();
  await expect(button(page, 'Saved')).toHaveAttribute('aria-selected', 'true');
  await picture(page, 'recipe-saved');
  await page.keyboard.press('Escape');
  await button(page, 'Back').click();

  // A saved recipe is found from every library.
  await button(page, 'My recipes').click();
  await page.getByRole('dialog').getByText('Kirja', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Saved' }).click();
  await expect(page.getByText('1 result')).toBeVisible();
  await expect(page.getByRole('link', { name: /Pancakes/ })).toBeVisible();
  await picture(page, 'list-saved');
  await page.getByRole('checkbox', { name: 'All', exact: true }).click();

  await button(page, 'Filter').click();
  await page.getByRole('combobox', { name: 'Sort' }).or(button(page, /^Sort/)).first().click();
  await picture(page, 'sort-choice');
  await page.getByRole('option', { name: 'Calories, fewest first' }).click();
  await button(page, /^\d+ recipes$/).click();
  await expect(page.getByText(/^\d+ kcal per serving$/).first()).toBeVisible();
  await picture(page, 'list-kcal');

  await button(page, 'Kirja').click();
  await page.getByRole('dialog').getByText('My recipes').click();
  await button(page, 'Select').click();
  await page.getByText('Pancakes').click();
  await picture(page, 'select-bar');
  await button(page, 'Organize').click();
  const sheet = page.getByRole('dialog', { name: 'Organize 1 recipe' });
  await sheet.getByRole('checkbox', { name: 'Dessert' }).click();
  await sheet.getByLabel('New tag').fill('Sunday');
  await sheet.getByRole('button', { name: 'Add' }).click();
  await expect(sheet.getByRole('checkbox', { name: 'Sunday' })).toBeChecked();
  await picture(page, 'organize');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('1 recipe organized.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Dessert' })).toBeVisible();
  await button(page, 'Undo').click();
  await expect(page.getByRole('checkbox', { name: 'Dessert' })).toBeHidden();
});
