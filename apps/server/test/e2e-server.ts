import path from 'node:path';
import { serve } from '@hono/node-server';
import { api } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { Device } from '../../app/test/device';
import { tables } from '../../app/src/data/tables';
import { wishFor } from '../../app/src/features/plan/wishes';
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
  await addMember(device, locale);
}

/** Someone who shares the kitchen and has wishes. */
async function addMember(owner: Device, locale: 'de' | 'en') {
  await owner.settle();
  const [library] = await owner.db.orm
    .select()
    .from(tables.libraries)
    .where(eq(tables.libraries.kind, 'household'));
  const householdId = library!.householdId!;
  const { code } = await owner.api.call(api.createInvite, { body: { householdId } });
  const member = await Device.register(app, {
    email: `member-${locale}@example.com`,
    password: PASSWORD,
    displayName: 'Noah',
    locale,
    inviteCode: code,
  });
  await member.settle();
  const shared = await member.db.orm
    .select()
    .from(tables.recipes)
    .where(eq(tables.recipes.libraryId, library!.id));
  for (const { id, titleCache } of shared.slice(0, 2)) {
    const shopper = { userId: member.userId, householdId, language: locale };
    await wishFor(member.db, shopper, { id, title: titleCache }, true);
  }
  await member.settle();
}

serve({ fetch: app.fetch, port: Number(process.env.PORT) });
