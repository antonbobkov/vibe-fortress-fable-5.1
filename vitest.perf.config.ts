import { defineConfig } from 'vitest/config';
import { aliases } from './vite.config';

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    include: ['test/perf/**/*.test.ts'],
    environment: 'node',
    // Vitest 5 (T-1388) fails a synchronous test that overran its timeout when it ends, which Vitest 2
    // never did: a three-year sweep seed runs about 20 minutes on Actions, so the old 10-minute
    // default turned every sweep job red while it still wrote its figures. Two hours is measure.yml's
    // own job limit (`timeout-minutes: 120`); a test that may run longer sets its own.
    testTimeout: 7_200_000,
    hookTimeout: 7_200_000,
    pool: 'forks',
    fileParallelism: false,
  },
});
