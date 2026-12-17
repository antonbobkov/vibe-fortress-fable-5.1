# T-1284 — Engraved walls at the cut read as stone cabinets

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 6) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

An engraved wall (`tile:wall/engraved`, carved from the smoothed wall in `src/render/sprites/art/tiles.ts`) is drawn with black outlines and sunken panels on its faces. In Silverstair's hall (z26, zoom 3), the engraved walls between the dining hall and the hearth stand out of the wall line as separate blocks, each with a panelled front: they read as stone cabinets, dressers or furniture, not as a carved part of the wall (`reports/audits/2026-12-16-playtest-21/engraved-walls-furniture.webp`). A run of them breaks the wall into a row of objects, so the room's outline is harder to read than with plain smoothed walls.

Engraving is the reward for a grown hall; it should look richer than a smoothed wall, but still like a wall.

## What to do

Mock-ups of the same hall at zoom 2 and 3, then a pick:

- **A.** Keep the panels but drop the black outline between neighbouring engraved walls, so a run of them reads as one carved wall.
- **B.** Carve the engraving as a lighter relief (a band of motifs) in the face of the smoothed wall, with no frame round it.
- **C.** Keep it.

## Spec

23 § Terrain pictures (the engraved wall), if its description changes.

## Tests

Goldens with engraved walls, if a change is picked.
