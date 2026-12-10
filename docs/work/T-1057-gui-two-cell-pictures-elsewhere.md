# T-1057 — Graphics: two-cell pictures in the Build list, the trade session and the stockpile's holds

**Source:** [T-1010's work file](../archive/tasks/T-1010-gui-item-icon-size.md) (the panels it left at one cell) · **Size:** S · **Needs:** T-1010 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-1010 draws a map picture (an item's, a category's, a building's, a creature's) two cells square where a panel's graphics layout gives its row two lines: Help's Legend, the Workshop panel's recipe cards and the stockpile's category tiles (24 › Marks, Icon). Three places the parity audit names still draw it in one 16-pixel cell, where a steep picture is a few pixels:

- **Build**: each building's picture before its row. Most rows already wrap to two lines (`Butcher's shop 1 table+1 stone` / `(no stone)`), but the words start one cell after the picture, so there is no second column.
- **The trade session**: each good is a row over two lines, its item's picture in the one blank after the cursor mark.
- **The stockpile's `Holds:` grid**: each held stack's picture and count on one line.

## What to do

- Build: in graphics mode start each building's words two cells in and give every row two lines, the picture two cells square; the categories' pictures too.
- Trade: give the good's picture the two cells before its words on both lines.
- Holds: make each held stack two rows (the picture two cells square, the count beside its top), keeping `+n` and the tooltips.
- `ui-screens/panels.md` and 24 › Marks, Icon: name the places.

## Tests

Unit: the marks are 2 × 2 in graphics mode; glyph mode's cells and marks unchanged. Picture goldens `iso/gui-build`, `iso/gui-trade` and `iso/gui-stockpile` move.
