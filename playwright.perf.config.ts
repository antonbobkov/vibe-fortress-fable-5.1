import { defineConfig, devices } from '@playwright/test';

/**
 * T-968: the browser measurements under `test/perf/` (`*.spec.ts`), run by measure.yml's
 * `graphics` suite; the e2e suite's config is `playwright.config.ts`. The second server is the
 * release (test) build, for T-978's atlas build.
 */
export default defineConfig({
  testDir: './test/perf',
  testMatch: '*.spec.ts',
  timeout: 600_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // T-1319: GRAPHICS_GREP runs only the tests whose titles match it (measure.yml's perf_env).
  ...((process.env['GRAPHICS_GREP'] ?? '') === '' ? {} : { grep: new RegExp(process.env['GRAPHICS_GREP'] as string) }),
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5176',
    trace: 'off',
    screenshot: 'off',
    viewport: { width: 1920, height: 1080 },
  },
  // T-1319: with GRAPHICS_GPU set, Chromium draws its canvases on the machine's GPU, as a player's does (GitHub's runners have none).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, ...((process.env['GRAPHICS_GPU'] ?? '') === '' ? {} : { launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] } }) } }],
  webServer: [{
    command: 'npx vite --mode test --host 127.0.0.1 --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: false,
    timeout: 120_000,
  }, {
    // T-978: the release build (the test build), for the atlas's cold build as players get it.
    command: 'npm run build:test && npm run preview -- --host 127.0.0.1 --port 5177 --strictPort',
    url: 'http://127.0.0.1:5177',
    reuseExistingServer: false,
    timeout: 300_000,
  }],
});
