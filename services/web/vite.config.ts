import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The API runs on the Spring Boot app (SERVER_PORT=8081 locally). The dev server proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8081',
      '/actuator': 'http://localhost:8081',
    },
  },
  // Hosts allowed to reach the preview server through the Cloudflare Tunnel.
  preview: {
    port: 5173,
    allowedHosts: ['codemaster.chaitrasmicrogreens.com', 'localhost'],
    proxy: {
      '/api': 'http://localhost:8081',
      '/actuator': 'http://localhost:8081',
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
