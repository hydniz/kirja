import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { createApp } from './app';
import { SessionService } from './auth/sessions';
import { ConfigError, loadConfig } from './config';
import type { Db } from './db/database';
import { importCollections } from './collection/import';
import { prepareDatabase } from './db/setup';
import { every } from './every';
import { logEvent } from './log';
import { DiskStorage } from './media/storage';
import { createMessenger } from './messenger';
import { noteProblem } from './problems';
import { countProblems } from './report';
import { watchServer } from './watch';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

async function start() {
  const config = loadConfig(process.env);
  if (!config.DATABASE_URL)
    throw new ConfigError('Invalid configuration\n  DATABASE_URL: is missing');

  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  pool.on('error', (error) => {
    noteProblem('database');
    logEvent('database_connection_lost', { reason: error.name });
  });
  const database = drizzle(pool);
  const here = path.dirname(fileURLToPath(import.meta.url));
  await migrate(database, { migrationsFolder: path.join(here, '../migrations') });
  const db = database as unknown as Db;
  await prepareDatabase(db);

  const sessions = new SessionService(config.AUTH_SECRET);
  const cleanUp = () =>
    sessions.removeExpired(db).catch(() => {
      noteProblem('cleanup');
      logEvent('cleanup_failed', { task: 'sessions' });
    });
  void cleanUp();
  every(DAY, cleanUp);

  const storage = new DiskStorage(config.MEDIA_ROOT);
  if (config.COLLECTIONS_ENABLED) {
    const folders = config.COLLECTION_PATHS.length
      ? config.COLLECTION_PATHS
      : [path.join(here, '../../../collection')];
    await importCollections(db, storage, folders);
  }

  const messenger = createMessenger(config);
  const watch = () =>
    watchServer({ db, config, storage, messenger }).catch(() =>
      logEvent('cleanup_failed', { task: 'watch' }),
    );
  void watch();
  every(HOUR, watch);

  const app = createApp({ config, db, storage });
  const server = serve({ fetch: app.fetch, port: config.PORT }, ({ port }) => {
    logEvent('started', { port });
  });
  // Reading an import with many photos can take longer than the five minutes Node allows.
  if ('requestTimeout' in server) server.requestTimeout = 60 * 60 * 1000;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      server.close(() => {
        const counted = countProblems(db).catch(() => {});
        void counted.then(() => pool.end()).then(() => process.exit(0));
      });
      // Waiting pulls would keep the server open for up to half a minute.
      if ('closeAllConnections' in server) server.closeAllConnections();
    });
  }
}

start().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
});
