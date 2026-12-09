# T-1023 — Graphics: the labor grids' one-cell boxes as pictures

**Closed:** 2026-12-08, in 9ddd439b.

**Source:** [T-966's work file](T-966-gui-panels-rest.md) · **Size:** S · **Needs:** T-966 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

The Labors panel's grid and the labor manager's draw each labor of each dwarf as one cell (`■`/`□`, and `■`/`∙` tinted by the dwarf's skill in the manager). A `toggle` mark is a lever over three cells (`[■]`); over one cell it is a sliver that reads as a column of lines, so T-966 left these cells as glyphs on the stone. In graphics mode the grids are the only boxes still drawn as glyphs.

## What to do

- A one-cell box picture: an `icon:ui/check-on` and `icon:ui/check-off` pair in `render/sprites/art/ui-icons.ts`, or a `toggle` mark drawn as a small check box when its rectangle is one cell (`ui/graphical/widgets.ts`).
- The labor manager's box keeps its skill tint (the dwarf's level of the labor's skills): the tint is a fact, so it stays in the picture's colour or in the cell's tooltip.
- Write the choice into 24 › Marks.

## Tests

Unit: a one-cell toggle (or icon) mark per box in graphics mode, none in glyph mode; the clicks unchanged. Picture golden `iso/gui-labors` moves, predicted.

## Decisions

- **A `toggle` mark over one cell is a check box** (`drawCheckBox` in `ui/graphical/widgets.ts`, chosen by `drawToggle` when the rectangle is 1 × 1), not a new icon: the sprite art is another task's files, and the tint must follow the cell. The box is a square socket, a cell's sixth inset each side, rimmed in the cell's colour; when on, a plate of that colour fills it with a lit top edge. An inverted cell (the labor manager's cursor) takes its background as the colour, and the cell's background stays round the socket, so the cursor still shows.
- **The tint stays in the picture.** The labor manager's `■`/`∙` are tinted by the dwarf's skill in the labor (dim, text, value, good); the socket's rim and plate are that colour, so the skill shows on and off, as in glyph mode. No tooltip is added: glyph mode carries the fact by colour alone too, and the info line names it in words for the cell at the cursor.
- Both grids record the mark through `cellToggle` (`ui/panels/gfx.ts`, a no-op in glyph mode); the glyph, its colours and the click regions are unchanged.

## Goldens

`iso/gui-labors` moves (the labor manager's boxes), as predicted. The Labors panel has no picture golden; its screenshot was looked at.
