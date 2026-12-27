import type { AiUsageChange, AiUsageOverview, ServerInfo, ServerReport } from '@kirja/contracts';
import type { Page } from '@playwright/test';
import { expect, PASSWORD, register, test } from './support';

test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

async function signInAsAdmin(page: Page) {
  await page.goto('/');
  await page.getByLabel('E-Mail').fill('admin@example.com');
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  // The library got its name when the account was made, in English.
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
}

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
  await expect(page.getByRole('heading', { name: 'Gut lesbar?' })).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Dein Server' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Name des Servers' }).fill('Gartenweg');
  await page.getByRole('radio', { name: 'Niemand' }).click();
  await expect(page.getByRole('radio', { name: 'Niemand' })).toBeChecked();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Deine Küche' })).toBeVisible();
  expect(info).toMatchObject({ name: 'Gartenweg', registration: 'closed' });
  await next.click();
  await expect(page.getByRole('heading', { name: 'Soll Kirja dich erinnern?' })).toBeVisible();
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
  await signInAsAdmin(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Serververwaltung' }).click();
  await page.getByRole('button', { name: 'Name und neue Konten' }).click();
  await expect(page.getByRole('textbox', { name: 'Name des Servers' })).toHaveValue('Kirja');
  await expect(page.getByRole('radio', { name: 'Alle' })).toBeChecked();
});

test('an admin sees what AI costs and limits it', async ({ page }) => {
  const amount = {
    requests: 1,
    estimated: 0,
    inputTokens: 1_250_000,
    outputTokens: 40_000,
    cost: null as number | null,
    isComplete: false,
  };
  const usage: AiUsageOverview = {
    month: '2026-12',
    months: ['2026-12', '2026-11'],
    currency: 'USD',
    limits: { unit: 'cost', perPerson: null, server: null },
    total: { ...amount, requests: 12, estimated: 2 },
    tasks: [
      { task: 'import_photo', ...amount, requests: 8 },
      { task: 'enrich_ingredient', ...amount, requests: 4 },
    ],
    people: [
      { userId: 'a', name: 'Mia', ...amount, requests: 11 },
      { userId: null, name: '', ...amount },
    ],
    models: [{ model: 'example-large', ...amount, requests: 12, price: null, isInUse: true }],
  };
  await page.route('**/api/admin/server', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), ai: 'example-large' } });
  });
  await page.route('**/api/admin/ai-usage*', async (route) => {
    if (route.request().method() === 'PATCH') {
      const change = route.request().postDataJSON() as AiUsageChange;
      if (change.limits) usage.limits = change.limits;
      if (change.prices) {
        const price = change.prices.models['example-large']!;
        const cost = 1.25 * price.input + 0.04 * price.output;
        usage.currency = change.prices.currency;
        for (const part of [usage.total, ...usage.tasks, ...usage.people, ...usage.models]) {
          Object.assign(part, { cost, isComplete: true });
        }
        usage.models[0]!.price = price;
      }
    }
    await route.fulfill({ json: usage });
  });
  await page.goto('/');
  await page.getByLabel('E-Mail').fill('admin@example.com');
  await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox', { name: 'Suche' })).toBeVisible();
  await page.goto('/settings/server');
  await page.getByRole('button', { name: 'KI-Verbrauch und Limits' }).click();
  await expect(page.getByText('Dezember 2026')).toBeVisible();
  await expect(page.getByText('Preis fehlt').first()).toBeVisible();
  await expect(page.getByText('Rezepte aus Fotos')).toBeVisible();
  await expect(page.getByText('Gelöschte Konten')).toBeVisible();

  await page.getByLabel('Gelesen').fill('1,5');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await page.getByLabel('Geschrieben').fill('7,5');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/^2,18\s\$$/).first()).toBeVisible();

  const limit = page.getByLabel('Alle zusammen, in USD');
  await limit.fill('20');
  await limit.blur();
  await expect(page.getByText(/^2,18\s\$ von 20,00\s\$ in diesem Monat$/)).toBeVisible();
  expect(usage.limits).toEqual({ unit: 'cost', perPerson: null, server: 20 });
  await page.getByText('Dezember 2026').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/ai-usage-top.png' });
  await limit.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/ai-usage-limits.png' });
  await page.getByLabel('Geschrieben').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/ai-usage-prices.png' });

  await page.getByRole('radio', { name: 'Tokens' }).click();
  await expect(page.getByLabel('Jede Person, in Mio. Tokens')).toHaveValue('');
  expect(usage.limits).toEqual({ unit: 'tokens', perPerson: null, server: null });

  await page.goto('/settings/help');
  const creator = page.getByText(/^Kirja wurde von hydniz erstellt/);
  await creator.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Quellcode ansehen' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/about.png' });
});

