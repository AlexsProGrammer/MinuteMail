import { defineConfig, devices } from '@playwright/test';
// The same throwaway settings and database as the API tests.
import './apps/api/test/env';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:3300',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // How the frame of an email is isolated, and notifications, differ between browsers.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: ['email-viewer.spec.ts', 'notifications.spec.ts'] },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: ['email-viewer.spec.ts', 'notifications.spec.ts'] },
  ],
  // The built app: "pnpm test:browser" builds both before this starts.
  webServer: [
    {
      command: 'node_modules/.bin/prisma migrate deploy && node dist/src/main',
      cwd: 'apps/api',
      url: 'http://localhost:3310/api/status',
      reuseExistingServer: false,
    },
    {
      command: 'node_modules/.bin/vite preview --port 3300 --strictPort',
      cwd: 'apps/client',
      env: { API_PROXY_TARGET: 'http://localhost:3310' },
      url: 'http://localhost:3300',
      reuseExistingServer: false,
    },
  ],
});
