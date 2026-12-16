import { defineConfig, devices } from '@playwright/test';

const dbUrl = process.env.E2E_DATABASE_URL ?? 'postgres://neoerp:neoerp@localhost:5432/neoerp_e2e';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    // Locally you can reuse an installed Chrome with PW_CHANNEL=chrome.
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @neoerp/api exec tsx src/server.ts',
      url: 'http://localhost:3000/health',
      env: { DATABASE_URL: dbUrl, PORT: '3000', NODE_ENV: 'test' },
      reuseExistingServer: !process.env.CI,
      cwd: '../..',
    },
    {
      command: 'pnpm vite --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
