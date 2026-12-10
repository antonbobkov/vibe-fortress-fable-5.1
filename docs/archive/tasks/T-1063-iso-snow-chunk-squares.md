# T-1063 — Snow falls and melts in 16-tile squares with ruler-straight edges

**Closed:** 2026-12-10, in eaac5839.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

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

## Decisions

- Feathering: where outdoor snow ground (a floor, or the ground under a plant or boulder, with no unfrozen liquid on it) meets outdoor snow ground of the other kind on its level across one of its four sides, the snowed tile draws its surface without the snow and over it `tile:floor/snow-edge` (its cover thinning to half at those sides), and the unsnowed one draws `tile:floor/snow-fringe` over its surface (half covered at those sides, none half a tile in), both in 2 × 2 px clumps by hash with the edge wavering. One animation per set of sides (`m1` … `m15`, the view's +u, +v, −u, −v as bits), three variants: 90 small frames. Ash over snow is not snow. Ramps, walls and liquids are not feathered.
- The neighbours are read in the static pass; a neighbour across a chunk's edge is in another layer, which 03's `TilesChanged` dirties with this one (a tile on a chunk's edge marks the chunk across it), so no new dirty rule.
- Not done: letting each tile of a chunk column take its new snow over a few frames by hash. The static layer is built once per change; staging it needs renderer memory and rebuilds of the changed chunks at each stage. Left to T-NEW Stagger the snow's coming and going (docs/work/T-1075-iso-snow-stagger.md).
- Spec: 23 § Terrain pictures.
