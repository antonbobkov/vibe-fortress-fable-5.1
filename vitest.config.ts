import { defineConfig } from 'vitest/config';
import { aliases } from './vite.config';
import { DurationSequencer } from './test/duration-sequencer';

// T-1388: the unit tests of render/ and ui/ run under jsdom, the rest under Node. Vitest 4 removed
// `environmentMatchGlobs`, so the two environments are two inline projects; each inherits the root's
// options (`extends`, on by default since Vitest 5), and `include` lives in the projects alone,
// since an inherited array would be merged into each.
const JSDOM_TESTS = ['test/unit/render/**/*.test.ts', 'test/unit/ui/**/*.test.ts'];

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: [
            'test/unit/**/*.test.ts',
            'test/scenarios/**/*.test.ts',
            'test/property/**/*.test.ts',
            'test/golden/**/*.test.ts',
          ],
          exclude: JSDOM_TESTS,
          environment: 'node',
        },
      },
      { extends: true, test: { name: 'jsdom', include: JSDOM_TESTS, environment: 'jsdom' } },
    ],
    // T-1388: Vitest 2 checked a test's timeout only while the test awaited, so a synchronous test
    // (most scenarios) never failed on time, however long it ran; Vitest 5 fails one that has overrun
    // when it ends. Five minutes, the bound the long scenarios set for themselves, is far above every
    // test that has no timeout of its own (at most 70.6 s on Actions, 2026-12-22) and leaves room for
    // a slower machine; a test that can run longer sets its own.
    testTimeout: 300_000,
    hookTimeout: 300_000,
    // T-1396: shard and order the files by their recorded durations, longest first, so `--shard`
    // gives each of ci.yml's jobs an even share and the long files start at once (see the class).
    sequence: { sequencer: DurationSequencer },
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'reports/coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
      // `process/testing-strategy.md` § Coverage gates, verbatim: "`src/core` 90% lines,
      // `src/systems/**/rules` 90%, `src/systems/**` 75%, `src/render` 60%, `src/ui` 50%.
      // Thresholds are set in `vitest.config.ts` and raised, never lowered." Active from the M0
      // gate (T-M0-14). `src/app`, `src/content` and `src/platform` carry no documented threshold;
      // see docs/process/testing-strategy.md § Coverage gates.
      thresholds: {
        'src/core/**': { lines: 90 },
        'src/systems/**/rules/**': { lines: 90 },
        'src/systems/**': { lines: 75 },
        'src/render/**': { lines: 60 },
        'src/ui/**': { lines: 50 },
      },
    },
  },
});
