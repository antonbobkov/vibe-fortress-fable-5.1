# T-1065 — Dwarves vanish behind the wagon, workshops and trees

**Closed:** 2026-12-10, in d1d9f11a.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

The steep camera puts tall things (the wagon, a workshop's chimney and racks, a tree's crown, a wall a level up) in front of the tiles behind them, and a creature there is drawn under them and not seen at all. Following a dwarf with the camera (`--follow`) shows an empty wagon roof for seconds at a time; in a fight a raider behind a tree is invisible. Only glass shows a creature through (23 § Draw order).

- Clip: `npm run record -- --fixture played-fortress --skip 800 --ticks 120 --every 1 --zoom 3 --turn 1 --size 480x320 --follow Hallveig --stills 6 --out out/t-gfx-playtest-shots/pf-follow-turn1.png`
- Stills: `out/t-gfx-playtest-shots/pf-follow-turn1-frames/030.png` (the followed dwarf is under the wagon, the centre of the view), `090.png` (a dwarf under a tree's crown).

## What to do

- After the moving pass, draw the hidden part of each dwarf, hostile and the followed or selected creature again over the pictures in front of it as a silhouette: its outline (or its picture at low alpha, dithered) in its state colour, as strategy games do. Only the pixels an occluder covered, not the creature's own tile's floor.
- Not for items, plants or tame animals (too much noise).
- The picking boxes stay as today (a click on the silhouette picks the creature).

## Tests

Unit: a dwarf placed behind the wagon on a test world leaves pixels of its silhouette colour inside the wagon's picture; a dwarf in the open draws no silhouette. Graphics goldens where a creature is behind something re-recorded and named.

## Decisions (made in the work)

- Silhouettes are for fortress dwarves (in their state colour, normal included) and hostiles (in `hostile`). The followed or selected creature is not plumbed into the renderer today; that is left to a follow-up (T-1071-iso-silhouette-selected).
- The occluders are the things drawn again over a creature: items, buildings and plants. Terrain (a cut wall, a block in front) and fluids are not: the cut already shortens the walls on the view's level, and a wall a level up is a follow-up (T-1072-iso-silhouette-level-above).
- A silhouette is drawn only when the things hide at least `ISO_SILHOUETTE_MIN_HIDDEN` (0.25) of the creature's picture, so a barrel at a dwarf's feet draws none. Its edge is drawn whole and its inside at `ISO_SILHOUETTE_FILL_ALPHA` (0.35), dimmed by the tile's light as the state ring is.
- Each silhouette is a draw op of its own (`silhouette`: the creature's frames masked by the thing's sprite op), placed right after the thing it is drawn over, so a picture in front of that thing still covers it. The backends work out its pixels once per frame pair and keep them.
- Picking is unchanged: the thing's tile answers where the thing is drawn.
- The test uses a grove of three oaks in front of the dwarf in place of the wagon (the same occluder path; a wagon needs the buildings system in a unit world).
