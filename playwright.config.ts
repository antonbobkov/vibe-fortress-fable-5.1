import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './test/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5174',
    trace: 'off',
    screenshot: 'off',
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: 'chromium', testIgnore: 'firefox.spec.ts', use: { ...devices['Desktop Chrome'] } },
    // One short pass that the game comes up elsewhere too; the rest is Chromium's.
    { name: 'firefox', testMatch: 'firefox.spec.ts', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit', testMatch: 'firefox.spec.ts', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } },
    // It opens the three engines itself and holds them against each other.
    { name: 'together', testDir: './test/browsers', testMatch: 'one-day.spec.ts' },
  ],
  webServer: [{
    // `--host 127.0.0.1`: Vite's default host is `localhost`, which resolves to ::1 only on some
    // machines, and `baseURL` below is the IPv4 literal.
    command: 'npx vite --mode test --host 127.0.0.1 --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false, // never test another worktree's server on the same port
    timeout: 120_000,
  }, {
    command: 'npm run build:test && npm run preview -- --host 127.0.0.1 --port 5175 --strictPort',
    // As the site's own build, it has a release's number (test/e2e/later-release.spec.ts).
    env: { DEEPHOLM_RELEASE: '1700000001' },
    url: 'http://127.0.0.1:5175',
    reuseExistingServer: false,
    timeout: 120_000,
  }],
});
