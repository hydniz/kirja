import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Server tests hash real passwords and start real databases, which is slow on a busy machine.
    testTimeout: 20_000,
    hookTimeout: 40_000,
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/{src,test}/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
  },
});
