import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The API runs on the Spring Boot app (SERVER_PORT=8081 locally). The dev server proxies /api to it.
// CM_API_URL overrides the target; the end-to-end run sets it to its own throwaway backend.
// Node's process is not typed in this project (only vite/client is), so declare the one variable read here.
declare const process: { env: Record<string, string | undefined> };
const apiTarget = process.env.CM_API_URL ?? 'http://localhost:8081';

export default defineConfig({
  plugins: [react()],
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
