# T-1088 — The embark supply list's one-cell icons are too small to read

**Closed:** 2026-12-10, in 766e520a.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

Embark's Supplies tab puts each item's picture in one 16 px cell before its name, where the map's pictures (drawn for the steep tile, 24 to 40 px tall) shrink to a few pixels: a pick, an anvil and a barrel are blobs of the same size. T-1074 made the arrow and bolt readable by colour, but the rest of the list still reads only by its words.

- Screenshot: `out/golden/iso/gui-embark-supplies.png`, `out/gui/shots/1280x800/start-10-embark-tab.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, start a new game (seed `e2e-1`), embark on a region, press `2` (Supplies).

## What to do

- Give each supply row two lines in graphics mode with its picture two cells square, as Build's and the trade session's rows have (24 › Marks, Icon), or draw the interface's own 16 × 16 item icons where one exists.

## Tests

Unit: in graphics mode each supply row's icon is 2 × 2; glyph mode unchanged. `iso/gui-embark-supplies` re-recorded and named.

## Decisions

- Two rows a line in graphics mode, on the Supplies and the Animals tabs (the same list): the picture two cells square after the `▶`, the name a blank past it (three cells further in than glyph mode's), the price, the count's field and its total on the first row, the second row the picture's lower half. A page holds half as many lines; the keys page by lines, as before. A list shorter than two rows keeps one row a line.
- The testing Items tab keeps one-cell pictures: its form and lines are drawn whole, and testing is not a new player's screen.
- Glyph mode is unchanged cell for cell.
- Spec: 24 › Marks, Icon and › Screens outside the fortress; `ui-screens/embark.md`.
