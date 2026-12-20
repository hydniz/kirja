import { randomBytes } from 'node:crypto';
import { Device } from '../apps/app/test/device';
import { seedDemo } from './demo/seed';

/**
 * Fills a running server with a demo account, for development and screenshots. Everything goes
 * through the public API, the same way a phone would send it.
 */
const base = (process.env.KIRJA_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const email = process.env.DEMO_EMAIL ?? 'demo@example.com';
const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString('base64url');
const locale = process.env.DEMO_LANGUAGE === 'en' ? 'en' : 'de';

const device = await Device.register(
  { request: (path, init) => fetch(new URL(path, base), init) },
  { email, password, displayName: 'Mia', locale },
);
await seedDemo(device, locale);
console.log(`Server    ${base}\nEmail     ${email}\nPassword  ${password}`);
