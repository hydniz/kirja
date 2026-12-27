import { expect, PASSWORD, signUp, test } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

test('a page that needs the server says what is wrong and tries again', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'My recipes' }).waitFor();
  let isDown = true;
  await page.route('**/api/admin/users', (route) => (isDown ? route.abort() : route.fallback()));
  await page.goto('/settings/users');
  const problem = page.getByText('No connection to the server.');
  await expect(problem).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/failure-users.png' });
  isDown = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(problem).toBeHidden();
});

test('too many wrong passwords say how long to wait', async ({ page }) => {
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      status: 429,
      json: { code: 'rate_limited', message: 'Too many', details: { retryAfter: 290 } },
    }),
  );
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('cook@example.com');
  await page.getByLabel('Password', { exact: true }).fill('something long enough');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Too many attempts. Try again in 5 minutes.')).toBeVisible();
});

test('a refused change says what it was about and why', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await page.route('**/api/sync/push', async (route) => {
    const { mutations } = route.request().postDataJSON() as {
      mutations: { table: string; row: { id: string } }[];
    };
    await route.fulfill({
      json: {
        serverTime: Date.now(),
        results: mutations.map(({ row }) => ({
          id: row.id,
          status: 'rejected',
          code: 'forbidden',
          row: null,
        })),
      },
    });
  });
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('Rice');
  const refused = page.waitForResponse('**/api/sync/push');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await refused;
  // The device goes back to what the server has.
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Rice')).toBeHidden();
  await page.goto('/settings/connection');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('You are not allowed to do this.').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/failure-refused.png' });
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText(/The server refused/)).toBeHidden();
});

test('a page that crashes explains itself and can be opened again', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await page.evaluate(() => {
    const real = Intl.DateTimeFormat;
    const broken = function () {
      throw new Error('broken on purpose');
    } as unknown as typeof Intl.DateTimeFormat;
    Object.assign(window, {
      repair: () => Object.assign(Intl, { DateTimeFormat: real }),
    });
    Object.assign(Intl, { DateTimeFormat: broken });
    Date.prototype.toLocaleDateString = broken as unknown as Date['toLocaleDateString'];
  });
  await page.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText('This page crashed')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/failure-crash.png' });
  await page.evaluate(() => (window as unknown as { repair: () => void }).repair());
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('This page crashed')).toBeHidden();
});
