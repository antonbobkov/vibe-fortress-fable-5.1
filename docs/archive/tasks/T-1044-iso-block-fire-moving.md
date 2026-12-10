# T-1044 — A burning block's flames move, and a blast shows on a block

**Closed:** 2026-12-09, in 26db135c.

**Source:** [T-1006's work file](T-1006-iso-burning-blocks.md) · **Size:** S · **Needs:** T-1006 · **Status:** open

## Why

T-1006 stands a burning block's flames (a wooden wall or fortification alight) on its top in the fluids layer's static pass, because the moving pass visits only the tiles the cut shows that are not blocks (a built static layer's `tiles`), and widening it is the renderer's change, which the iso caching task held at the time. So a burning wall's flames are still, one frame its place picks, while a burning floor's or tree's flicker through three. The same gap keeps `fx:blast` from playing at a blast's tile that is still a block (T-1013).

## What to do

- Each frame, the renderer asks the fluids layer for the burning blocks in view (05 knows its burning tiles, and a fire's are few) and calls one function for each, `drawBlockFire(ctx, tile)` in `layers/fluids.ts`, keyed at the block's own `TileLayer.Fluid`, with the occluders in front of it drawn again as for any moving picture. This keeps the other moving layers off block tiles: the creatures' glow, the items, the overlays and the weather would each need a guard.
- Move the flames out of the static pass: `blockFire` in `layers/fluids.ts` draws them today on the block's top (`tile.sy − ISO_LEVEL_PX`), unlit, as an occluder with the block. The burning flag's `TilesChanged` already dirties the chunk when the fire comes and goes, so nothing stale stays cached.
- The same call lets the effects layer play `fx:blast` at a blast's tile that is still a block.

## Files

`src/render/iso/renderer.ts` (the moving pass), `src/render/iso/layers/fluids.ts`, `src/render/iso/layers/effects.ts`.

## Tests

Unit: a burning wall's flames step through their three frames on the clock and stand still with Reduced motion; they are drawn in the moving pass and no longer in the static layer; a burning wall behind another block is still hidden by it. The T-1006 tests (`test/unit/render/iso/t1006-block-fire.test.ts`) move with the flames.
