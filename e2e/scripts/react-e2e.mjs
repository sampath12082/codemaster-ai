// Runs the React end-to-end suite against a throwaway stack:
//   1. a SQL Server container (compose project "cme2e", host port 14334, volume removed afterwards)
//   2. the core-api from this worktree on port 8095 (CODEMASTER_RUNNER_MODE=docker)
//   3. the production build of services/web on port 5183
// Playwright starts 2 and 3 itself. Usage: npm run test:react   (from the e2e/ folder)
// Set MVN to a Maven executable if "mvn" is not on PATH.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { API_URL, COMPOSE_PROJECT, DB_PORT, E2E_SECRETS, LIVE_PORTS, WEB_URL, assertNotLive } from './react-env.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(here, '..');
const repoRoot = path.resolve(e2eDir, '..');
const composeFiles = ['-f', path.join(repoRoot, 'docker-compose.yml'), '-f', path.join(e2eDir, 'infra', 'compose.react-e2e.yml')];

if (LIVE_PORTS.includes(DB_PORT)) throw new Error(`DB_PORT ${DB_PORT} is reserved. Refusing to run.`);
assertNotLive(WEB_URL, 'Web app');
assertNotLive(API_URL, 'API');

const composeEnv = { ...process.env, ...E2E_SECRETS };

function compose(args, { inherit = true } = {}) {
  return spawnSync('docker', ['compose', '-p', COMPOSE_PROJECT, ...composeFiles, ...args], {
    cwd: repoRoot,
    env: composeEnv,
    stdio: inherit ? 'inherit' : 'pipe',
  });
}

// Removes only this run's containers, network and volume (project "cme2e"). Nothing else is touched.
function teardown() {
  compose(['down', '-v', '--remove-orphans']);
}

let status = 1;
try {
  teardown(); // start from an empty database even if an earlier run was interrupted
  // Two steps: "--wait" reports a non-zero exit when the one-shot db-init container has finished, so
  // db-init runs on its own afterwards and its own exit code decides.
  if (compose(['up', '-d', '--wait', 'sqlserver']).status !== 0) throw new Error('SQL Server container did not become healthy');
  if (compose(['up', '--no-deps', '--exit-code-from', 'db-init', 'db-init']).status !== 0) throw new Error('db-init failed to create the database');

  const playwright = spawnSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['playwright', 'test', '-c', 'playwright.react.config.ts', ...process.argv.slice(2)],
    { cwd: e2eDir, env: process.env, stdio: 'inherit', shell: process.platform === 'win32' },
  );
  status = playwright.status ?? 1;
} catch (err) {
  console.error(err.message);
} finally {
  teardown();
}
process.exit(status);
