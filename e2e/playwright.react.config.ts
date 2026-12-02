import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API_PORT, API_URL, WEB_PORT, WEB_URL, E2E_SECRETS, assertNotLive } from './scripts/react-env.mjs';

// Refuse to run against the live site (8081) or any other reserved port, even when URLs are overridden.
assertNotLive(WEB_URL, 'Web app');
assertNotLive(API_URL, 'API');

const mvn = process.env.MVN ?? 'mvn';

// The tests sign portal requests with these. Test workers are started after this file is read, so they inherit them.
process.env.CM_PORTAL_KEY = E2E_SECRETS.PORTAL_API_KEY;
process.env.CM_PORTAL_SECRET = E2E_SECRETS.PORTAL_HMAC_SECRET;

// Playwright starts both servers itself and stops them afterwards. reuseExistingServer is off, so a
// process that already owns one of these ports makes the run fail instead of testing someone else's app.
export default defineConfig({
  testDir: './tests/react',
  fullyParallel: false,        // one shared backend and database; run in order
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-react' }]],
  outputDir: 'test-results-react',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      // Backend: the core-api from this worktree, with the Docker runner, on its own port and database.
      command: `"${mvn}" -B -q spring-boot:run`,
      cwd: '../services/core-api',
      url: `${API_URL}/actuator/health`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        SERVER_PORT: String(API_PORT),
        SPRING_DATASOURCE_URL: `jdbc:sqlserver://127.0.0.1:14334;databaseName=codemaster;encrypt=true;trustServerCertificate=true`,
        SPRING_DATASOURCE_USERNAME: 'sa',
        SPRING_DATASOURCE_PASSWORD: E2E_SECRETS.MSSQL_SA_PASSWORD,
        JWT_SECRET: E2E_SECRETS.JWT_SECRET,
        CODEMASTER_RUNNER_MODE: 'docker',
        // The suite uploads many files with one account; the limit has its own server tests.
        CODEMASTER_RESUME_UPLOADS_MAX: '1000',
        CODEMASTER_PORTAL_API_KEY: E2E_SECRETS.PORTAL_API_KEY,
        CODEMASTER_PORTAL_HMAC_SECRET: E2E_SECRETS.PORTAL_HMAC_SECRET,
        // Verified resumes of the throwaway run go to the system temp folder, not into the repository.
        CODEMASTER_RESUME_STORAGE_DIR: join(tmpdir(), 'cme2e-resumes'),
      },
    },
    {
      // Front end: the production build, served by vite preview, proxying /api to the backend above.
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      cwd: '../services/web',
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: { CM_API_URL: API_URL },
    },
  ],
});
