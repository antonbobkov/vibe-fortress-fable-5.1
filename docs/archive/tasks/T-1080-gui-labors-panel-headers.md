# T-1080 — The Labors panel's column headers run together in graphics mode

**Closed:** 2026-12-10, in 66a8e70e.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

In the Labors panel the column headers are three-letter abbreviations with each labor's icon squeezed between them ("AnC▪AnT▪Bre"): no blank between a header and the next icon, so the row reads as one jumble and the icons look like stray glyphs. In glyph mode the abbreviations are spaced.

- Screenshot: `out/gui/shots/1280x800/pf-p-labors-0.png`, `out/gui/c4.png (a zoomed crop)` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, press `l`.

## What to do

- In graphics mode head each column with its icon alone (its name in the tooltip), or give each header a blank cell before its icon; keep the columns aligned with the cells under them.

## Tests

Unit: in graphics mode each header icon has a blank cell (or the column's edge) on each side; glyph mode unchanged.

## Decisions

- In graphics mode the head is three rows: each column's labor icon two cells square from the column's first cell (over its boxes), the column's other two cells blank, and under the icons the glyph head's three-letter row unchanged. No icon touches a letter or another icon. The panel shows two dwarves fewer than glyph mode, which has room to spare at 1280 × 800. The boxes stay one-cell toggles.
- Spec: 24 › Graphical layouts (Labors).
