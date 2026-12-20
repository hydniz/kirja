import { defineConfig } from '@playwright/test';

const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/playwright',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    // PLAYWRIGHT_CHANNEL=chrome uses the installed browser instead of a downloaded one.
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node apps/server/dist/main.js',
    url: `http://localhost:${port}/api/health`,
    env: {
      PORT: String(port),
      WEB_ROOT: 'apps/app/dist',
      AUTH_SECRET: 'only-for-local-end-to-end-tests-0123456789',
    },
  },
});
