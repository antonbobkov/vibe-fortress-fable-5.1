# T-1051 — The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item

**Source:** [the frame budget's measurement](../../reports/audits/2026-12-08-graphics-frame-budget.md) (T-968) · **Size:** M · **Needs:** T-968 · **Status:** open

## Why

The graphical map's still frame and a frame with an item hauled now keep within 8 ms on the reference fortress. The frames after the view changes do not. Measured in Chromium on GitHub's runners at 1920 × 1080 and zoom 3:

- **After a quarter turn:** 86.7 ms for the first frame, then 22–42 ms for three more. A turn has no older layer of its places to stand in, so every layer in view is built in the first frame (47 ms of building in Node). The canvas backend then draws the layers past its `ISO_LAYER_REDRAWS_PER_FRAME` op by op, for three frames.
- **After a level down:** 22.9, 9.8 and 11.4 ms for the first three frames.
- **After a new season or a light step:** most of ten frames take 8–13 ms. Eight layers, or 1,500 ops past the first, are built a frame, and their canvases drawn.
- **One item hauled a tile every frame:** 6.8 and 8.2 ms on two runs. The rebuild of the item's surface chunk (1.3–2.2 ms) and the moving pass's loop over the cut's tiles and its redraws leave no margin.

## What to do

- Let a turn and a level change spread their builds too. One way: draw the last frame's picture, scaled and placed for the new view, or the old turn's layers, until enough new layers are built. Another: build the next turn's layers for the chunks nearest the centre ahead of time, in frames with time to spare. Choose by what the player sees in the first frames, and record the choice in 23 › Performance.
- Measure the cost of a layer's canvas draw and of its build, and set `ISO_LAYER_REDRAWS_PER_FRAME` and `ISO_LAYER_BUILD_OPS_PER_FRAME` so that a light step's frames keep within 8 ms on the reference fortress.
- Give the hauled-item frame a margin: build again only the tiles whose items changed (13's signal names chunks), or a smaller part of the chunk; trim the moving pass's per-tile loop and its redraws.
- Measure with `measure.yml -f suite=graphics`: the turn, level-down, season and moved cases of `test/perf/graphics-frame.ts`.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/layer-cache.ts`, `src/render/iso/backend-canvas.ts`, `src/render/iso/backend-composite.ts`, `src/render/constants.ts`; 23 › Performance and Tuning constants; performance-budget.md § Rendering budget.

## Gates

lint, typecheck, docs:check; the iso unit tests; every iso and render golden byte-identical; the `graphics` suite on GitHub, its pixel comparison at 0.
