# T-1064 — Trees and shrubs stay summer-green on fresh snow

**Closed:** 2026-12-10, in eaac5839.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

A plant's look follows the season (`art/plants.ts`: spring … winter, and a shrub's winter look), not the snow on its tile. Snow outside winter (a spring snowfall on a cold site, the `snow` scene) lays a white field round trees in full green leaf and bushes in fruit, with no snow on them. It looks pasted together.

- Clip: `npm run record -- --fixture reference-fortress --scene snow --ticks 200 --every 2 --zoom 2 --size 640x400 --center 52,88,27 --stills 10 --out out/t-gfx-playtest-shots/ref-snow.png`
- Still: `out/t-gfx-playtest-shots/ref-snow-frames/050.png`; also `out/t-gfx-playtest-shots/pf-snow-frames/100.png`.

## What to do

- Draw a tree, sapling or shrub whose tile is snowed with a snow cap: the art already has `snowOn` (`art/plants.ts`) for winter; add a `snowed` state (or an overlay sprite) the plants layer picks when the tile has `snow`, whatever the season.
- Glyph mode unchanged.

## Tests

Unit: a tree on a snowed tile in spring draws white pixels on its crown; on an unsnowed tile none. Graphics goldens with snowed trees re-recorded and named.

## Decisions

- A tree, sapling or shrub whose tile is snowed (and not ashen) wears snow whatever the season. In winter its winter look as before; out of winter new states: `<season>-<shape>-snow` for trees, `sapling-snow`, `snow-fruit` and `snow-bare` for shrubs, each its season's look with a cap of fresh snow on its upper edges (`snowCap`: three pixels deep on a crown, two on a sapling and a bush, its lower edge lumpy by hash), and a dusting on twigs and stalks for the shrubs that take a dusting in winter. Cavern patches take no snow. The thin winter rim (`snowOn`) was too faint at zoom 2 on a summer crown, so the snowed states draw the thicker cap.
- 7 frames more per tree species, 2 per shrub (and their kinds' copies): about 120 frames of the atlas's 7,329, and 93 small terrain frames.
- Spec: 23 § Plants.
