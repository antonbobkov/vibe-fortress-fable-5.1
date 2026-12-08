# T-935 — The graphical map draws the terrain in the cut view

**Closed:** 2026-12-08, in 5d01e671.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-929, T-930, T-931, T-932 · **Status:** open

Phase 2, the map in the game. Starts when the four foundation tasks it needs have merged; nothing else runs in its files.

## Why

The first picture of the graphical map: the terrain of the view's level and the levels below it, cut as [23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The cut says, drawn through a backend-neutral draw list ([graphical-mode.md](../../01-architecture/graphical-mode.md) § Draw lists and backends). Every map content task fills one layer of the renderer this task builds.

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

## Decisions (as done)

- **Ops are in world px.** A `DrawOp` is placed in the projection's pixels at zoom 1 with no camera; the `DrawList` carries the camera's origin and zoom, and the backends map `origin + world px × zoom`. So a cached layer outlives every pan and zoom. Sprite ops carry the atlas `FrameRef`, a tint (the material's colour folded with the light step through `Palette.dim`, null for none) and an opacity; diamonds are `w × h` centred on a point, filled or outlined, and both backends fill them by one pixel rule (`inDiamond`), as runs of whole pixels.
- **The layer key includes the view's level.** The cut decides what a level below shows, so a layer is keyed by `(chunk column, level, turn, light step, view level)`; 23 § Performance and graphical-mode.md say so now. A level change therefore builds the levels' layers again; T-968 measures it.
- **Versions are per chunk column**, all levels: a tile's change can change what is seen below it. A tile on a chunk's edge bumps the chunk across that edge too (a face toward it, a ramp's high side). The events: 23's `TilesChanged`, `FluidsChanged` (chunk ids decoded to columns), `BuildingStateChanged`, `ZoneChanged`, plus `TilesDiscovered` and `BuildingPlaced`, `BuildingCompleted`, `BuildingRemoved`; a building's event marks the chunks within 3 tiles of its position at the next frame, or everything when it is gone. A layer file adds its own events with `registerDirtyRule` (items hauled, crops grown, seasons), so no shared list grows.
- **The layer dispatch.** Each file of `layers/` exports one `TileLayerFn(ctx, tile, pass)`; the static pass (terrain, fluids, overlays, items, buildings, plants) builds a chunk's layer, the moving pass (fluids, overlays, items, buildings, plants, creatures, effects, weather) runs every frame over the tiles each built layer shows (`CUT_SEEN`, not a block), and its ops are sorted by `DrawOrder.thing`. `drawMarks(ctx, marks)` runs once after every level. A layer marks its solid pictures with `ctx.occluding(true)`; after a level's moving ops the renderer lists again the occluder ops of the `OCCLUDERS` tiles in front of each tile with a moving op, in painter's order. graphical-mode.md § Map layers describes it.
- **Chunk order.** A level's chunk layers are listed by their nearest view corner (`u + v`, then `u`); for terrain this is exact. Wide static pictures across a seam are a follow-up (T-989).
- **Canvas backend.** A layer is drawn at zoom 1 into a canvas of its bounds and blitted scaled with no smoothing; at most `ISO_LAYER_REDRAWS_PER_FRAME` (new in `render/constants.ts`, 8, 23's value) layers are drawn into canvases per frame, the rest straight onto the context that frame, so no chunk pops in after a turn. Tinted or mirrored frames come from a `TintCache`. The context's opacity and clip (`globalAlpha`, `save`, `clip`, …) are optional in `IsoCtx`, so a mock without them still runs.
- **Art loading.** The painter loads every module under `render/sprites/art/` with `import.meta.glob` (`ART_MODULES`), so each art batch adds its file only; the goldens and tests import the same.
- **The tile art** (`art/tiles.ts`): blocks are one sprite per finish with the animations `top`, `u`, `v`, one face each, so the layer draws exactly the faces the cut shows; an animation's frames are texture variants picked from the scene's variant hash (`>>> 9`). Keys: `tile:wall/{rough,smoothed,engraved,constructed}`, `tile:fortification/rough`, `tile:undiscovered/rough`, `tile:cut/section` (white hatched, tinted by `mix(CUT_COLOR, material, CUT_TINT)`; `raster.ts` now exports `CUT_TINT` and `CUT_HATCH`), `tile:floor/{rough,smoothed,engraved,constructed,grass}`, `tile:ramp/rough` (`pu`, `pv`, `mu`, `mv`: the high side's view direction), `tile:stair/{up,down,updown}`, `tile:boulder/rough`, `tile:flowers/small`. Rough walls, rough floors and grass have three variants. Greys peak at white, textured surfaces sit at 0.84 so their grain can lift them.
- **Surfaces.** A floor takes the glyph map's colours and precedence (ash over snow over mud over grass and moss; outdoor grass and bare ground varied by `SurfaceVariety` as the glyph map varies them, a flower drawn as `tile:flowers/small` in its colour); the layer tries `tile:floor/<surface>` first and draws the rough floor in the surface's colour until T-945 draws one. A glass floor is its finish's floor at half opacity. The ground under a tree, sapling, shrub or boulder is its grass, else the floor of what lies below it (23 › Terrain pictures says so now). The sky is a diamond in `sky_day` or `sky_night` on an outdoor open tile of the lowest level drawn; the abyss is the background.
- **The painter** builds the atlas on its first frame from the glyph atlas's masks, follows the glyph camera's centre and level (`fromGlyph` over the map rect in cells) at the `Auto` zoom, and draws into the map rect. Its constructor takes `{ ctx, palette, registry, masks, createCanvas, cellPx }`: one call in `app/game.ts` changed.
- **The halls golden.** The played fixture digs nothing below its surface, so `iso-halls` digs a hall by direct setup (`digHalls`: smoothed walls, an engraved floor, a constructed wall with a fortification, a stair shaft, a ramp, a glass floor over a pit, a corridor with a boulder). A fixture with real halls is a follow-up (T-990). Both goldens are 0 ticks after the load, turns 0 and 1; `npm run golden:update -- iso-surface` (or `iso-halls`) writes the hashes and `out/golden-iso/<name>-<view>.png`; a failing view writes `<name>-<view>.actual.png`.
- **Expectations changed.** `t929-map-hole.test.ts`: the placeholder's "fills the map rect with abyss and does nothing else" becomes "fills it with abyss first, then draws the terrain". `t929-display-setting.test.ts`: "no call after the first is over a hole" becomes "no call after the painter's is over a hole", the painter's calls counted by wrapping its `paint`.
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/render test/golden` and the T-929 display tests; every file under `test/golden/render/` and the world hashes unchanged; CI run 48029453227 green on the branch's first base (unit in four shards, e2e 48 passed); rebased onto master ad3d199c (T-957's UI painter beside the map painter in `applySettings`), the same checks and the iso goldens unchanged. Screenshots of a fortress played to day 70 (`three-years-p2-3`, peril 2) at the surface, its hall level and turned, looked at.
