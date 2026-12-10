# T-1072 — Silhouette a creature hidden by the terrain in front of it

**Source:** T-1065 (the graphics play-test of 2026-12-10, [report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1065's silhouettes are drawn over the things drawn again over a creature (items, buildings, plants), not over terrain: on the view's level the cut shortens the walls, and the tests of T-942 and T-998 expect a wall to cover a dwarf behind it. On the surface the blocks of a hill a level up, and a tall wall seen from the level below, can still hide a dwarf or a raider entirely.

## What to do

- Decide which terrain hides enough to silhouette over (a block of the level above on the tiles in front, a ramp, a wall standing on the view's level outdoors) and extend the renderer's silhouette pass to it, keeping a wall on the view's level covering what stands behind it.

## Tests

Unit: a dwarf behind a hill's block a level up draws a silhouette over it; a dwarf behind a cut wall on the view's level draws none.
