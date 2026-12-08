# T-930 — The steep projection, the camera, the cut rule and picking math

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Pure modules with no app wiring; runs in parallel with the other foundation tasks.

## Why

The graphical map is drawn in the projection the owner kept from T-921's demo: the 45° diagonal camera pitched up, a 32 × 24 floor diamond, a level 10 px tall, things standing 15 px tall, the plain cut ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Projection, The cut, Draw order, Picking). Every other map task builds on this math, so it comes first and alone, with no canvas in it.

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
