import path from 'node:path';
import { serve } from '@hono/node-server';
import { Device } from '../../app/test/device';
import { seedDemo } from '../../../scripts/demo/seed';
import { importCollections } from '../src/collection/import';
import { DiskStorage } from '../src/media/storage';
import { createTestServer, PASSWORD, TestDevice } from './support';

/** The real server with a database in memory, for browser tests. Nothing is kept. */
const ai = Object.entries(process.env).filter(([name]) => name.startsWith('AI_'));
const { app, db, mediaRoot } = await createTestServer({
  // Off unless someone starts it with a provider of their own.
  ...(Object.fromEntries(ai) as Record<string, string>),
  WEB_ROOT: process.env.WEB_ROOT!,
  // Tests pretend to come from different addresses, otherwise they share one rate limit.
  TRUST_PROXY: 'true',
});
await importCollections(db, new DiskStorage(mediaRoot), [
  path.join(import.meta.dirname, '../../../collection'),
]);
// The first account becomes admin. Tests that need one sign in with it.
await new TestDevice(app, 'Alex').register({ email: 'admin@example.com' });
// Screenshots show a kitchen that is in use, once in each language.
for (const [locale, displayName] of [
  ['de', 'Mia'],
  ['en', 'Emma'],
] as const) {
  const email = `demo-${locale}@example.com`;
  const device = await Device.register(app, { email, password: PASSWORD, displayName, locale });
  await seedDemo(device, locale);
}
serve({ fetch: app.fetch, port: Number(process.env.PORT) });
