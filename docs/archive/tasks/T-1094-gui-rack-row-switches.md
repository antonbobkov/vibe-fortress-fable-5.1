# T-1094 — The drying rack's rows draw their `[x]` box as a key cap in graphics mode

**Closed:** 2026-12-10, in 11507ba1.

**Source:** T-1092 (which made every other check box wider than a cell a slide switch, 2026-12-10) · **Size:** S · **Needs:** — · **Status:** open

## Why

The drying rack's building panel lists what it may dry as rows `[x] <output> from <input>` / `[ ] …` (`src/ui/panels/building.ts`, the `rack:row:` rows). In graphics mode the `[x]` is read as a key and drawn as a key cap, while every other check box wider than a cell (standing orders, overlays, stockpile categories and materials, the world map's filter, Settings) is a slide switch (24 § Graphical interface › Marks, Toggle).

- Reproduce: in graphics mode build a drying rack, select it, look at its rows.

## What to do

- Mark each row's `[x]`/`[ ]` box as a `toggle` with the `switch` look in graphics mode (the painter already leaves out the key cap under a toggle); glyph mode unchanged.

## Tests

Unit: each rack row's box is a `switch` toggle in graphics mode, on as the row is; glyph mode has no toggle marks.

## Decisions

- `BuildingLine.toggle` (on or off) marks a line that starts with a check box; `drawBuildingLines` records a `switch` toggle over its first three cells in graphics mode and draws the label with `keys: false`, so no key cap is recorded there. Only the rack rows set it. No tooltip: the row's words already say what it dries.
