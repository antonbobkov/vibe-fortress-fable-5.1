# T-1069 — The grass is a quilt of hard-edged squares

**Closed:** 2026-12-10, in eaac5839.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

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

## Decisions

- Smooth tone, not a per-pixel dither: the graphical map's outdoor grass colour is `SurfaceVariety.grassTone`, the patch field read as a place between the biome's grass tints (each tint at the middle of its glyph band), blended between the two nearest in `ISO_GRASS_TONE_STEPS` (6) steps, at `ISO_GRASS_TONE_STRENGTH` (0.75) of `GRASS_TINT_ALPHA` on every tile. The glyph map's per-tile strength (none, half or whole by tile hash) is what made most of the quilt: neighbours a third of the time 0.275 apart. With it gone and the tints blended along the field, neighbouring tiles differ by 2 in a channel at the median and 12 at the 99th percentile in the temperate grassland (the glyph map's: 12 and 35), under the grass texture's own grain.
- Why not the dither the work file sketched: a per-pixel blend toward a neighbour's tint needs one more sprite op on every side where two colours meet (with per-tile strengths, most sides), which would double or triple a meadow chunk's ops, and the light quarter-steps of T-1059 rebuild every layer a few times an evening. The smooth tone adds no op and keeps the colours a small set (each a tint of the grass frames).
- A tile deep in a patch is drawn in that patch's tint at 0.75 × `GRASS_TINT_ALPHA`, the middle of the glyph map's three strengths. A flower tile takes the tone too (it took the untinted base before, which stood out as a square). Glyph mode is unchanged.
- Spec: 23 § Terrain pictures and § Tuning constants.
