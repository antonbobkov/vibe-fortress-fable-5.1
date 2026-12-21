# T-1388 — Upgrade Vitest 2 → 5 to clear the last npm audit advisories

**Source:** [T-1387](../archive/tasks/T-1387-npm-audit-safe-fixes.md) · **Size:** M · **Needs:** — · **Status:** open

## Why

After T-1387, `npm audit` still reports 10 advisories (4 critical, 6 moderate), all in the Vitest 2 chain: `vitest` and `@vitest/coverage-v8` 2.1.x, and what they bring in (their own Vite 5, esbuild ≤0.24, vite-node, tinypool, test-exclude, glob, minimatch). Vitest 2.1.9 is the last 2.x; the fixes start at Vitest 5. None of it reaches the shipped game, but it runs on this machine and on Actions.

## What to do

- Upgrade `vitest` and `@vitest/coverage-v8` to 5.x together. Follow the migration guides for 3, 4 and 5 (config options renamed or removed, `workspace` → `projects`, pool and isolation defaults, snapshot and mock changes, coverage-v8's AST remapping).
- Update `vitest.config.ts` and `vitest.perf.config.ts`, and anything in `scripts/` or the workflows that calls Vitest with flags.
- Every test that passed must still pass. Golden files must not move: the sim does not change. If one moves, find out why before touching it.
- Check the perf configs still produce comparable numbers (one bench run on Actions, before and after).
- `npm audit` ends at 0, or the commit lists what is left and why.
- One `ci.yml` run on the final code. No sweep: no game code changes.
