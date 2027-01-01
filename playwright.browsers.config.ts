import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const viewport = { width: 1280, height: 800 };

/** The whole suite in each of the three engines (`docs/process/testing-strategy.md` § Other browsers): `.github/workflows/browsers.yml` runs it. */
export default defineConfig({
  ...base,
  use: { ...base.use, screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport, deviceScaleFactor: 1 } },
  ],
});
