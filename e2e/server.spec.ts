import type { ServerInfo } from '@kirja/contracts';
import { expect, PASSWORD, register, test } from './support';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

test('the first admin is led through the server', async ({ page }) => {
  // Someone else is admin of the test server already, so both answers are adjusted on the way.
  const info: ServerInfo = {
    name: 'Kirja',
    registration: 'invite',
    checkUpdates: false,
    version: '1.0.0',
    publicUrl: 'https://kirja.example.com',
    ai: null,
    canCheckUpdates: true,
    update: null,
  };
  await page.route('**/api/auth/register', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { user: object };
    await route.fulfill({ response, json: { ...body, user: { ...body.user, isAdmin: true } } });
  });
  await page.route('**/api/admin/server', async (route) => {
    if (route.request().method() === 'PATCH') Object.assign(info, route.request().postDataJSON());
    await route.fulfill({ json: info });
  });
  await page.goto('/');
  await register(page, 'Robin');

  const next = page.getByRole('button', { name: 'Weiter' });
  await expect(page.getByRole('heading', { name: 'Dein Server' })).toBeVisible();
  await page.getByLabel('Name des Servers').fill('Gartenweg');
  await page.getByRole('radio', { name: 'Niemand' }).click();
  await expect(page.getByRole('radio', { name: 'Niemand' })).toBeChecked();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Deine Küche' })).toBeVisible();
  expect(info).toMatchObject({ name: 'Gartenweg', registration: 'closed' });
  await next.click();
  await expect(page.getByRole('img', { name: 'Handy verbinden' })).toBeVisible();
  await page.getByRole('button', { name: 'Einladen' }).click();
  await expect(page.getByRole('img', { name: 'Einladung' })).toBeVisible();
  await next.click();
  await expect(page.getByText('./setup.sh ai')).toBeVisible();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
});

test('an admin finds the settings of the server', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('E-Mail').fill('admin@example.com');
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  // The library got its name when the account was made, in English.
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Serververwaltung' }).click();
  await expect(page.getByLabel('Name des Servers')).toHaveValue('Kirja');
  await expect(page.getByRole('radio', { name: 'Alle' })).toBeChecked();
});
