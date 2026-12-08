# T-998 — The occluder re-draw covers a creature standing in front of the occluder

**Source:** [T-942's work file](../archive/tasks/T-942-iso-creatures.md) · **Size:** S · **Needs:** T-942 · **Status:** open

## Why

23 › Draw order: "a moving picture is then covered again by the solid blocks, buildings and trees on the three tiles in front of it on its level". The renderer (`IsoRenderer.level`) lists a level's occluders after **all** of its moving ops. So a block in front of one creature is drawn again over every moving picture of the level, also over a creature standing in front of that block: two dwarves in a hall with a pillar between them, the one behind is covered by the pillar (right) and the one in front loses its head to the pillar behind it (wrong). T-942 found it with a pillar at (4, 4) between dwarves at (3, 3) and (5, 5): 35 pixels of the front dwarf's head were the pillar's. It shows wherever two creatures, or a creature and any other moving picture, stand on either side of a wall, a building or a tree.

## What to do

- In `IsoRenderer.level`, put each occluder tile's ops into the keyed moving list at that tile's key after its own layers (`order.tile(u, v, k) + TILE_LAYERS − 1` plus a fraction, or a key between it and the next tile's), instead of appending them after the sorted moving ops. A moving picture behind the occluder (a smaller key) is then covered by it, and one in front (a larger key) is drawn over it.
- The `DrawLevel.occluders` list becomes empty or goes; the backends draw `moving` as they do. T-935's `t935-occluders.test.ts` keeps its meaning: its marker is covered by the three tiles in front.

## Files

Owns: `src/render/iso/renderer.ts` (`level`), `src/render/iso/draw-list.ts` if `occluders` goes.

## Tests

A unit test: a pillar between two creatures; the one behind is covered where the pillar is drawn, the one in front is drawn whole (every pixel of its picture as it is without the pillar).

## Gates

lint, typecheck, docs:check; the test; the iso goldens move only where a creature stands in front of a block; every file under `test/golden/render/` byte-identical.
