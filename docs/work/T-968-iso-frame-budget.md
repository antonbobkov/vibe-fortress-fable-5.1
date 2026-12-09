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

## Decisions (made in the work)

- **Where it is measured.** `measure.yml -f suite=graphics` runs `test/perf/graphics_frame.test.ts` (the build in Node) and `test/perf/graphics-frame.spec.ts` (built and drawn by the canvas backend in Chromium, through `playwright.perf.config.ts` and the Vite dev server), both on `test/perf/graphics-frame.ts`'s cases: still, one item moved a tile a frame, and the ten frames after a turn, a level down and a new season, at 1920 × 1080 and zoom 3. Not 60 s of real time: the medians of 40 frames are steadier, and the cases cover the view changes. The browser run also draws every case by a backend that blits each layer whole and compares the canvases pixel by pixel, and fails on any difference.
- **The draw at zoom 1.** The canvas backend draws a frame above zoom 1 into a canvas of the view at zoom 1 and blits it once (`backend-composite.ts`), with a kept base of the background and the static layers below the first moving pictures; a kept layer canvas is patched within the box of its changed ops. Both are exact (0 pixels differ), and they took the static draw from 9.0 to 1.2 ms.
- **Measured** (reports/audits/2026-12-08-graphics-frame-budget.md): the reference fortress's still frame 17.2 → 5.8 ms in Chromium, one item hauled 26.3 → 6.8–8.2 ms (two runs); the view changes are over budget and are `T-NEW-iso-new-view-frames.md`; the atlas's memory is `T-NEW-iso-atlas-memory.md`.
- **Expectations changed.** `t1025-level-versions` "a tile changed builds the column again on every level drawn" builds two frames: with T-1035 at most `ISO_LAYER_REDRAWS_PER_FRAME` layers with an older one to stand in are built a frame, and the column has more levels than that.
