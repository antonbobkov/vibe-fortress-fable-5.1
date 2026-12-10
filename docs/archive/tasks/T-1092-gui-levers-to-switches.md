# T-1092 — The remaining three-cell levers read as green stripes; draw them as switches

**Closed:** 2026-12-10, in 1432cea7.

**Source:** T-1086 and T-1081 (the graphics interface play-test of 2026-12-10, [report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1081 and T-1086 gave the toggle mark a `switch` look (a slide switch two cells wide, a margin above and below) for Settings and the standing orders, because the lever drawn in a one-row `[■]` is a half-row green bar that, on rows one under another, reads as stripes. The other `[■]` boxes still draw the lever: the Overlays panel's boxes, the stockpile editor's category tiles, the world map's biome and trait filter, and every `toggle` widget (`src/ui/widgets/toggle.ts`). Graphics mode now shows two looks for the same control.

## What to do

- Give those toggle marks the `switch` look (and keep the `[■]` out of the key caps where a label reads it as one), or make `switch` the look of every multi-cell toggle and drop the lever.
- Re-record the picture goldens that show them (`iso/gui-stockpile`, `iso/gui-world-map` where the filter is open) and look at each.

## Tests

Unit: each of those panels' toggle marks has the `switch` look in graphics mode; glyph mode unchanged.

## Decisions

- The lever is gone: every toggle box wider than a cell is a slide switch (Settings' and the standing orders' switch), so graphics mode has one look for an on/off box. The Overlays panel, the stockpile editor's category tiles, the world map filter's biome and trait boxes and the `toggle` widget mark their box with the `switch` look; a box wider than a cell marked with no look is drawn as the switch too, so no caller can bring the lever back. The one-cell box (Labors panel) stays its socket and the labor manager's cells stay lamps: both are grids of one-cell boxes where a two-cell switch would not fit.
- A partial stockpile category (`[▪]`), which had no mark and drew its brackets as text, is a switch with its knob mid-way on a dimmed green track (`part` on the toggle mark), so the tiles' column has one look.
- The stockpile editor's materials checklist (`v`), a list of `[■]` boxes drawn as key caps, gets switches as well: it is the same panel, and leaving it would keep two looks there.
- A key cap that a list or label records inside a toggle's cells (the world map filter's `[x]` rows, the Overlays rows' `[■]`) is not drawn: the painter drops it (`drawnMarks`), so no caller has to turn its key colouring off and glyph mode keeps its key-coloured boxes byte for byte.
- Goldens: `iso/gui-stockpile` moves (switches in its tiles). `iso/gui-world-map` does not show the filter and does not move; the filter is pinned by the unit test instead of a new golden.
- Found and left: the drying rack's `[x]` rows (building panel) and the raw key `ui.stockpile.class.ward` in the materials checklist, each a new work file.
- Spec: 24 › Marks (Toggle), › Graphical layouts (Every panel, Overlays), › Screens outside the fortress; `graphical-mode.md` § `UiMark`; `ui-screens/panels.md` § Stockpile (tiles, materials checklist) and § Overlays; `ui-screens/menus-and-world.md` § World map (graphics).
