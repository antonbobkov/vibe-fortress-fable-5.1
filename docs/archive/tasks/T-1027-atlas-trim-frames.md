# T-1027 — The sprite atlas packs each frame trimmed to what it draws

**Closed:** 2026-12-08, in 1c019d67.

**Source:** [T-976's work file](T-976-sprite-mirror-light.md) · **Size:** M · **Needs:** T-976 · **Status:** open

## Why

T-976 draws the mirrors of two-drawing sprites lit by side again, so the light stays on the left: 911 frames more, nearly all workshop pieces of 34 × 72 px, most of each frame empty. The game's atlas went from 8 pages (32 MB) to 10 (40 MB) of the 64 MB that performance-budget.md allows for pages and tinted frames. T-977's accent and glow layers are frames of the full size too, though they hold a few pixels.

## What to do

In `src/render/sprites/atlas.ts`: pack each drawn raster cropped to its drawn bounds, with its `FrameRef`'s size and anchor moved to match, so every consumer that places a frame by its anchor (both backends, `opBounds`, the creatures' picking boxes, `pixels` compositing the layers by their anchors) is unchanged in what it draws. `pixels(ref)` keeps answering the whole frame at its def's size, so the interface's icons and the world map's pictures are untouched. Measure pages before and after.

## Tests

The atlas's pages, before and after, in the commit; every iso picture golden byte-identical (the drawing does not change); a trimmed frame and an untrimmed one draw the same pixels through the raster backend.

## Outcome

A frame's `FrameRef` keeps its whole size and anchor and gains `cut`, where its packed pixels lie in the frame as shown: the items, buildings and creatures layers measure frames by `pixels(frame)` with `frame.anchor`, so moving the anchor to the cut would have changed them, and those files were not this batch's. The backends draw each layer's cut at its place (`packedPixels`), and the tint cache tints the cut. The game's atlas: 11 pages (44.0 MB) before, 4 pages (16.0 MB) after; every picture golden byte-identical.

Gates: lint, typecheck, docs, strings, interface; the render, graphical UI and golden tests locally; CI run 48231089144 green (npm test in four shards, e2e: 55 passed).
