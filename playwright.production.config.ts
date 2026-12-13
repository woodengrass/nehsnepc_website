import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PROD_PORT ?? 3136);
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Production smoke harness: serves an ALREADY-BUILT app with `next start` on
// a fixed loopback port, with a readiness probe and automatic teardown
// (port release). NEVER run alongside the local admin:dev server — the
// orchestrator (scripts/test_admin_workflow.ts) serializes every phase
// (local -> stop -> draft build/start -> stop -> publish build/start ->
// stop -> cleanup), so the two webServers never overlap.
export default defineConfig({
  testDir: './tests/production',
  testMatch: ['admin-gateway.spec.ts', 'bundle-isolation.spec.ts'],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '.agent/evidence/admin-production-report.json' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  // The gateway renders in both viewports. Bundle isolation only makes requests.
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile', testIgnore: 'bundle-isolation.spec.ts', use: { ...devices['Pixel 5'], viewport: { width: 390, height: 844 } } }
  ],
  webServer: {
    command: `pnpm exec next start -p ${PORT} --hostname 127.0.0.1`,
    url: `${BASE_URL}/admin`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
    // Exercise the editor bundle without real app credentials or a GitHub request.
    env: {
      VERCEL_ENV: 'production',
      KEYSTATIC_GITHUB_CLIENT_ID: 'fake-client-id',
      KEYSTATIC_GITHUB_CLIENT_SECRET: 'fake-client-secret-1234567890',
      KEYSTATIC_SECRET: 'fake-session-secret-12345678901234',
      NEXT_PUBLIC_KEYSTATIC_GITHUB_APP_SLUG: 'fake-github-app',
      KEYSTATIC_GITHUB_REPO: 'woodengrass/nehsnepc_website',
      KEYSTATIC_PRODUCTION_ORIGIN: `https://127.0.0.1:${PORT}`
    }
  }
});
