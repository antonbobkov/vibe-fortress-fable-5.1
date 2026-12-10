# T-1099 — Every tree stands on its own bare diamond: a forest reads as potted plants

**Source:** the second graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest-2.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

A plant stands on the ground of its tile: its grass, else the floor of the soil or rock below (23 § Scene). A tree's tile carries no grass, so each tree is drawn on a dark brown (soil) or grey (rock) diamond in the middle of the green meadow. In a forest that is a regular checkerboard of bare squares, one per tree, the trees looking planted in pots; at zoom 1 to 2 it is the most visible pattern of a wooded embark after the cut. The glyph map draws a tree on its own black cell, so the gap is not new, but the picture makes it a hard-edged square.

- Reproduce: the new fortress of seed `playtest-2` (as in `T-1097-iso-cut-soil-quilt`), the first view; close-up `npm run record -- --save <exported save> --center 44,6,30 --zoom 4 --size 960x600 --ticks 2 --every 1 --stills 1 --out out/tree-plots.png`.

## What to do

- Draw the ground under a tree or shrub on an outdoor grassed neighbourhood as grass (the tile's patch tone, as T-1069 does), with a small soil patch at the trunk's foot that fades into it, rather than the whole bare diamond. A tree on bare rock or soil with no grass near keeps its ground.
- Glyph mode unchanged.

## Tests

Unit: a tree on a meadow draws grass on at least three quarters of its tile's ground pixels; a tree on bare soil draws soil as today. Surface goldens re-recorded and named.
