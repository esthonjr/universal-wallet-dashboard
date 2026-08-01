import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base is relative so a future static publication under /wallet-dashboard/
// (or any other sub-path) works without extra configuration. Override with
// `--base=/wallet-dashboard/` at build time if an absolute base is required.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 4311,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    globals: true,
  },
});
