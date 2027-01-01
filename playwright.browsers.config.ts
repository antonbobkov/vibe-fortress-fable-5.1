import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/** Chromium's in `playwright.config.ts` (Desktop Chrome): `full-year` is played for that window. */
const viewport = { width: 1280, height: 720 };

/** The whole suite in each of the three engines (`docs/process/testing-strategy.md` § Other browsers): `.github/workflows/browsers.yml` runs it. */
export default defineConfig({
  ...base,
  use: { ...base.use, screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport, deviceScaleFactor: 1 } },
    // Each of its tests opens the three engines itself and holds them against each other.
    { name: 'together', testDir: './test/browsers' },
  ],
  // Two builds at once take a Mac runner over two minutes.
  webServer: [...[base.webServer ?? []].flat().map((server) => ({ ...server, timeout: 480_000 })), {
    // The site's own build, which has sound: a test build makes none.
    command: 'npx vite build --outDir out/site && npx vite preview --outDir out/site --host 127.0.0.1 --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: false,
    timeout: 480_000,
  }],
});
