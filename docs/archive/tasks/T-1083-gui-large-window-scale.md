# T-1083 — At 1920 × 1080 the interface stays at 16 px cells: tiny menus and a black strip

**Closed:** 2026-12-10, in 5e57f93c.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

At 1920 × 1080 the cells stay 16 px, so the interface is the 1280 × 800 one on a bigger canvas: the main menu is a small box in a sea of black, the sidebar's words are small for the distance most people sit from a big screen, and 1080 is not a multiple of 16, so an 8 px black strip runs along the bottom under the status bar.

- Screenshot: `out/gui/shots/1920x1080/start-01-main-menu.png`, `out/gui/shots/1920x1080/start-07-embark.png`, `out/gui/shots/1920x1080/ph-menu-00-home.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev`, open `?display=graphics` in a 1920 × 1080 window.

## What to do

- Choose an interface scale for graphics mode (24 px cells or a 1.5× scale from about 1600 px wide), set by a Settings row with an Auto default; the map's zoom stays its own.
- Fill the leftover pixels at the bottom and right with the status bar's stone, not black.

## Tests

Unit: at 1920 × 1080 with Auto the cell is larger than 16 px and the canvas has no unpainted strip; at 1280 × 800 nothing changes (the picture goldens).

## Decisions (2026-12-10)

- **The Zoom row is the interface's scale in graphics mode.** No new setting: in graphics mode the Zoom row already sizes only the interface's cells (Graphics zoom sizes the map), so it is named **Interface size** there (`ui.settings.row.zoom_graphics`), and its `Auto` follows a graphics rule: the largest level of `ZOOM_LEVELS` of 1 or more that keeps the least grid, `MIN_VIEW_COLS` × `MIN_VIEW_ROWS` (80 × 45) cells. So the interface keeps its 1280 × 800 layout and grows with the window: 1280 × 800, 1366 × 768 and 1600 × 900 stay at 16 px cells, 1920 × 1080 and 1920 × 1200 use 24 px (1.5×), 2560 × 1440 32 px (2×). "1.5× from about 1600 px wide" is not possible without dropping below the least grid (1600 / 24 = 66 columns); a 1.25 level would draw the 8 px font at the same 16 px in a wider cell, so 1.5× starts at 1920 × 1080.
- **Glyph mode keeps its `Auto`** (100 × 56 cells), and a fixed level is the same in both modes.
- **A display switch fits the grid again** (the two `Auto`s can differ) and keeps the view's centre and level on the new grid.
- **The leftover pixels** (a window that is not a whole number of cells: 6 px at the right of 1366 × 768, 16 px at the right of 2560 × 1440 at 1.5×) are painted the dark stone of the cells beside them (`GraphicalUiPainter.margins`), also under a dialog's dimmed backdrop. At 1920 × 1080 with Auto there is no strip at all (80 × 45 cells of 24 px fill it).
- The map's `Auto` zoom is unchanged: it measures the map view's pixels, which the cell size does not change.
- `screenshot.mjs --screen` takes `--window WxH`, and draws the whole canvas when nothing is cropped, to check these sizes.
- Spec: 23 § Canvas and cells, 24 § Settings, 24 § Graphical interface › Marks.
- Screenshots at 1280 × 800, 1366 × 768, 1920 × 1080 and 2560 × 1440: `out/t1082-first-view-shots/` (before/, after/).
