/// <reference types="vitest/config" />
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The browser tests run their own API on another port.
const api = process.env.API_PROXY_TARGET || 'http://localhost:3010';

// The preview server sends the policy of the web container, so the browser test covers it.
const csp = fs
  .readFileSync(path.resolve(__dirname, 'nginx.conf'), 'utf8')
  .match(/add_header Content-Security-Policy "([^"]+)"/)![1];

export default defineConfig({
  preview: {
    headers: { 'Content-Security-Policy': csp },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    // The same paths nginx forwards in production.
    proxy: {
      // Not the client's own source files in api/, which Vite serves itself.
      '^/api/(?!axios\\.)': api,
      '/socket.io': { target: api, ws: true },
    },
  },
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './test/setup.ts',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
