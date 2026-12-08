# T-1006 — Flames on a burning block in the graphical map

**Source:** [T-938's work file](../archive/tasks/T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938 · **Status:** open

## Why

05 burns constructed wood anywhere, so a wooden wall can burn. The fluids layer draws flames in the moving pass, which visits only the tiles the cut shows that are not blocks (the renderer's `tiles` of a built layer), so a burning wall or fortification shows no fire in graphics mode, while the glyph map shows its `^`/`‼`.

## What to do

- Let a burning block be drawn alight: either the renderer hands the moving pass the blocks whose scene fluid is burning, or the fluids layer draws a block's flames in the static pass and a burning block's chunk is redrawn while it burns. Flames stand on the block's top (and on the face the view sees, if that reads better).

## Files

`src/render/iso/layers/fluids.ts`; `src/render/iso/renderer.ts` if the moving pass is widened.

## Tests

Unit: a burning constructed wall draws `fx:fire` at its top; a burning wall behind another block is hidden by it.
