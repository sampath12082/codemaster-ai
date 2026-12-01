import { defineConfig } from '@playwright/test';

// Point CM_BASE_URL at the running app. Defaults to the local dev port used on Windows (SERVER_PORT=8081).
const baseURL = process.env.CM_BASE_URL ?? 'http://localhost:8081';

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/react/**',   // the React suite has its own config (playwright.react.config.ts)
  fullyParallel: false,        // tests share one database; keep them ordered
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
