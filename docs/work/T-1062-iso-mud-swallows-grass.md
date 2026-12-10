# T-1062 — Two hours of rain turn the whole meadow to brown mud at once

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

06 sets `mud` on every exposed soil floor from the second rain or storm hour (06 § Weather), and 23 draws a floor that mud covers as the mud surface alone. So at one hour's weather tick every grass tile in view turns from green to churned dark brown in a single frame: in the clip below the meadow goes from grass to a mud field between two frames. It reads as a bug, and a rainy spring makes the whole surface brown for days.

- Clip: `npm run record -- --fixture played-fortress --skip 800 --scene dig --ticks 900 --every 6 --zoom 2 --size 640x400 --center 60,84,27 --stills 10 --out out/t-gfx-playtest-shots/pf-chop-day.png`
- Stills: `out/t-gfx-playtest-shots/pf-chop-day-frames/130.png` (grass) and `140.png` (mud everywhere).

## What to do

- In graphics mode, draw mud over a grass floor as wet grass: the grass texture darkened, with the mud's puddles on a share of the tiles picked by the tile hash (about one in three), so a wet meadow stays a meadow. Bare soil keeps today's full mud.
- Optionally stagger the change by tile hash over the hour so it spreads rather than flips.
- Glyph mode unchanged.

## Tests

Unit: a grass tile with `mud` draws mostly grass colours; a bare soil tile with `mud` draws the mud texture. Graphics goldens with mud re-recorded and named.
