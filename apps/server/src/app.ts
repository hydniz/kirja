import { API_VERSION, type MetaResponse } from '@kirja/contracts';
import { Hono } from 'hono';
import type { Config } from './config';
import { errorJson, handleError } from './errors';
import { securityHeaders } from './security-headers';
import { serveWeb } from './web';

export const SERVER_VERSION = '0.1.0';
const MIN_CLIENT_VERSION = '0.1.0';

export interface AppDeps {
  config: Config;
  /** Rejects when the database cannot be reached. */
  checkDatabase?: () => Promise<void>;
}

export function createApp({ config, checkDatabase }: AppDeps) {
  const app = new Hono();
  app.onError(handleError);
  app.use(securityHeaders);

  app.use('/api/*', async (c, next) => {
    await next();
    c.header('X-Kirja-Api', String(API_VERSION));
  });

  app.get('/api/health', async (c) => {
    try {
      await checkDatabase?.();
    } catch {
      return c.json({ status: 'unavailable' }, 503);
    }
    return c.json({ status: 'ok' });
  });

  app.get('/api/meta', (c) => {
    const ai = config.AI_PROVIDER !== 'none';
    const meta: MetaResponse = {
      name: config.SERVER_NAME,
      version: SERVER_VERSION,
      apiVersion: API_VERSION,
      features: {
        ai,
        aiPhotoImport: ai,
        aiVariants: ai,
        aiNutrition: ai,
        registration: config.REGISTRATION_MODE,
      },
      minClientVersion: MIN_CLIENT_VERSION,
    };
    return c.json(meta);
  });

  app.all('/api/*', (c) => errorJson(c, 'not_found', 'No such route'));

  if (config.WEB_ROOT) app.get('*', serveWeb(config.WEB_ROOT));
  return app;
}
