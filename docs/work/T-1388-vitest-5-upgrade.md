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

## Decision

The owner was away (2026-12-22); each call below was made by the agent.

- **Vitest 5.1.2 and @vitest/coverage-v8 5.1.2**, the current `latest`. Vitest 5 needs Node ≥ 22.12 (local 22.23.5; Actions takes the newest 22.x) and Vite ≥ 6.4 as a peer: `package.json` now asks for `vite ^6.4.0` (6.4.6 was already installed), so a fresh resolve cannot fall below the peer range.
- **The two environments become two inline projects.** Vitest 4 removed `environmentMatchGlobs`. `vitest.config.ts` now has a `node` project (unit, scenarios, property, golden, minus render and ui) and a `jsdom` project (`test/unit/render/**`, `test/unit/ui/**`). `include` is in the projects only: since Vitest 5 an inline project `extends` the root by default and arrays are merged, so a root `include` would put every file in both. Timeouts and coverage stay at the root. The other choice, a `// @vitest-environment jsdom` line in each of several hundred test files, touches far more files and is easy to forget in a new one.
- **Vitest 5's other default changes are taken as they are**, with no option set to undo them: `clearMocks: true` (mock call history cleared before each test), fake timers that also fake `performance` and `Temporal`, `vi.fn` called with `new`, stricter error equality. Every test passes under them; no test needed a change. Two of the four files with fake timers fake `Date` alone; the two music tests fake every timer and pass with `performance` faked too.
- **`-t` now joins suite and test names with `' > '`.** The two `-t` patterns in `measure.yml` (`'three-years-<seed>'`, a substring; `^.*<scenario> \(M`, which starts with `.*`) still match, so the workflow is unchanged.
- **The `esbuild@0.21.5` entry leaves `allowScripts`**: that esbuild came only with Vitest 2's own Vite 5, which is gone.
- **jsdom 25 → 31.3.0 as well.** Since T-1387 a new advisory (GHSA-wp8c-jm64-5g84, parse5 < 8.1.1, high) reached jsdom 20 to 27, which the jsdom tests use; it is fixed only in jsdom 31's parse5 8.1.1. It is a test-only dependency in the same chain of runner tools, and the jsdom tests pass unchanged under it, so it is taken here and `npm audit` ends at 0. jsdom 31 needs Node ≥ 22.22.2, which both machines have.
- **The bench check is `measure.yml` suite=timing** (per-system budgets, the reference fortress, compose timing), dispatched on master and on the branch at the same moment, with the branch merged up to the same master first, since the workflow runs one ref per run.
- **Coverage is not run over the whole suite here.** No workflow runs `--coverage`; only `npm run gate` does (last at M8), and the whole suite with coverage is a long local run. Vitest 4's AST-aware V8 remapping counts lines differently (fewer lines, only those with code), so the percentages move both ways: on one subset (`test/unit/fluids`, `test/unit/items`) `src/core` went 78.6 → 82.8 % and `src/systems/**/rules` 64.2 → 45.5 %. The M8 gate's margins over the thresholds are 8 to 39 points (core 98.2, rules 98.0, systems 94.0, render 99.4, ui 87.3), so the next gate is expected to pass; if a threshold fails there, the owner decides, since thresholds are raised, never lowered. The config itself runs and writes its summary under Vitest 5.

## Progress

- 2026-12-22: branch `t-1388-vitest5` from origin/master 99ba9d0ca, own `node_modules` (`npm ci`). Before: `npm audit` 12 (4 critical, 2 high, 6 moderate: the 10 of the Vitest 2 chain plus parse5/jsdom). Local render, ui and golden under Vitest 2.1.9: 567 files, 3338 tests passed. The full suite on Actions at 99ba9d0ca (ci.yml 51015028663): 1269 files, 7574 tests passed.
- Vitest 5.1.2: `npm audit` 2 (parse5/jsdom only). Local render, ui and golden: 567 files, 3338 tests passed, every file under `test/golden/` unchanged. Lint, typecheck, docs, strings, interface and content checks ok.
- jsdom 31.3.0: `npm audit` 0. After merging origin/master dab131182, local render, ui and golden: 568 files, 3342 tests passed (the merge brought one file); every file under `test/golden/` unchanged.
- Bench: `measure.yml` suite=timing dispatched together on master dab131182 (Vitest 2.1.9, run 51027786457) and the branch at db62ada40 (Vitest 5.1.2, run 51027859931). Comparable; the branch's figures are the same or lower: compose median 3.72 → 2.84 ms; the played fortress's average tick 1.47 → 1.32 ms; the 80-dwarf reference 4.03 → 3.83 ms (perf_reference) and 3.97 → 3.80 ms (per-system); pathing and core within 2 %; each system within the runners' usual spread. Both runs fail the same pre-existing check, system 10 over its 0.5 ms allocation on the played fortress (0.836 ms on master, 0.700 ms on the branch): [T-NEW-perf-reference-system-10-over-allocation](T-NEW-perf-reference-system-10-over-allocation.md).
- Vitest 5 picks the `minimal` reporter when it detects an AI agent (`std-env`'s `isAgent`), so local runs by agents print only failures and the summary; on Actions the default reporter still lists each file.
