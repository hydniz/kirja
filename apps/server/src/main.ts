import { serve } from '@hono/node-server';
import { createApp } from './app';
import { ConfigError, loadConfig } from './config';

function start() {
  const config = loadConfig(process.env);
  const app = createApp({ config });
  const server = serve({ fetch: app.fetch, port: config.PORT }, ({ port }) => {
    console.log(`Kirja listens on port ${port}`);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => server.close(() => process.exit(0)));
  }
}

try {
  start();
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(error.message);
  process.exit(1);
}
