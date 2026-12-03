import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

// The API runs on the Spring Boot app (SERVER_PORT=8081 locally). The dev server proxies /api to it.
// CM_API_URL overrides the target; the end-to-end run sets it to its own throwaway backend.
// Node's process is not typed in this project (only vite/client is), so declare the one variable read here.
declare const process: { env: Record<string, string | undefined> };
const apiTarget = process.env.CM_API_URL ?? 'http://localhost:8081';

// Cache headers for `vite preview`. Build output under /assets/ has content hashes in its names, so a changed file
// gets a new name and the old one can be cached for a year. index.html names those files, so it is always
// revalidated. Dev server output is not touched.
const previewCacheHeaders = {
  name: 'codemaster-preview-cache-headers',
  configurePreviewServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => void) => void } }) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '/').split('?')[0];
      if (path.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (path === '/' || path.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
      next();
    });
  },
};

// Stamps the commit the bundle was built from into index.html (<meta name="build-commit">), so a deploy can be verified
// from the outside. Falls back to "unknown" when git is not available.
const buildCommit = {
  name: 'codemaster-build-commit',
  transformIndexHtml(html: string) {
    let sha = 'unknown';
    try { sha = execSync('git rev-parse --short=12 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* keep unknown */ }
    return html.replace('</head>', `  <meta name="build-commit" content="${sha}" />
  </head>`);
  },
};

export default defineConfig({
  plugins: [react(), previewCacheHeaders, buildCommit],
  server: {
    port: 5173,
    proxy: {
      '/api': apiTarget,
      '/actuator': apiTarget,
    },
  },
  // Hosts allowed to reach the preview server through the Cloudflare Tunnel.
  preview: {
    port: 5173,
    allowedHosts: ['codemaster.chaitrasmicrogreens.com', 'localhost'],
    proxy: {
      '/api': apiTarget,
      '/actuator': apiTarget,
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
