# T-1136 — A level shown the first time without a lag

**Closed:** 2026-12-12, in eb0c7b99.

**Source:** the owner's play-test of the live game in graphics mode (2026-12-12): "When I scroll to a new layer for the first time there is a lag." · **Size:** M · **Needs:** none · **Status:** open

## Why

A level change on the graphical map holds the view last drawn while the new view's layers are built and drawn into the canvas backend's keeping ([T-1051](../../work/T-1051-iso-new-view-frames.md)): on the reference fortress the new view shows from frame 24 (0.4 s at 60 Hz), longer on a slower machine. A level visited before shows at once, since its layers are kept. Every layer is keyed by the view's level, so the nine levels a view draws are all built again for a level next to it, though a probe of the reference and played fixtures (zoom 2, levels 24–31) found that only the view's level and the one under it come out different: every level further down draws the same pictures from both views, and with the view above the hill every layer is the same.

## What to do

- While the view is settled, build the layers of the views a level up and a level down ahead, within a small budget a frame on the game's clock, the way the level last changed first; hand them to the canvas backend to draw in settled frames, within a share of its canvas budget. A level change then finds them built and drawn and only makes the new view ready.
- A layer built whose pictures come out as those of the layer last built for its chunk, level and turn shares that layer's lists and key, so the backend draws nothing for it (and keeps no second canvas).
- Measure with `measure.yml -f suite=graphics`: the frames after a level down and a level up from a view still 3 s (new cases of `test/perf/graphics-frame.ts`), base and change.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/backend-canvas.ts`, `src/render/iso/draw-list.ts`, `src/render/iso/painter.ts`, `src/render/constants.ts`; 23 › Performance and Tuning constants; graphical-mode.md § Draw lists and backends; performance-budget.md § Rendering budget.

## Gates

lint, typecheck, docs:check; the iso unit tests; every iso and render golden byte-identical; the `graphics` suite on GitHub, its pixel comparison at 0.
