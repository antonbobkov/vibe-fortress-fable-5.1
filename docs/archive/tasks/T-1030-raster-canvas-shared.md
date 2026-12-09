# T-1030 — One raster canvas for the screenshot tool and the interface's picture tests

**Closed:** 2026-12-08, in fb489cea.

**Source:** [T-967's work file](T-967-iso-goldens-e2e.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

`npm run screenshot -- --display graphics --screen` draws a whole game in graphics mode on `src/app/raster-canvas.ts`, an RGBA canvas with the opacity (`globalAlpha`) and the rectangular clip that the map painter's canvas backend sets. The interface's picture goldens (`test/golden/iso/gui-*`) and the graphical interface's unit tests draw on their own copy, `test/unit/ui/graphical/raster-canvas.ts`, which ignores the opacity and the clip. T-967 left the test copy alone so that the `gui-*` goldens, which other tasks were moving at the time, stayed byte-identical. Two copies of the same canvas drift.

## What to do

- Make `test/unit/ui/graphical/raster-canvas.ts` re-export `RasterCanvas`, `RasterCtx` and `rasterCanvasFactory` from `@app/raster-canvas` (keeping its `fontMasks` helper, or using `fontMasksByChar`), and give `RasterCanvas` the `pixel(x, y)` and `picture()` methods the tests use.
- The interface painter draws nothing with `globalAlpha` or a clip, and the `gui-*` goldens zero the map rect, so they should stay byte-identical; if one moves, read its diff: a move inside the map rect is the canvas backend's opacity now being drawn.

## Files

Owns: `test/unit/ui/graphical/raster-canvas.ts`, `src/app/raster-canvas.ts`.

## Gates

lint, typecheck, docs:check; `test/unit/ui/graphical/` and `test/golden/iso/gui-*.test.ts` green with their goldens byte-identical (or each move explained); every file under `test/golden/render/` byte-identical.

## Done

The test canvas re-exports `@app/raster-canvas`, which gained `pixel` and `picture`; every `gui-*` golden byte-identical through the switch. Gates: lint, typecheck, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (only `iso/gui-units` and `iso/gui-units-portraits` moved; `test/golden/render` byte-identical); CI run 48234303088 green, e2e: 55 passed.
