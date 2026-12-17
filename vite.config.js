import { defineConfig } from 'vite';

const e2e = process.env.E2E === '1';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0', port: 5173,
    hmr: !e2e,
    watch: e2e ? null : undefined,
  },
  preview: { host: '0.0.0.0', port: 4173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 1600 },
});
