import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    // Fail fast instead of silently moving to another port, so the proxy
    // target and any OAuth redirect URI stay predictable.
    strictPort: true,
    proxy: {
      // Same-origin proxy for the local API entry (see /development → 接入地址).
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // Model calls (/v1/chat/completions, /v1/models, ...) use the same
      // same-origin proxy pattern as /api.
      '/v1': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
