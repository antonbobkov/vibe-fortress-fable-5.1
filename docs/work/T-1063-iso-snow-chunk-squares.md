# T-1063 — Snow falls and melts in 16-tile squares with ruler-straight edges

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

06 covers and melts snow by chunk column, `SNOW_CHUNKS_PER_HOUR` columns an hour, every exposed tile of a column at once. The graphics map draws exactly that: a 16×16 block of ground turns white in one frame, and a snowed field ends in a straight line along the chunk's edge with green grass on the other side. From the iso camera the squares are obvious; it looks like a texture failing to load.

- Clip: `npm run record -- --fixture reference-fortress --scene snow --ticks 200 --every 2 --zoom 2 --size 640x400 --center 52,88,27 --stills 10 --out out/t-gfx-playtest-shots/ref-snow.png`
- Stills: `out/t-gfx-playtest-shots/ref-snow-zoom3-frames/003.png` (the far bank green, the near bank white, the line straight), `out/t-gfx-playtest-shots/ref-snow-frames/050.png`.

## What to do

- In graphics mode, feather snow at its edge: a snowed tile beside an unsnowed one (and the unsnowed one beside it) draws a dithered partial cover, by tile hash, so the edge is ragged.
- When a column's snow changes, let each tile take it over a few frames by its hash (presentation only), so a whole square does not pop at once.
- Glyph mode unchanged; the rule in 06 unchanged.

## Tests

Unit: an unsnowed grass tile whose neighbour is snowed draws some snow pixels; a tile far from any snow draws none. Graphics goldens with snow re-recorded and named.
