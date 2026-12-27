import { expect, PASSWORD, register, signUp, test } from './support';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

test('register, set up the kitchen, find everything again after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);
  await register(page, 'Mia');
  await expect(page.getByRole('heading', { name: 'Gut lesbar?' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('heading', { name: 'Deine Küche' })).toBeVisible();
  await page.getByLabel('Name des Haushalts').fill('Altbau');
  await page.getByRole('radio', { name: 'Umluft' }).click();
  await page.getByRole('button', { name: 'Person', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Oma');
  await page.getByRole('checkbox', { name: 'Vegetarisch' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('button', { name: /Oma.*Vegetarisch/ })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();

  await page.goto('/settings/cooking');
  await expect(page.getByRole('radio', { name: 'Umluft' })).toBeChecked();
  await page.goto('/settings');
  await page.getByRole('button', { name: /Altbau/ }).click();
  await expect(page.getByRole('button', { name: /Oma/ })).toBeVisible();
});

test('wrong password, then sign in on a second device and out again', async ({ page, browser }) => {
  const email = await signUp(page, 'Jo');
  const other = await browser.newContext({ locale: 'de-DE' });
  const second = await other.newPage();
  await second.goto('/');
  await second.getByLabel('E-Mail').fill(email);
  await second.getByLabel('Passwort').fill('not the password');
  await second.getByRole('button', { name: 'Anmelden' }).click();
  await expect(second.getByRole('alert')).toHaveText('E-Mail oder Passwort falsch.');
  await second.getByLabel('Passwort').fill(PASSWORD);
  await second.getByRole('button', { name: 'Anmelden' }).click();
  await expect(second.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();

  await second.goto('/settings/account');
  await second.getByRole('button', { name: 'Abmelden', exact: true }).click();
  await second.getByRole('dialog').getByRole('button', { name: 'Abmelden' }).click();
  await expect(second).toHaveURL(/\/welcome$/);
  await other.close();
});

test('an invited person joins by link and sees the changes of the other', async ({
  page,
  browser,
}) => {
  await signUp(page, 'Kim');
  await page.goto('/settings/household');
  await page.getByRole('button', { name: 'Einladen' }).click();
  const code = await page
    .getByRole('dialog')
    .getByText(/^\w{5}(-\w{5}){3}$/)
    .innerText();

  const other = await browser.newContext({ locale: 'de-DE' });
  const guest = await other.newPage();
  await guest.goto(`/invite/${code}`);
  await expect(guest.getByLabel('Einladungscode')).toHaveValue(code);
  await register(guest, 'Lou');
  await guest.getByRole('button', { name: 'Überspringen' }).click();
  await guest.getByRole('heading', { name: 'Meine Rezepte' }).waitFor();
  await guest.goto('/settings/household');
  await expect(guest.getByRole('button', { name: /Kim.*Verwaltung/ })).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Einladen' })).toBeHidden();

  await page.reload();
  await page.getByLabel('Name des Haushalts').fill('Kim und Lou');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Kim und Lou' })).toBeVisible();
  await expect(async () => {
    await guest.goto('/settings/connection');
    await guest.getByRole('button', { name: 'Synchronisieren' }).click();
    await guest.goto('/settings');
    await expect(guest.getByRole('button', { name: /Kim und Lou/ })).toBeVisible({
      timeout: 3000,
    });
  }).toPass();
  await other.close();
});

test('changes made offline are sent once the network is back', async ({ page, context }) => {
  await signUp(page, 'Off');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.getByRole('button', { name: /^Kochen/ }).click();
  await context.setOffline(true);
  await page.getByRole('radio', { name: 'Imperial' }).click();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('button', { name: /^Verbindung/ }).click();
  await expect(page.getByText('1 Änderung wartet').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Synchronisieren' }).click();
  await expect(page.getByText('Offline. Änderungen werden später synchronisiert.')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('1 Änderung wartet')).toBeHidden();
  await expect(page.getByText(/^Zuletzt \d{1,2}:\d\d$/)).toBeVisible();
});

test('a second tab asks before it takes over', async ({ page, context }) => {
  await signUp(page, 'Tab');
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByText('Kirja ist in einem anderen Tab offen')).toBeVisible();
  await second.getByRole('button', { name: 'Hier verwenden' }).click();
  await expect(second.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();
  await expect(page.getByText('Kirja ist in einem anderen Tab offen')).toBeVisible();
});

test('deleting the account needs the password and removes everything', async ({ page }) => {
  const email = await signUp(page, 'Del');
  await page.goto('/settings/account');
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Passwort').fill('not the password');
  await dialog.getByRole('button', { name: 'Löschen' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByLabel('Passwort').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Löschen' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});

test('an admin blocks an account and invites to the server', async ({ page, browser }) => {
  await signUp(page, 'Blocked');
  await page.goto('/settings/users');
  await expect(page.getByRole('heading', { name: 'Konten' })).toBeHidden();

  const other = await browser.newContext({ locale: 'de-DE' });
  const admin = await other.newPage();
  await admin.goto('/');
  await admin.getByLabel('E-Mail').fill('admin@example.com');
  await admin.getByLabel('Passwort').fill(PASSWORD);
  await admin.getByRole('button', { name: 'Anmelden' }).click();
  await admin.getByRole('heading', { name: 'My recipes' }).waitFor();
  await admin.goto('/settings/users');
  await admin.getByRole('button', { name: 'Blocked' }).first().click();
  await admin.getByRole('button', { name: 'Sperren' }).click();
  await expect(admin.getByRole('button', { name: /Blocked.*Gesperrt/ }).first()).toBeVisible();
  await admin.screenshot({ path: 'test-results/screens/users.png' });
  await admin.getByRole('button', { name: 'Einladen' }).click();
  await expect(admin.getByRole('button', { name: 'Link kopieren' })).toBeVisible();
  await other.close();

  await page.goto('/settings/connection');
  await page.getByRole('button', { name: 'Synchronisieren' }).click();
  await expect(page.getByText(/^Sitzung abgelaufen/).first()).toBeVisible();
});
