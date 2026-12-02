// Shared settings for the React end-to-end run. Everything here is throwaway: the SQL Server is a
// fresh Docker container (compose project "cme2e") that is removed at the end of every run.

export const WEB_PORT = 5183;
export const API_PORT = 8095;
export const DB_PORT = 14334;
export const COMPOSE_PROJECT = 'cme2e';

// Ports that belong to the live site or to other projects. The run refuses to use any of them.
export const LIVE_PORTS = [8081, 5173, 1433];

export const WEB_URL = process.env.CM_WEB_URL ?? `http://127.0.0.1:${WEB_PORT}`;
export const API_URL = process.env.CM_API_URL ?? `http://127.0.0.1:${API_PORT}`;

// Dummy secrets for the throwaway database and the JWT signer. Not the values in .env.
export const E2E_SECRETS = {
  MSSQL_SA_PASSWORD: 'E2e-Sa-Pass-2026!',
  JWT_SECRET: 'e2e-only-jwt-secret-0123456789-abcdefghijkl',
  // The external resume portal's credentials for the throwaway backend. The secret must be 32+ bytes.
  PORTAL_API_KEY: 'e2e-portal-key',
  PORTAL_HMAC_SECRET: 'e2e-only-portal-hmac-secret-0123456789-abcdef',
};

// Throws when a URL points at a live-site port. Called by the orchestrator and by the Playwright config.
export function assertNotLive(url, label) {
  const port = Number(new URL(url).port || (new URL(url).protocol === 'https:' ? 443 : 80));
  if (LIVE_PORTS.includes(port)) {
    throw new Error(`${label} ${url} uses port ${port}, which is reserved for the live site or another project. Refusing to run.`);
  }
}
