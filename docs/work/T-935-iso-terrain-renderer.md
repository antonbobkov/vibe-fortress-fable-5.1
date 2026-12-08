# T-935 — The graphical map draws the terrain in the cut view

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-929, T-930, T-931, T-932 · **Status:** open

Phase 2, the map in the game. Starts when the four foundation tasks it needs have merged; nothing else runs in its files.

## Why

The first picture of the graphical map: the terrain of the view's level and the levels below it, cut as [23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › The cut says, drawn through a backend-neutral draw list ([graphical-mode.md](../01-architecture/graphical-mode.md) § Draw lists and backends). Every map content task fills one layer of the renderer this task builds.

## What to do

- `render/iso/draw-list.ts`: `DrawOp` (a sprite frame at a pixel with a tint and an opacity, a diamond fill or outline, a line, a dashed line) and `DrawList` with static layers keyed by `(chunk, level, turn, light step)` and a version.
- `render/iso/renderer.ts`: `IsoRenderer.build(frame) → DrawList`: the levels the cut draws, bottom to top; per level the static pass then the moving pass and the occluder re-draw of 23 › Draw order; the layer dispatch calling one function per file of `render/iso/layers/` (`terrain`, `fluids`, `buildings`, `items`, `plants`, `creatures`, `effects`, `overlays`, `marks`, `weather`). This task writes `terrain.ts` and leaves the others as empty functions with their signatures, so each content task fills its own file and touches nothing else.
- `render/iso/layers/terrain.ts`: walls, floors, ramps (rising toward their wall), stairs, fortifications, boulders, the cut top, undiscovered blocks, the natural tops, and the lighting steps.
- `render/iso/layer-cache.ts`: versions by chunk from the render-dirty events the compositor already listens to (`TilesChanged`, `FluidsChanged`, `BuildingStateChanged`, `ZoneChanged`), and `ISO_LAYER_REDRAWS_PER_FRAME`.
- `render/iso/backend-canvas.ts` (layers cached as offscreen canvases, whole-number scaling with no smoothing) and `render/iso/backend-raster.ts` (an RGBA buffer, for Node).
- `render/iso/painter.ts`: replace T-929's placeholder with `IsoMapPainter`; with no camera wiring yet it centres on the glyph camera's centre (T-936 adds the controls).
- `render/sprites/art/tiles.ts`: the base tile art (rough, smoothed, engraved and constructed walls with three textures, the floors of 23 › Terrain pictures, ramps in four directions, stairs, fortification, boulder, the cut top, undiscovered), ported from the mock's `iso.ts` and `sprites.ts` to the steep basis.
- The picture golden harness: `test/golden/iso/` with a JSON of `{ fixture, ticks, centre, z, turn, zoom } → hash of the RGBA buffer`, `npm run golden:update -- iso-<name>` writing the hashes and PNGs under `out/golden-iso/`.

## Files

Owns: `src/render/iso/{draw-list,renderer,layer-cache,backend-canvas,backend-raster,painter}.ts`, `src/render/iso/layers/*.ts` (creates all; writes `terrain.ts`), `src/render/sprites/art/tiles.ts`, `test/golden/iso/`, the `iso-` names in `scripts/golden-update.mjs`.

## Spec

Written: 23 › The cut, Draw order, Terrain pictures, Performance. Edit only where the code must differ.

## Tests

`test/unit/render/iso/`: the draw list of a hand-made map (a room, a shaft, a ramp, a glass floor, an undiscovered pocket) has the ops in 23's order and none for hidden faces; a tile changed bumps only its chunk's layer version; the raster backend draws a known 2 × 2 scene pixel for pixel. Goldens: `iso-surface` and `iso-halls` (the played fixture at the surface and at its hall level, turns 0 and 1).

## Gates

lint, typecheck, docs:check; the new unit tests and the two iso goldens (their PNGs looked at); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
