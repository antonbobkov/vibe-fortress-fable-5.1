# T-1079 — The labor manager's column headers are cut-off letter stacks and its toggles are tiny

**Closed:** 2026-12-10, in 66a8e70e.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

The labor manager writes each labor's name down its column one letter a row, so the names read as stacks of letters ("A n i m a l c"); the long ones are cut into the priority row ("Animal c", "Construc", "Gem cutt"). The labor's icon sits above each stack and is the only quick way to read a column. Each cell's toggle is a 6 px square in four shades (off, allowed, on, the cursor's), hard to tell apart and to hit with the mouse at 1280 × 800.

- Screenshot: `out/gui/shots/1280x800/ph-menu-04-labor-manager.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load `test/fixtures/played-halls.deepholm`, press `l` (Labors), then `Enter` (the labor manager).

## What to do

- In graphics mode make each column's header its labor's icon (a cell wide) with the name in its tooltip and on the line above the grid when the column is the cursor's, instead of a letter stack; no cut names.
- Draw each cell as a `toggle` mark filling its cell (on lit, off dark, allowed-but-off outlined), so the state reads at a glance and the whole cell takes the click.

## Tests

Unit: in graphics mode no header is cut (no `»`, no stack longer than the header rows) and every labor's icon heads its column; each cell is a `toggle` mark of its whole cell. Glyph mode unchanged.

## Decisions

- In graphics mode the head is three rows (glyph mode keeps its nine or more): the first names the cursor's labor in the value colour from its column, moved left as far as it must to end inside the grid; the other two hold each column's labor icon two cells square (a one-cell icon was too small to read at 16 px cells), the cursor's on brass. No letters are written in the head, so nothing is cut; the name stays whole in each head's tooltip, and the info line on row 2 still names the labor under the mouse. The grid starts six rows higher and shows that many more dwarves.
- Each cell is a toggle mark with a new `lamp` look across its column's 2 to 4 cells: a socket rimmed in the cell's skill tint, lit with the tint when on and dark when off, so a skilled-but-off cell reads as an outline in its tint. The cursor's cell keeps glyph mode's inversion (so the lamp's colour is the same) and stands on brass. The click region was already the whole column cell.
- Spec: 24 › Marks (Toggle) and › Graphical layouts (the labor manager), `graphical-mode.md` § `UiMark`, `ui-screens/panels.md` § Labor manager.
