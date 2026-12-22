import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/hunt',
  testMatch: 'event.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  reporter: 'list',
  use: {
    ...devices['Pixel 5'],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    baseURL: 'http://127.0.0.1:3210',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/dev_with_article_images.mjs --port 3210',
    url: 'http://127.0.0.1:3210/tools',
    env: { NEXT_PUBLIC_HUNT_API: 'http://127.0.0.1:8788' },
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    timeout: 180_000,
  },
});
