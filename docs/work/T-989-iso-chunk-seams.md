# T-989 — Wide static pictures across a chunk seam of the graphical map

**Source:** [T-935's work file](../archive/tasks/T-935-iso-terrain-renderer.md) · **Size:** S · **Needs:** T-939, T-941 · **Status:** open

## Why

The renderer draws each level's static pictures as one cached layer per chunk column, the chunks in painter's order of their nearest corner (`u + v`, then `u`). For the terrain this is exact: a block covers at most its own diamond's column, and two tiles of different chunks that overlap on screen are always drawn in painter's order. A static picture wider than its tile (a tree's crown, a wide workshop piece) can reach across the seam into the next chunk's tiles of the same screen row; where the tile beyond the seam is drawn first in painter's order but its chunk is drawn after, the tile's picture covers the wide one where it should be covered by it.

## What to do

- Once trees (T-941) and buildings (T-939) draw, look at the seams on the iso goldens and in the game at every turn.
- If it shows, either draw a wide picture's part beyond its chunk in the neighbouring chunk's layer, or move wide pictures into a per-level pass drawn after the chunk layers in painter's order (as the moving pass is); measure the cost against the frame budget.

## Files

Owns: `src/render/iso/renderer.ts` (the chunk order and the layer build).

## Gates

lint, typecheck, docs:check; a unit test with a wide static picture on a seam; every file under `test/golden/render/` byte-identical.
