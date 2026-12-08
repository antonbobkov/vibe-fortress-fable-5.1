# T-930 — The steep projection, the camera, the cut rule and picking math

**Closed:** 2026-12-07, in 86714181.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Pure modules with no app wiring; runs in parallel with the other foundation tasks.

## Why

The graphical map is drawn in the projection the owner kept from T-921's demo: the 45° diagonal camera pitched up, a 32 × 24 floor diamond, a level 10 px tall, things standing 15 px tall, the plain cut ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Projection, The cut, Draw order, Picking). Every other map task builds on this math, so it comes first and alone, with no canvas in it.

## What to do

In `src/render/iso/` (new):

- `projection.ts`: `IsoProjection` over the basis `a = (16, 12)` per `u`, `b = (−16, 12)` per `v`, `c = (0, −10)` per level, and the object basis with `c = (0, −15)`. The four turns, world ↔ view for tiles and for continuous points (the mock's `worldOf`, `viewOf`, `viewOfC`, `worldOfC`), `project(x, y, z) → (sx, sy)` and `unproject(sx, sy, plane) → (fx, fy)` at a height. Integer zoom scales `ISO_ZOOM_LEVELS`.
- `camera.ts`: `IsoCamera { centre (fx, fy), z, turn, zoom }`; `pan` by a screen arrow (one tile along the screen direction), `panPx` for drags, `changeZ` keeping the ground under the view's centre (the mock's `stepLevel`), `turn` keeping the centre tile (the mock's `rotate`), `zoomAt(delta, px)` keeping the point under the pointer, `clamp` so the centre stays on the map, and the round trip to the glyph camera (`fromGlyph(camX, camY, cols, rows)`, `toGlyph(cols, rows)`) of graphical-mode.md § The camera. `cursorStep(dx, dy, turn)`: an arrow turned 45° clockwise onto the diamond's edges (23 § Graphical mode › Keyboard).
- `cut.ts`: the cut rule over a structural map interface (`kindAt`, `flagsAt`, `fluidAt`, `inBounds`, `index`): for a view level `z`, the levels drawn (`z` down to `z − ISO_LEVELS_BELOW`), whether a tile below `z` is drawn and which of its faces show (top, +u, +v), and the column test it rests on (open and see-through up to `z`). The view's own level is drawn whole.
- `order.ts`: the draw-order key of a tile and of a thing on it (`u + v` within a level, levels bottom to top, and the within-tile order of 23), and the occluders in front of a tile (the three tiles with a larger key that a 15 px sprite can reach).
- `picking.ts`: `pickTile(px, py, camera, map)` by the drawn surface: from the view level, a solid block's top plane at `z + 1` first, then the floor plane at `z`, then each level below through the cut; the answer is always the column's tile on the view level. `pickSprite` takes the sprite boxes the renderer reports and returns the topmost.

Constants, appended at the end of `src/render/constants.ts` under a `// Graphical mode: projection` heading: `ISO_TILE_W` 32, `ISO_TILE_H` 24, `ISO_LEVEL_PX` 10, `ISO_OBJECT_PX` 15, `ISO_ZOOM_LEVELS` 1, 2, 3, 4, `ISO_LEVELS_BELOW` 8, `ISO_AUTO_MIN_TILES` 24. The values are 23 § Tuning constants'.

## Files

Owns: `src/render/iso/projection.ts`, `camera.ts`, `cut.ts`, `order.ts`, `picking.ts` (all new), the end of `src/render/constants.ts`. Touches nothing else.

## Spec

Written: 23 § Graphical mode › Projection, Camera, The cut, Draw order, Picking, Keyboard; § Tuning constants. Edit only where the code must differ.

## Tests

`test/unit/render/iso/`: projection and unprojection round trips at every turn and zoom; four quarter turns return the camera; `changeZ` keeps the centre's ground; `zoomAt` keeps the pointer's point; the glyph round trip keeps the centre tile; `cursorStep` reaches every tile (no parity trap); the cut on hand-made maps (a shaft, a pit's walls, a glass floor, an undiscovered tile, the view level drawn whole); picking a wall's top picks the wall, not the floor in front, at every turn; picking through a shaft answers the view-level tile.

## Gates

lint, typecheck, docs:check, the new unit tests; every golden byte-identical. No sweep.

## Decisions

Made while building it, after rebasing onto the spec (23 § Graphical mode). Nothing here contradicts 23; these are details 23 leaves to the code, and no spec text was written (T-928 owns it).

- **Values from 23, not this file:** `ISO_AUTO_MIN_TILES` is 20 (23 § Tuning constants), and `Auto` measures the view's width only (`autoZoom(viewW)`), 1 when no scale fits. The within-tile order is 23's (terrain, fluid, ground overlays, items, building, plant, creatures, projectile, effects); the cursor and the marks are not tile layers.
- **The camera holds a ground point,** `(fx, fy)` on the floor plane of `z`, not a pixel offset, so a turn changes only `turn` and a level change only `z`: both keep the centre by construction. The centre is clamped between the middles of the map's edge tiles. The screen origin is rounded to a whole pixel, so tile corners on whole planes land on whole pixels at every zoom; `zoomAt` keeps the pointer's point within a pixel.
- **The camera is key-agnostic** (D-254 moved the turn keys to `Ctrl+←` / `Ctrl+→`): `turnBy(±1)` (the field is `turn`, so the method is not), `pan(dx, dy)` moves one diamond width (`ISO_TILE_W`) across or one height (`ISO_TILE_H`) down per step, a whole view step, so a centre on a tile's middle stays on one.
- **Solid** in the cut means a wall, a fortification or any undiscovered tile (`isBlock`); see-through is a discovered open tile, with or without fluid, or a glass floor (`isSeeThrough`). The cut's top of a discovered block on the view level is the cut (`CUT_SECTION`) when the tile above is not `open`; an undiscovered tile never shows the cut. A neighbour off the map counts as not solid, so the map's sides show their faces on every level drawn (the diorama edge of T-921's mock).
- **The cut's structural map** adds `isGlass(i)` to the five readers the task named; `MapReader` already has it.
- **Picking walks the line of sight** level by level and cell by cell, testing what the cut draws (a block's top or face, a floor's surface), so it agrees with the painted picture pixel for pixel: the unit tests paint every drawn surface in draw order on jumbled maps and compare at every turn. A face seen below the view's level answers the open column it faces (its `+u` or `+v` neighbour), so every pixel of a shaft's or a pit's mouth picks the shaft or the pit; a face on the view's level answers its own block. Where no drawn surface lies under the pixel, the tile on the view's floor plane answers; off the map, null. Ramps and stairs are picked by their surface on the floor plane, as floors.
- **Occluders** (`OCCLUDERS`) are derived from the geometry (the tiles in front whose block overlaps a thing's 15 px box) and come out as 23's three; a thing below the view's level needs no more, since the levels above it are drawn after it.
- **The cut caches** each column's lowest seen level until `setView` is called again, once a frame.

## Result

The five modules and their 38 unit tests; CI run 48006280538 on the branch green (`npm test` in four shards, e2e 47 passed), so every golden is byte-identical. No follow-ups.
