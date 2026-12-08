# T-NEW — Buildings, furniture, workshops and their states on the graphical map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3. Owns `layers/buildings.ts`; parallel with the other layer tasks and the art batches (which supply the pictures by key).

## Why

Workshops, furniture, doors, bridges, levers, traps and the hearth in graphics mode ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Buildings).

## What to do

- `layers/buildings.ts`: each building tile from the scene: the key `building:<id>` resolved through its fallback, the footprint piece by offset and orientation, the facing from the orientation and the camera's turn, the material tint, the stage (planned at half opacity in `text_dim`, the shared scaffold, a wreck darkened), the states of 23 › Buildings, the hearth's pulsing glow, a cage's creature, packed charges.
- The workshops' working loop while a job runs (the scene's `working`).
- The shared art the layer needs before the art batches land: the scaffold (`building:scaffold`) and the generic crate (`building:generic`), in `render/sprites/art/buildings-base.ts`.

## Files

Owns: `src/render/iso/layers/buildings.ts`, `src/render/sprites/art/buildings-base.ts`.

## Spec

Written: 23 › Buildings.

## Tests

Unit: a 3 × 3 workshop at each orientation and turn draws its nine pieces in place; a door draws open while a creature stands in it; a planned building is half-opaque; a building with no art draws its glyph fallback. Golden `iso-workshops` (the reference fortress's workshop row) and `iso-gate` (doors, bridge, lever, traps).

## Gates

lint, typecheck, docs:check; the unit test and the two goldens; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
