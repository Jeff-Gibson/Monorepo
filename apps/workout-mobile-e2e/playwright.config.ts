import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const workspaceRoot = resolve(import.meta.dirname, '../..');
const e2eSqlitePath =
  process.env.WORKOUT_SQLITE_PATH ??
  process.env.WORKOUT_DB_PATH ??
  resolve(workspaceRoot, 'tmp/e2e/workout-mobile-e2e.sqlite');

export default defineConfig({
  testDir: './src',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4200',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: {
        browserName: 'chromium',
      },
    },
  ],
  webServer: {
    command: 'pnpm nx serve workout-mobile',
    cwd: workspaceRoot,
    url: 'http://127.0.0.1:4200',
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      WORKOUT_SQLITE_PATH: e2eSqlitePath,
      WORKOUT_DB_PATH: e2eSqlitePath,
      WORKOUT_E2E_RESET_ON_BOOT: '1',
    },
  },
});