test('an admin helps someone who forgot the password', async ({ page, browser }) => {
  const guest = await browser.newContext({ locale: 'de-DE' });
  const mia = await guest.newPage();
  await mia.goto('/');
  const email = await register(mia, 'Vergesslich');

  await signInAsAdmin(page);
  await page.goto('/settings/users');
  await page.getByRole('button', { name: 'Vergesslich' }).click();
  await page.getByRole('button', { name: 'Link für neues Passwort' }).click();
  const link = page.getByText(/\/password\//);
  await page.screenshot({ path: 'test-results/screens/password-link.png' });
  const address = new URL((await link.textContent())!);

  const phone = await browser.newContext({
    locale: 'de-DE',
    viewport: { width: 390, height: 844 },
  });
  const other = await phone.newPage();
  await other.goto(address.pathname);
  await other.getByLabel('Neues Passwort').fill('ein ganz anderes');
  await other.screenshot({ path: 'test-results/screens/password-new.png' });
  await other.getByRole('button', { name: 'Speichern' }).click();
  await expect(other.getByRole('heading', { name: 'Meine Rezepte' })).toBeVisible();

  // The link worked once, the old password no longer does.
  await other.goto(address.pathname);
  await other.getByLabel('Neues Passwort').fill('noch ein anderes');
  await other.getByRole('button', { name: 'Speichern' }).click();
  await expect(other.getByRole('alert')).toContainText('gilt nicht mehr');
  const answer = await page.request.post('/api/auth/login', {
    headers: { 'X-Kirja-Client': 'native' },
    data: { email, password: PASSWORD },
  });
  expect(answer.status()).toBe(401);
  await guest.close();
  await phone.close();
});

test('an admin sees how backups went and reads the report of a month', async ({ page }) => {
  await signInAsAdmin(page);
  const now = Date.now();
  await page.route('**/api/admin/server', async (route) => {
    const response = await route.fetch();
    const info = (await response.json()) as ServerInfo;
    const health = {
      ...info.health,
      lastBackupAt: now,
      nightly: { problem: 'copy', checkedAt: now, recipes: 132, photos: 240, copiedAt: null },
      aiWarnings: { server: 0.85, people: [{ name: 'Mia', share: 1.2 }] },
    };
    const json = { ...info, ai: 'example-large', health, newReport: '2026-11' };
    await route.fulfill({ response, json });
  });
  const report: ServerReport = {
    month: '2026-11',
    months: ['2026-12', '2026-11'],
    backups: 29,
    failedBackups: 1,
    problems: [{ kind: 'request', count: 2 }],
    freeBytes: 42 * 1024 ** 3,
    ai: { requests: 120, cost: 1.85, currency: 'EUR', isComplete: true },
  };
  await page.route('**/api/admin/report*', (route) => route.fulfill({ json: report }));
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Serververwaltung' })).toContainText('Backup');
  await page.goto('/settings/server');
  await page.getByRole('button', { name: /^Backup/ }).click();
  await expect(page.getByText('nicht am zweiten Ort')).toBeVisible();
  await expect(page.getByText('132 Rezepte')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/server-backup.png' });
  await page.goto('/settings/server/ai');
  await expect(page.getByText('Mia hat 100 Prozent')).toBeVisible();
  await page.goto('/settings/server/messages');
  await expect(page.getByText('./setup.sh messages')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/server-messages.png' });
  await page.goto('/settings/server');
  await page.getByRole('button', { name: 'Monatsbericht' }).click();
  await expect(page).toHaveURL(/report/);
  await expect(page.getByText('November 2026').last()).toBeVisible();
  await expect(page.getByText('1,85')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/server-report.png' });
});
