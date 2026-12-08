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

## Decisions (made in the work)

- **Where an occluder goes in the order.** Each occluder op is keyed at its own tile and **its own tile layer**, half a step before that layer's key (`order.thing(u, v, k, layer) − 0.5`): where the static pass drew it, before that tile's moving pictures of the same layer. Not after all of its tile's layers, as "What to do" proposed: a dwarf standing on a workshop's tile would then be covered by its own tile's tall piece whenever another moving picture stood behind that tile, which 23's within-tile order (the building, then the creatures) does not allow. The static pass records with each occluder op the layer that pushed it (`Context.layer`). 23 › Draw order says so.
- **Which occluders are drawn again** is unchanged: the occluder tiles at `OCCLUDERS` from a tile with a moving picture, each once. Only their place in the list moved.
- **`DrawLevel.occluders` stays, always empty.** The brief kept this task to `renderer.ts` and the tests; removing the field touches `draw-list.ts`, both backends and the tests that build a `DrawLevel` by hand. That is the follow-up `T-NEW-iso-drop-occluders-list.md`.
- **The test** (`t998-occluders.test.ts`) uses dwarves at (4, 3) and (4, 5) on either side of a pillar at (4, 4), both always made in the same order so each keeps its id and the facing drawn from it (a dwarf made alone faces otherwise). Before the fix 15 pixels of the front dwarf are the pillar's; after it none, and 14 of the back dwarf's are. T-942's diagonal pair (3, 3) and (5, 5) loses its head too, but the pillar's cut top barely reaches the dwarf two rows behind, so it cannot show "the back one is covered".
- **Tests changed.** `t935-occluders`, `t941-plants` (a tree hides what is behind it) and `t942-creatures` (a dwarf behind a wall) read `level.occluders`; they now read the same ops in `level.moving`, after the moving picture they cover.
- **Goldens.** `iso/buildings` views 4 and 5 (the reference workshop row at turn 0 and the gate): dwarves' heads in front of a workshop or a wall are no longer cut, and the gate's door is no longer covered by the wall behind it. `iso/creatures-raid` view 0: 8 pixels of an animal's head in front of a block. Every other iso golden and every file under `test/golden/render/` is unchanged.
