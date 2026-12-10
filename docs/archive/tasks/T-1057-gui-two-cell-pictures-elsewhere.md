# T-1057 — Graphics: two-cell pictures in the Build list, the trade session and the stockpile's holds

**Closed:** 2026-12-10, in 81690c30.

**Source:** [T-1010's work file](T-1010-gui-item-icon-size.md) (the panels it left at one cell) · **Size:** S · **Needs:** T-1010 · **Status:** open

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

## Done

Build in graphics mode: each category's and each building's picture two cells square, the words two cells in; a line of categories is two rows, and each building's row two lines at least, its name and under it its inputs and count (`buildRowCard`), on brass with its picture when chosen, a click on the picture picking the row. At the default 1280 × 800 the first category column is a cell short for `[c] Constructions`, which is cut with `»` and its tooltip (a name may be). The trade session: the good's picture 2 × 2 after the cursor mark, its name and its `[-] n [+]` one cell further in. The holds grid: each stack two rows, its picture 2 × 2 and its count beside its top; `+n` and the tooltips kept, and the grid keeps four rows (its heading and one line of stacks). Glyph mode unchanged. Unit `t1057-two-cell-pictures`; goldens `iso/gui-build`, `iso/gui-trade`, `iso/gui-stockpile`.
