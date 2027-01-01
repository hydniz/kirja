import { expect, signUp, test } from './support';

test.use({ locale: 'de-DE', viewport: { width: 1180, height: 900 } });

test('a key reads what was chosen for it and nothing else', async ({ page, request }) => {
  await signUp(page, 'Key');
  await page.goto('/settings');
  await page.getByRole('button', { name: /^API-Schlüssel/ }).click();
  await page.getByRole('button', { name: 'Neuer Schlüssel' }).click();

  // Says what is missing instead of doing nothing.
  await page.getByRole('button', { name: 'Schlüssel anlegen' }).click();
  await expect(page.getByText('Gib dem Schlüssel einen Namen.')).toBeVisible();
  await expect(page.getByText('Wähl mindestens eins aus.')).toBeVisible();

  await page.getByLabel('Name', { exact: true }).fill('Küchendisplay');
  await page.getByRole('checkbox', { name: /^Rezepte:/ }).click();
  await page.getByRole('checkbox', { name: /^Essensplan:/ }).click();
  await page.getByRole('radio', { name: 'Ausgewählte' }).click();
  await page.getByRole('checkbox', { name: /^Meine Rezepte/ }).click();
  await page.getByRole('radio', { name: 'In 90 Tagen' }).click();
  await page.getByRole('textbox', { name: 'Erlaubte IP-Adressen' }).fill('irgendwo');
  await page.setViewportSize({ width: 1180, height: 1900 });
  await page.screenshot({ path: 'test-results/screens/api-key-form.png' });
  await page.getByRole('button', { name: 'Schlüssel anlegen' }).click();
  await expect(page.getByText('irgendwo ist keine IP-Adresse.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Erlaubte IP-Adressen' }).fill('');
  await page.getByRole('button', { name: 'Schlüssel anlegen' }).click();

  const secret = await page.getByText(/^kirja_[\w-]{43}$/).innerText();
  await page.screenshot({ path: 'test-results/screens/api-key-secret.png' });
  const ask = (path: string, key = secret) =>
    request.get(`/api/v1/${path}`, { headers: { Authorization: `Bearer ${key}` } });
  expect((await (await ask('libraries')).json()).data).toMatchObject([{ kind: 'personal' }]);
  expect((await ask('meal-plan')).status()).toBe(200);
  expect((await ask('pantry')).status()).toBe(403);

  await page.getByRole('button', { name: 'Fertig' }).click();
  const row = page.getByRole('button', { name: /^Küchendisplay/ });
  await expect(row).toContainText('Rezepte, Essensplan');
  await expect(row).toContainText('Zuletzt heute');
  await page.screenshot({ path: 'test-results/screens/api-keys.png' });

  await row.click();
  await page.getByRole('checkbox', { name: /^Vorrat:/ }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(row).toContainText('Vorrat');
  expect((await ask('pantry')).status()).toBe(200);

  await row.click();
  await page.getByRole('button', { name: 'Anhalten' }).click();
  await expect(page.getByRole('button', { name: 'Fortsetzen' })).toBeVisible();
  expect((await ask('pantry')).status()).toBe(401);
  await page.getByRole('button', { name: 'Fortsetzen' }).click();
  await expect(page.getByRole('button', { name: 'Anhalten' })).toBeVisible();

  await page.getByRole('button', { name: 'Ersetzen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
  const next = await page.getByText(/^kirja_[\w-]{43}$/).innerText();
  expect(next).not.toBe(secret);
  expect((await ask('pantry')).status()).toBe(401);
  expect((await ask('pantry', next)).status()).toBe(200);
  await page.getByRole('button', { name: 'Fertig' }).click();

  await row.click();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(row).toBeHidden();
  expect((await ask('pantry', next)).status()).toBe(401);
});

test('the documentation is part of the server and fits on a phone', async ({ page }) => {
  await page.goto('/api/docs?lang=de');
  await expect(page.getByRole('heading', { name: 'Erster Aufruf' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/api-docs.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Essensplan', exact: true }).click();
  await expect(page.getByText('GET /api/v1/meal-plan')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/api-docs-phone.png' });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'First call' })).toBeVisible();
});
