import { defineConfig } from '@playwright/test'

// The end-to-end tests run their own backend and frontend on other ports, on a
// database of their own, so they never touch your data and can run while the app is open.
export const E2E_TODAY = '2026-06-15'
export const API_URL = 'http://127.0.0.1:8100'
export const WEB_URL = 'http://localhost:5174'
export const E2E_DB = 'e2e/.data/e2e.db'
// Local mode's stand-in password for Sam Rivera and Jo Chen. Local mode holds no real data.
export const LOCAL_PASSWORD = 'local-only'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  workers: 1,
  fullyParallel: false,
  // A stray test.only would quietly skip every other test, so it fails the run instead.
  forbidOnly: true,
  retries: 0,
  // CI also writes an HTML report, with the traces of failed tests, to upload when a run fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: WEB_URL,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'uv run uvicorn backend.main:app --host 127.0.0.1 --port 8100',
      url: `${API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ACCOUNTABLE_DB: E2E_DB,
        // Forces local mode and turns on the test endpoints, whatever settings the shell holds,
        // so the tests never reach Supabase.
        ACCOUNTABLE_TEST: '1',
        ACCOUNTABLE_TODAY: E2E_TODAY,
      },
    },
    {
      command: 'npm run dev --workspace frontend -- --mode e2e --port 5174 --strictPort',
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ACCOUNTABLE_API_PORT: '8100',
      },
    },
  ],
})
