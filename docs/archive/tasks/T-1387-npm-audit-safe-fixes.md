# T-1387 — npm audit: fix the dev-tool advisories that need no major upgrade

**Closed:** 2026-12-21, in 5fceae4fb.

**Source:** the owner, 2026-12-21 (`npm ci` on the new Linux machine reported 19 vulnerabilities: 12 moderate, 2 high, 5 critical) · **Size:** S · **Needs:** — · **Status:** open

## Why

`npm ci` warned of 19 advisories. `npm audit --omit=dev` finds none: every one is in a build or test tool (typescript-eslint, cross-spawn, semver, source-map-js, ws, and the Vitest 2 / Vite 6 family). Nothing reaches the shipped game, which is static files on GitHub Pages. They still run on this machine and on Actions, so the safe fixes are worth taking.

## What to do

- Run `npm audit fix` (never `--force`): lockfile updates inside the ranges `package.json` already allows.
- Leave the advisories that need a major version jump (Vitest 2 → 5, which brings Vite, esbuild, tinypool and the coverage plugin with it) to a follow-up task.
- Static checks and the unit tests pass locally; one `ci.yml` run on the branch, on the final code. No sweep: no game code changes.

## Decision

Take `npm audit fix` only (19 → 10 advisories, `package-lock.json` only, `package.json` untouched). The 10 left are all the Vitest 2 chain: Vitest 2.1.9 is the last 2.x and has no patched release, and it carries its own Vite 5, esbuild 0.21, vite-node, tinypool and, through `@vitest/coverage-v8`, test-exclude, glob and minimatch. Fixing them means Vitest 5 (three majors), which can change test-runner behaviour, config and coverage. That is a task of its own: [T-1388-vitest-5-upgrade](../../work/T-1388-vitest-5-upgrade.md). Their risk until then is low: they matter when the Vitest UI, its mocker or a dev server is exposed to a network, and the tests run only from the command line, locally and on Actions.

## Progress

- 2026-12-21: `npm audit fix` on `origin/master` 5b59b533f. Updated within their ranges: typescript-eslint 8.x, cross-spawn, semver, source-map-js, ws, and the top-level Vite 6.4.5 → 6.4.6. `npm audit --omit=dev`: 0 before and after. The production build is byte-identical (`index-BupbfYzi.js`), so the game itself does not change. Local: typecheck, lint, content, strings and interface checks ok.
