import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * wetoken 官网（wetoken.lol）
 *
 * 这个目录只负责官网：首页、控制台、定价、文档、下载等。
 * 桌面客户端（agent）在旁边的 Sub-Router-agent 目录里单独维护。
 *
 * 端口固定 3001 且 strictPort，和 agent 侧（3002）区分开，
 * 两个 dev server 可以同时开。
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    strictPort: true,
    proxy: {
      '/api': {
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
