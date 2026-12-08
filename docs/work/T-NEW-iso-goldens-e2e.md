# T-NEW — Graphics mode: picture goldens of every layer, the e2e suite and the screenshot tool

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-iso-in-game, T-NEW-iso-marks, T-NEW-iso-fluids-fire-weather, T-NEW-iso-buildings, T-NEW-iso-items, T-NEW-iso-plants, T-NEW-iso-creatures, T-NEW-iso-overlays · **Status:** open

Phase 5. Runs when the map layers have merged; parallel with the art and interface tasks.

## Why

Each layer task added its own golden; this task covers the whole: the graphical mode as a player meets it, and the tools to look at it.

## What to do

- Goldens at the four turns and two zooms of three scenes (the surface, the halls, a raid) on the played and reference fixtures, every layer drawn.
- E2E in graphics mode (`?display=graphics`), each saving its screenshot: `graphics-boot`, `graphics-designate` (from T-NEW-iso-in-game), `graphics-build-and-stockpile`, `graphics-panels`, `graphics-quick-save-load` (the world hash equal before and after, and equal to the same steps played in glyph mode), `graphics-switch` (switching mid-game keeps the centre, the level, the panel and the hash).
- `npm run screenshot -- --display graphics` through the raster backend, and the gate report's screenshots in both modes (`testing-strategy.md` § E2E harness).

## Files

Owns: `test/golden/iso/` (new scenes), `test/e2e/graphics-*.spec.ts`, `scripts/screenshot.mjs`, `src/app/screenshot.ts`'s graphics path, `docs/process/testing-strategy.md` (§ Golden tests and § E2E harness list the new files).

## Spec

Edit `testing-strategy.md` § Golden tests and § E2E harness for the graphics goldens and specs.

## Tests

As above.

## Gates

lint, typecheck, docs:check; the goldens and the e2e specs above; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
