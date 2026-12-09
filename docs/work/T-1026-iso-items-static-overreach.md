# T-1026 — More items in the static layers: floors before standing pictures

**Source:** [T-1005's work file](../archive/tasks/T-1005-iso-items-cached.md) · **Size:** M · **Needs:** T-1005 · **Status:** open

## Why

T-1005 puts a tile's items in the cached static layer only where that draws them exactly as the moving pass did. On the reference fortress 1,554 of the 1,864 item tiles in view stay moving, so items still add about 1.6–3.3 ms to the frame's build: most item pictures reach past their tile's diamond onto the tiles in front, whose floors the static layer draws after them and over them, or lie beside a wall or a building, whose redraw as an occluder the static layer cannot order against a static item. Buildings and plants share the first limit (a wide picture across a seam is T-989).

## What to do

- Build a chunk's static layer in two sweeps: the flat pictures of every tile (floors, ground overlays, still fluid surfaces) first, then the standing ones (blocks, items, buildings, plants) in painter's order, so a floor in front never cuts what stands behind it; or let an occluder's redraw carry the occluders in front of it.
- Then let an item that reaches past its tile, or stands up, lie in the static layer; keep the moving pass for the rotten heap's flies and the items over a building, a plant or a fluid.
- Measure the reference fortress's frame before and after; every iso golden unchanged, or each moved golden explained.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/layers/terrain.ts` (which pictures are flat), `src/render/iso/layers/items.ts`; 23 › Draw order and › Performance; graphical-mode.md § Map layers.

## Gates

lint, typecheck, docs:check; the T-935, T-940 and T-1005 unit tests; the iso goldens; world hashes unchanged.
