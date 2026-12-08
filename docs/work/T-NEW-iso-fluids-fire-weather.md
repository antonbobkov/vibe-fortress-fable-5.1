# T-NEW — Water, magma, ice, mist, smoke, fire and weather on the graphical map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3, map content. Owns `layers/fluids.ts` and `layers/weather.ts`; parallel with the other layer tasks and the art batches.

## Why

Rivers, waterfalls, the Sea of Fire and burning halls must read at a glance in graphics mode ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Fluids, fire and weather).

## What to do

- `layers/fluids.ts`: water and magma surfaces at their level's height, the ramps by level band, translucency over the floor at levels 1 and 2, the four flow frames of an active tile (from the scene's `active`), magma's glow, ice as its material, mist and smoke veils, flames on burning tiles.
- `layers/weather.ts`: rain and snow particles over the outdoor columns in view by 23 § Animation's hash, the storm flash, the night and fog steps handed to the layer cache.
- The art for these (water and magma surfaces by band and frame, veils, flames, drops, flakes) in `render/sprites/art/fluids.ts`.

## Files

Owns: `src/render/iso/layers/fluids.ts`, `src/render/iso/layers/weather.ts`, `src/render/sprites/art/fluids.ts`.

## Spec

Written: 23 › Fluids, fire and weather.

## Tests

Unit: a tile at each level draws its band; an active tile animates and a settled one does not; Reduced motion stills both and drops the particles. Golden `iso-river` (the reference fortress's river and channel) and `iso-magma` (a stepped world with the Sea of Fire in view).

## Gates

lint, typecheck, docs:check; the unit test and the two goldens; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
