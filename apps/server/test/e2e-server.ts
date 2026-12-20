import { serve } from '@hono/node-server';
import { createTestServer, TestDevice } from './support';

/** The real server with a database in memory, for browser tests. Nothing is kept. */
/** The first account becomes admin. Tests that need one sign in with it. */
const ADMIN = 'admin@example.com';

const { app } = await createTestServer({
  WEB_ROOT: process.env.WEB_ROOT!,
  // Tests pretend to come from different addresses, otherwise they share one rate limit.
  TRUST_PROXY: 'true',
});
await new TestDevice(app, 'Alex').register({ email: ADMIN });
serve({ fetch: app.fetch, port: Number(process.env.PORT) });
