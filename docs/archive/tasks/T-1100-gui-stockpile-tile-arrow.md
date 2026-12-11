# T-1100 — The stockpile tiles glue a long name, its ▸ and its switch together

**Closed:** 2026-12-10, in 6285e0b1.

**Source:** the second graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-2.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The stockpile editor's category tiles (`drawCategoryTiles`, `src/ui/panels/stockpile-editor.ts`) put the name, the tree's arrow and the switch in a row with no blank between: the name has `tileCols − 7` cells, the arrow the cell after it and the switch the three after that. A name that fills its cells ("Furniture", "Container") runs straight into its `▸`, and every `▸` touches its switch's track, so the tile reads "Furniture▸▬" as one strip and the arrow looks like a play button on the switch. Shorter names ("Clothing ▸") show the gap the long ones lack. The same at 1280 × 800 and 1920 × 1080.

- Reproduce: graphics mode, `z` `s`, drag a stockpile on free floor; the tiles of the editor that opens. Also `daily-1211/gui-switches.png` of the daily page.

## What to do

- Give the arrow a place of its own, apart from the switch: on the tile's second row (under the name's end, which is blank today), or before the name as the tree's row has it, with the name a cell narrower only when it would otherwise touch the switch.
- Glyph mode unchanged (the tiles are graphics only).

## Tests

Unit: on a tile whose name fills its width, a blank cell separates the name from the arrow and the arrow from the switch's cells; the tile's hits are unchanged.

## Decisions

- The arrow goes to the tile's second row, under the name's last cell. The first row keeps the name and the switch, and the cell between them (where the arrow stood) is blank, so a name that fills its cells ("Furniture", "Container") ends a cell short of the switch. A tile the panel's foot cuts to one row keeps its arrow in that blank cell. The name keeps its width; the hits and the tooltip are unchanged.
- Spec: `ui-screens/panels.md` › the stockpile editor's graphics layout.
