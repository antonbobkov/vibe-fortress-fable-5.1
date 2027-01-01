import { defineConfig } from 'vitest/config';
import { aliases } from './vite.config';

// The old saves (docs/process/testing-strategy.md § Old saves), apart from `npm test`: they take a minute, and
// ci.yml plays them in its shortest job instead of in the shards.
export default defineConfig({
  resolve: { alias: aliases },
  test: { include: ['test/saves/**/*.test.ts'], environment: 'node', testTimeout: 300_000 },
});
