# T-1198 — The puddles on wet grass read as brown dirt or blood, not water

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 5) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

On one wet grass tile in `ISO_PUDDLE_ONE_IN` (3) the terrain layer draws `tile:floor/puddles` tinted in the mud colour (23 § Graphical mode › Terrain). On the darkened meadow they are small red-brown blots, a few to a tile, with no highlight: they read as dirt, dung or spatter, not as standing water. After a rain they cover a third of the surface for days.

- `out/t-playtest-11-shots/p03-d10-z2.png`, crop `k-wet-meadow-crop.png` (zoom 2, by day);
- `u03-wagon-z4.png` (zoom 4, by night): brown splotches round the logs;
- `y02-d20-z1-day.png` (the scripted fortress `pt11-a`, day 20, zoom 1): the dots over the top of the map;
- `y09-raid-d115-z2-frames/040.png` (`pt11-a`, the raid of day 115 at night): the meadow round the raiders speckled with them.

## What to do

Mock-ups first (the `pt11-a` meadow after rain at zooms 1, 2 and 4, by day and night), then the owner or the orchestrator picks:

- **A.** Water, not mud: the puddles in a dark grey-blue with a one-pixel pale glint on their far edge (the sky's reflection), darkened at night as the ground is.
- **B.** Fewer and larger: one tile in 8, one puddle a tile, in the mud colour lightened a step toward grey, so it reads as a wet patch.
- **C.** No puddles: the wet tone alone says the meadow is wet.

Glyph mode unchanged.

## Spec

23 § Graphical mode › Terrain (the wet grass sentence); § Tuning constants (`ISO_PUDDLE_ONE_IN`).

## Tests

Unit (`test/unit/render/iso/`): the puddle picture's tint is the chosen colour; graphics goldens with rain in view move, glyph goldens and world hashes do not.
