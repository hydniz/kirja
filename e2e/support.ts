import { randomInt } from 'node:crypto';
import { test as base, expect, type Page } from '@playwright/test';

export { expect };
export const PASSWORD = 'correct horse battery';

/** Every test comes from its own address, so that tests do not share rate limits. */
export const test = base.extend({
  extraHTTPHeaders: async ({ browserName: _browser }, use) => {
    const part = () => randomInt(1, 255);
    await use({ 'X-Forwarded-For': `10.${part()}.${part()}.${part()}` });
  },
});

export const newEmail = (name: string) => `${name}-${randomInt(1e9)}@example.com`.toLowerCase();

const texts = {
  de: { register: 'Registrieren', email: 'E-Mail', password: 'Passwort', create: 'Konto anlegen' },
  en: { register: 'Register', email: 'Email', password: 'Password', create: 'Create account' },
};

/** Registers on the current page and ends in the setup. */
export async function register(page: Page, name: string, language: 'de' | 'en' = 'de') {
  const t = texts[language];
  const email = newEmail(name.replace(/\W/g, ''));
  await page.getByRole('radio', { name: t.register }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel(t.email, { exact: true }).fill(email);
  await page.getByLabel(t.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: t.create }).click();
  return email;
}

/** A new person who skipped the setup and sees the start screen. */
export async function signUp(page: Page, name: string, language: 'de' | 'en' = 'de') {
  await page.goto('/');
  const email = await register(page, name, language);
  await page.getByRole('button', { name: language === 'de' ? 'Überspringen' : 'Skip' }).click();
  await page
    .getByRole('heading', { name: language === 'de' ? 'Meine Rezepte' : 'My recipes' })
    .waitFor();
  return email;
}

/** Collects everything that should not happen on any page. */
export function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('request', (request) => {
    const { hostname, protocol } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') problems.push(request.url());
  });
  return problems;
}
