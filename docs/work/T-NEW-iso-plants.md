# T-NEW — Trees, saplings, shrubs and crops on the graphical map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3. Owns `layers/plants.ts`; parallel with the other layer tasks.

## Why

Woods by species and season, crops by stage ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Plants).

## What to do

- `layers/plants.ts`: trees by `plant:<id>` in the season of the calendar and their two shapes by tile hash, drawn into the level above as 23 › Draw order says; saplings, shrubs with and without fruit; crops by growth stage, the ready sparkle on the 500 ms clock, withered crops; the plant shades of step 2.
- The shared pictures by kind (`plant-kind:<kind>`: broadleaf, conifer, fungus cap, sapling, bush, crop sprout) in `render/sprites/art/plants-base.ts`; the plants' own art is T-NEW-art-plants'.

## Files

Owns: `src/render/iso/layers/plants.ts`, `src/render/sprites/art/plants-base.ts`.

## Spec

Written: 23 › Plants.

## Tests

Unit: a crop at each stage, a ready crop sparkles only off Reduced motion, a tree changes with the season, a tree hides the tile behind it and not the one in front. Golden `iso-woods` (the played fixture's forest edge in summer and in winter).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
