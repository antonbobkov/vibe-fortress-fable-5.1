import { defineConfig, devices } from '@playwright/test';

/**
 * T-968: the browser measurements under `test/perf/` (`*.spec.ts`), run by measure.yml's
 * `graphics` suite; the e2e suite's config is `playwright.config.ts`.
 */
export default defineConfig({
  testDir: './test/perf',
  testMatch: '*.spec.ts',
  timeout: 600_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5176',
    trace: 'off',
    screenshot: 'off',
    viewport: { width: 1920, height: 1080 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, launchOptions: { args: (process.env['PW_ARGS'] ?? '').split(' ').filter(Boolean) } } }],
  webServer: [{
    command: 'npx vite --mode test --host 127.0.0.1 --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: false,
    timeout: 120_000,
  }],
});
