# T-1023 — Graphics: the labor grids' one-cell boxes as pictures

**Source:** [T-966's work file](../archive/tasks/T-966-gui-panels-rest.md) · **Size:** S · **Needs:** T-966 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

The Labors panel's grid and the labor manager's draw each labor of each dwarf as one cell (`■`/`□`, and `■`/`∙` tinted by the dwarf's skill in the manager). A `toggle` mark is a lever over three cells (`[■]`); over one cell it is a sliver that reads as a column of lines, so T-966 left these cells as glyphs on the stone. In graphics mode the grids are the only boxes still drawn as glyphs.

## What to do

- A one-cell box picture: an `icon:ui/check-on` and `icon:ui/check-off` pair in `render/sprites/art/ui-icons.ts`, or a `toggle` mark drawn as a small check box when its rectangle is one cell (`ui/graphical/widgets.ts`).
- The labor manager's box keeps its skill tint (the dwarf's level of the labor's skills): the tint is a fact, so it stays in the picture's colour or in the cell's tooltip.
- Write the choice into 24 › Marks.

## Tests

Unit: a one-cell toggle (or icon) mark per box in graphics mode, none in glyph mode; the clicks unchanged. Picture golden `iso/gui-labors` moves, predicted.
