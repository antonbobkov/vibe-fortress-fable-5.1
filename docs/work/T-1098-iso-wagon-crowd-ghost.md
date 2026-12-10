# T-1098 — Seven dwarves on the wagon's tile are one white ghost: the first minute shows no dwarves

**Source:** the second graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-2.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

On a new fortress the idle party walks to the wagon and all seven stand on its centre tile (Look on that tile lists the seven, "Idle", and the wagon). The wagon's picture covers them, so each is drawn as its silhouette (23 § Scene, `ISO_SILHOUETTE_MIN_HIDDEN`), white for the normal state, and seven silhouettes on one tile merge into a single white scribble on the planks. For the first minutes of a new game, until a designation gives them work, the map shows the wagon, two dogs and a cat, and no dwarves: a new player cannot count them, tell them apart or click one. Glyph mode shows one `☺` on the wagon, which at least says someone is there.

The pile-up itself is fun and stays (it is logged in `docs/fun-features.md`); this is about reading it.

- Reproduce: the new fortress of seed `playtest-2` (as in `T-1097-iso-cut-soil-quilt`), unpause for 15 seconds, or `npm run record -- --save <exported save> --center 45,5,30 --zoom 2 --size 480x300 --ticks 200 --every 2 --stills 10 --out out/wagon-pile.png`.

## What to do

- Choose one, in 23 § Scene: creatures sharing a tile fan out around its centre (a few pixels each, by their order on the tile), so a crowd reads as a crowd, in silhouette too; or a crowd of more than two on one tile draws one silhouette and a small count badge (`×7`) over it.
- A click on the crowd keeps Look's list of the tile, as now.
- Glyph mode unchanged.

## Tests

Unit: seven dwarves on one tile behind a building draw at least four distinct silhouette outlines (or one with a count badge, by the choice made); one dwarf alone draws as today.
