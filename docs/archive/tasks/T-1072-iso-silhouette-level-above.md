# T-1072 — Silhouette a creature hidden by the terrain in front of it

**Closed:** 2026-12-10, in a958b355.

**Source:** T-1065 (the graphics play-test of 2026-12-10, [report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1065's silhouettes are drawn over the things drawn again over a creature (items, buildings, plants), not over terrain: on the view's level the cut shortens the walls, and the tests of T-942 and T-998 expect a wall to cover a dwarf behind it. On the surface the blocks of a hill a level up, and a tall wall seen from the level below, can still hide a dwarf or a raider entirely.

## What to do

- Decide which terrain hides enough to silhouette over (a block of the level above on the tiles in front, a ramp, a wall standing on the view's level outdoors) and extend the renderer's silhouette pass to it, keeping a wall on the view's level covering what stands behind it.

## Tests

Unit: a dwarf behind a hill's block a level up draws a silhouette over it; a dwarf behind a cut wall on the view's level draws none.

## Decisions (made in the work)

- The pictures that hide a creature from a level above are every opaque standing picture of the levels drawn above its level, up to the view's: the terrain (a hill's block, a ramp, stairs, a wall a level up seen from below) and the things (items, buildings, plants), on the tiles whose pictures may reach the creature's box (a tile's diamond, `REACH_UP_LEVELS` above it and `REACH_SIDE_PX` to its sides). A block a level up behind a creature that covers its head (levels are drawn bottom to top) counts as well, so the head shows.
- The terrain of the creature's own level is never silhouetted over, outdoors or under the cut: a wall of its own level is a level tall (`ISO_LEVEL_PX`, shorter than a creature's `ISO_OBJECT_PX`) and hides no more than its legs, and the T-942 and T-998 tests keep a wall covering what stands behind it. Fluids are not either.
- One threshold over all of them: the things of its level and the pictures above together must hide `ISO_SILHOUETTE_MIN_HIDDEN` (any share for the focus, T-1071).
- A silhouette over a picture of a level above is drawn among that level's moving pictures, keyed just after the picture, and its box is treated as a moving picture of that level: the standing pictures of that level in front of the picture are drawn again over it, clipped to the box, so what stands in front still covers it.
- The test builds an outdoor floor with a hill's three blocks a level up in front of the dwarf (view on the hill's level), and the cut-wall case of T-998 on the view's level.
- Frame cost (measure.yml graphics, GitHub Chromium, played fortress, still frame): this change 5.68, 7.39, 5.94, 5.27 ms (runs 48533422583, 48533955237, 48535095643, 48535107813) against master 5.33, 7.43, 6.64 ms (48533948828, 48535101725, 48535113994): within the runners' spread, no cost to see.
