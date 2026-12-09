# T-1006 — Flames on a burning block in the graphical map

**Closed:** 2026-12-08, in 1c019d67.

**Source:** [T-938's work file](T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938 · **Status:** open

## Why

05 burns constructed wood anywhere, so a wooden wall can burn. The fluids layer draws flames in the moving pass, which visits only the tiles the cut shows that are not blocks (the renderer's `tiles` of a built layer), so a burning wall or fortification shows no fire in graphics mode, while the glyph map shows its `^`/`‼`.

## What to do

- Let a burning block be drawn alight: either the renderer hands the moving pass the blocks whose scene fluid is burning, or the fluids layer draws a block's flames in the static pass and a burning block's chunk is redrawn while it burns. Flames stand on the block's top (and on the face the view sees, if that reads better).

## Files

`src/render/iso/layers/fluids.ts`; `src/render/iso/renderer.ts` if the moving pass is widened.

## Tests

Unit: a burning constructed wall draws `fx:fire` at its top; a burning wall behind another block is hidden by it.

## Findings (left open)

Not done in this batch: it needs more than a line in `src/render/iso/renderer.ts`, which the iso caching task owns now, and it changes which tiles other agents' layers are called on.

- The moving pass's tiles are a built static layer's `tiles` (`buildLayer`: seen and not a block), cached with the chunk. A wall that starts burning after its chunk was built is not in the list until something dirties the chunk, and every moving layer is called on every listed tile.
- **Proposed:** each frame, the renderer asks the fluids layer for the burning blocks in view (05 knows its burning tiles; a fire's are few) and calls one function for each, `drawBlockFire(ctx, tile)` in `layers/fluids.ts`, keyed at the block's own `TileLayer.Fluid`, with the occluders in front of it redrawn as for any moving picture. Flames stand on the block's top (`tile.sy − ISO_LEVEL_PX`), unlit; the face the view sees can come later. This keeps the other moving layers off block tiles (the creatures' glow, the items, T-944's overlays and the weather would each need a guard) and needs no dirty rule.
- The same call would let `fx:blast` play at a blast's tile that is still a block (T-1013's gap).

## Outcome

Done in the fluids layer alone, with the renderer untouched: a burning block's flames stand on its top in the static pass (`blockFire`), still, in a frame its place picks, unlit, as an occluder with the block. The burning flag's change comes with 03's `TilesChanged`, which already dirties the chunk, so no dirty rule was needed. Moving flames, through the renderer's moving pass as proposed above, are [T-1044.md](../../work/T-1044-iso-block-fire-moving.md).

Gates: lint, typecheck, docs, strings, interface; the render, graphical UI and golden tests locally; CI run 48231089144 green (npm test in four shards, e2e: 55 passed).
