import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:3203';

export default defineConfig({
  testDir: './tests/about',
  workers: 1,
  webServer: process.env.ABOUT_USE_RUNNING_SERVER === '1' ? undefined : {
    command: 'node scripts/dev_with_article_images.mjs --port 3203',
    url: baseURL,
    timeout: 180_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 }
  },
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] }
  }
});
