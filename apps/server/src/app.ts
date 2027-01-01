import { api, API_VERSION } from '@kirja/contracts';
import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { createProvider } from './ai';
import { AiJobs } from './ai/jobs';
import type { AiProvider } from './ai/provider';
import { SessionService } from './auth/sessions';
import type { Config } from './config';
import type { Db } from './db/database';
import { users } from './db/schema';
import { errorJson, handleError } from './errors';
import { RateSource } from './exchange-rates';
import { createRouter } from './http';
import type { MediaStorage } from './media/storage';
import { createMessenger } from './messenger';
import { openApiDocument } from './openapi';
import { canReadPdf } from './media/pdf';
import { ProductSource } from './product-source';
import { aiRoutes } from './routes/ai';
import { apiKeyRoutes } from './routes/api-keys';
import { authRoutes } from './routes/auth';
import { calendarRoutes } from './routes/calendar';
import type { RouteDeps } from './routes/deps';
import { householdRoutes } from './routes/households';
import { mediaRoutes } from './routes/media';
import { pdfRoutes } from './routes/pdf';
import { publicApiRoutes } from './routes/public-api';
import { productRoutes } from './routes/products';
import { serverRoutes } from './routes/server';
import { shareRoutes } from './routes/share';
import { syncRoutes } from './routes/sync';
import { transferRoutes } from './routes/transfer';
import { securityHeaders } from './security-headers';
import { readServerSettings } from './server-settings';
import { ChangeNotifier } from './sync/notifier';
import { UpdateCheck } from './updates';
import { serveWeb } from './web';

export const SERVER_VERSION = '0.1.0';
const MIN_CLIENT_VERSION = '0.1.0';
const MAX_JSON_BYTES = 8 * 1024 * 1024;

export interface AppDeps {
  config: Config;
  db: Db;
  storage: MediaStorage;
  /** Replaces the configured provider, for tests. */
  aiProvider?: AiProvider | null;
}

export function createApp({ config, db, storage, aiProvider }: AppDeps) {
  const app = new Hono();
  app.onError(handleError);
  app.use(securityHeaders);
  app.use(compress());
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('X-Kirja-Api', String(API_VERSION));
  });

  app.get('/api/health', async (c) => {
    try {
      await db.execute(sql`select 1`);
    } catch {
      return c.json({ status: 'unavailable' }, 503);
    }
    return c.json({ status: 'ok' });
  });

  const sessions = new SessionService(config.AUTH_SECRET);
  const deps: RouteDeps = {
    config,
    db,
    storage,
    sessions,
    notifier: new ChangeNotifier(),
    handle: createRouter(app, { db, config, sessions }),
  };

  const provider = aiProvider === undefined ? createProvider(config) : aiProvider;
  const jobs = new AiJobs({ db, config, storage, provider });

  const hasPdf = canReadPdf();
  deps.handle(api.meta, async () => {
    const settings = await readServerSettings(db, config);
    // The first account needs no invite, nobody could have sent one.
    const isFresh = (await db.$count(users)) === 0;
    const ai = jobs.enabled;
    return {
      name: settings.name,
      version: SERVER_VERSION,
      apiVersion: API_VERSION,
      features: {
        ai,
        aiPhotoImport: ai,
        pdfImport: ai && (await hasPdf),
        aiVariants: ai,
        aiNutrition: ai,
        urlImport: true,
        registration: isFresh ? 'open' : settings.registration,
        apiKeys: true,
      },
      minClientVersion: MIN_CLIENT_VERSION,
    };
  });

  // Before the limit for JSON, photos and exports are larger.
  mediaRoutes(app, deps);
  transferRoutes(app, deps);
  pdfRoutes(app, deps);
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_JSON_BYTES,
      onError: (c) => errorJson(c, 'payload_too_large', 'Request is too large'),
    }),
  );
  authRoutes(deps);
  householdRoutes(deps);
  serverRoutes(
    deps,
    SERVER_VERSION,
    new UpdateCheck(config.UPDATE_REPOSITORY, SERVER_VERSION),
    provider,
    createMessenger(config),
  );
  const rates = new RateSource(config.EXCHANGE_RATES);
  deps.handle(api.exchangeRates, () => rates.current());
  productRoutes(deps, new ProductSource(config.BARCODE_LOOKUP));
  syncRoutes(deps);
  aiRoutes(deps, jobs);
  shareRoutes(app, deps);
  calendarRoutes(app, deps);
  apiKeyRoutes(deps);
  publicApiRoutes(app, deps, SERVER_VERSION);

  const document = openApiDocument(SERVER_VERSION);
  app.get('/api/openapi.json', (c) => c.json(document));
  app.all('/api/*', (c) => errorJson(c, 'not_found', 'No such route'));

  if (config.WEB_ROOT) app.get('*', serveWeb(config.WEB_ROOT));
  return app;
}
