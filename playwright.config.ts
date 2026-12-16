import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1, // the fake provider server holds shared state
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  webServer: {
    command: 'node tests/fake-provider/server.mjs',
    url: 'http://localhost:4719/a/',
    reuseExistingServer: true,
  },
});
