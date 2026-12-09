# T-972 — One `TilePoint` for the map seams

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-933](T-933-map-marks-seam.md) · **Size:** S · **Needs:** T-933 and the mode-setting task merged · **Status:** open

## Why

`render/map-marks.ts` declares its own `TilePoint` because `render/map-view.ts`, where graphical-mode.md puts it, belongs to the mode-setting task, which ran at the same time. `ui/panels/designate.ts` has a third with the same shape. They are interchangeable but three declarations of one thing.

## What to do

- `render/map-marks.ts` imports `TilePoint` from `render/map-view.ts` (and may re-export it); its own declaration goes.
- `ui/panels/designate.ts` re-exports the same type instead of declaring it, so every importer keeps its import.

## Tests

Typecheck; every golden byte-identical; `test/unit/ui/t933-map-marks.test.ts` unchanged.
