import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/playwright',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  // The first sync brings the whole collection, which takes its time with several browsers.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${port}`,
    // PLAYWRIGHT_CHANNEL=chrome uses the installed browser instead of a downloaded one.
    channel: process.env.PLAYWRIGHT_CHANNEL,
    // Tests that go offline turn this on, everywhere else it would only answer from its cache.
    serviceWorkers: 'block',
    // Explanations of a page would cover it. The tests about them turn them on again.
    storageState: {
      cookies: [],
      origins: [
        { origin: `http://localhost:${port}`, localStorage: [{ name: 'tips', value: 'off' }] },
      ],
    },
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
  },
  webServer: {
    command: 'tsx --tsconfig apps/app/tsconfig.json apps/server/test/e2e-server.ts',
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    env: {
      PORT: String(port),
      WEB_ROOT: 'apps/app/dist',
    },
  },
});
