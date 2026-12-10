# T-1069 — The grass is a quilt of hard-edged squares

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

Natural surfaces vary by patch (23 § Compositor step 2, the value-noise patch field of `SURFACE_PATCH_PERIOD`): each tile takes one of the biome's grass tints at half or full `GRASS_TINT_ALPHA`, chosen per tile. In glyphs that is a soft mottle; drawn as 32 px diamonds, a patch is a block of whole tiles in one flat tint beside a block in another, edged along the tile grid. A meadow, the largest thing on screen at the surface, reads as a patchwork quilt (or a chessboard of olive, yellow and green), and its square edges fight the iso diagonals of everything on it.

- Clip: `npm run record -- --fixture played-fortress --skip 800 --scene dig --ticks 900 --every 6 --zoom 2 --size 640x400 --center 60,84,27 --stills 10 --out out/t-gfx-playtest-shots/pf-chop-day.png`
- Stills: `out/t-gfx-playtest-shots/pf-chop-day-frames/060.png`, `out/t-gfx-playtest-shots/pf-overview-turn2-frames/020.png` (zoom 1).

## What to do

- Blend a grass tile's tint toward its neighbours' near its edges: sample the patch field at the pixel's world place (not once per tile) and dither between the two nearest tints, so patches have ragged, organic edges that cross the tile grid. The tile's grass texture and its flowers stay as drawn.
- Keep the static layer cache (the tint depends only on the place).
- Glyph mode unchanged.

## Tests

Unit: across the edge of two patches the drawn colours change over at least four pixels and not on a tile edge; a tile deep inside a patch draws as today. Graphics goldens of the surface re-recorded and named.
