import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3219';

export default defineConfig({
  testDir: './tests/visual',
  snapshotDir: '/golden',
  snapshotPathTemplate: '{snapshotDir}/{arg}{ext}',
  outputDir: '/artifacts/golden',
  updateSnapshots: 'none',
  workers: 2,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 12_000,
    toHaveScreenshot: { animations: 'disabled', scale: 'css', threshold: 0, maxDiffPixels: 0 }
  },
  use: {
    baseURL,
    browserName: 'chromium',
    deviceScaleFactor: 1,
    colorScheme: 'light',
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    serviceWorkers: 'block',
    launchOptions: {
      // Keep SVG grain on the same Skia CPU path in local Docker and CI.
      // See golden-screenshots-need-baseline-skia.adr.md.
      args: ['--enable-unsafe-swiftshader', '--disable-skia-runtime-opts']
    }
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ],
  webServer: {
    command: 'pnpm start --hostname 127.0.0.1 --port 3219',
    url: baseURL,
    timeout: 60_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 }
  }
});
