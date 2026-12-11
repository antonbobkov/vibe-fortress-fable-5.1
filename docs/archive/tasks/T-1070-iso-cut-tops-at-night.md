# T-1070 — Cut rock tops stay daylight-bright at night

**Closed:** 2026-12-10, in 1dfc5e20.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** decide · **Status:** open

## Why

A block cut by the view's level is drawn as its cut top (the grey hatched slab of `CUT_TOP`), and the cut tops are not dimmed by the night step that dims the outdoor ground round them. On a surface view at night the hill rising beside the fortress becomes the brightest thing on screen: a pale grey-violet field of hatched diamonds beside a dark land, brighter than the dwarves. By day the same slab sits in the scene.

- Clip: `npm run record -- --fixture played-halls --ticks 120 --every 2 --zoom 2 --size 640x400 --center 23,13,32 --stills 6 --out out/t-gfx-playtest-shots/halls-gloam-fight.png`
- Stills: `out/t-gfx-playtest-shots/halls-gloam-fight-frames/000.png` (the right half), `out/t-gfx-playtest-shots/halls-winter-frames/010.png` (by day).

## What to do

- Decide whether a cut top is "map furniture" (always one colour, so the player sees where the rock is) or ground (lit as the outdoors is when the column above it is open to the sky). Recommended: dim an outdoor column's cut top by the outdoor lighting steps, and keep an underground one undimmed, as 23 § Lighting does for tiles.

## Decisions

- (The orchestrator.) A cut top is ground, not map furniture: an outdoor column's cut top is darkened by the outdoor lighting steps (night, a gloomy day, fog), an underground one is not, as 23 § Lighting does for tiles.
- An outdoor column's cut top is one whose tile above, the tile the cut takes away, is outdoor: a hill rising a level over the view's level, or the first level under open ground. A cut deeper under the rock than that is underground and keeps its colour. Its faces take the same light as its top.

## Tests

Unit: at night an outdoor cut top is drawn darker than by day; an underground one the same. Graphics goldens at night with cut tops re-recorded and named.
