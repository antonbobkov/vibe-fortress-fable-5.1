# T-1047 — A mark on a building that has items on its tile

**Closed:** 2026-12-09, in 26db135c.

**Source:** [T-1026's work file](T-1026-iso-items-static-overreach.md) (the owner's note at review) · **Size:** S · **Needs:** T-1026 · **Status:** open

## Why

23 › Items draws a building over the items lying on its tile, so the furniture, workshops, statues and doors stay readable. The items under it no longer show at all: a table with a mug, a workshop with its products, a door with a dropped sword look empty in graphics mode, while the glyph map shows the item (step 5 over step 4).

## What to do

- Draw a small mark on a building whose tile holds items (a tiny pile or a dot in a corner of the tile, in the top item's colour), in the static layer after the building, so it caches with the chunk and moves only when 13's render-dirty poll marks the chunk.
- Decide whether the mark shows the top item's colour or a neutral one; keep it inside the tile's diamond so it never overlaps a neighbour.
- Say so in 23 › Items; a unit test that a table with a block on its tile draws the mark and one without does not; re-record the iso goldens it moves and explain them.

## Files

`src/render/iso/layers/items.ts` (or `buildings.ts`), `src/render/sprites/art/items-base.ts` for the mark's picture; 23 › Items.

## Gates

lint, typecheck, docs:check; the iso unit tests; the iso goldens it moves explained; `test/golden/render/` byte-identical.
