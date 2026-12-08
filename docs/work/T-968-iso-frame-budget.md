# T-968 — Graphics mode: measure and hold the frame budget

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-967 · **Status:** open

Phase 5.

## Why

The graphical mode's budgets in `performance-budget.md` § Rendering budget are *unmeasured*. A frame must stay within 8 ms on the reference fortress, or the game slows down in graphics mode.

## What to do

- A Playwright measurement on GitHub (`measure.yml`'s perf suite): the reference fortress in graphics mode at 1920 × 1080, `Auto` zoom, 4×, for 60 seconds of real time; the draw-list build, the draw, the layer redraws, the atlas build time and memory, at each turn.
- Fix what misses: the layer granularity, the occluder re-draws, the tint cache, `ISO_LAYER_REDRAWS_PER_FRAME`.
- Write the measured numbers into `performance-budget.md` and replace their *unmeasured* marks, with a dated report under `reports/audits/`.

## Files

Owns: `test/perf/graphics-frame.spec.ts` (new), the graphics budget lines of `performance-budget.md`, the renderer's caching code where it must change.

## Spec

`performance-budget.md` § Rendering budget, and 23's *unmeasured* marks it measures.

## Tests

The perf spec; the picture goldens unchanged by any caching fix.

## Gates

lint, typecheck, docs:check; the perf run on GitHub and every iso golden unchanged; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
