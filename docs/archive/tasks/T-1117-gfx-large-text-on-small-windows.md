# T-1117 — No large text on a laptop screen; browser zoom makes text smaller

**Closed:** 2026-12-10, in 6ebc16b3.

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

24 § Accessibility and comfort says "zoom 1.5 is the large-text mode". Settings › Interface size offers 1.5 and 2, but the fit rule (80 × 45 cells at least, 23 § Canvas and cells) refuses them on every common laptop screen: at 1280 × 800, 1366 × 768 and 1440 × 900 the setting reads "Zoom 1.5 (shown at 1: the window is small)". A player who needs bigger text has no way to get it short of a 1920-wide window, and graphics mode is about to be the default.

At 1024 × 640 the game runs at 0.75: 12 px cells and 8 px letters in the status rows, the log and every panel. That is the size of a small netbook or a browser beside a second window.

The browser's own zoom, what a low-vision player tries first, makes it worse. The canvas is sized in device pixels, so `Ctrl +` never enlarges anything; it only narrows the CSS window. At 150 % on a 1280-wide screen the window is 853 CSS px, times a device pixel ratio of 1.5 is 1279.5 px; `computeViewport` floors that to 79 cells at zoom 1, refuses it, and drops to 0.75: the text gets smaller (16 → 12 px) as the player zooms in.

## What to do

- Round the device size in `Game.resize` (`Math.round(cssWidth * dpr)`) so a fractional DPR does not cost a whole zoom step; the canvas's backing store already floors, so check the two agree (23 § Canvas and cells).
- Give large text a way on small windows. Options, to decide in 23 § Canvas and cells and 24 § Accessibility and comfort:
  - let the interface size go above the fit with fewer columns (the panels at 1.5 over a map of fewer than 80 columns, which in graphics mode is a camera, not a glyph grid; the glyph grid's 80 × 45 floor would still hold in glyph mode), or
  - a separate text scale for the interface's words alone in graphics mode (status rows, log, panels), the map's pictures kept at the window's fit.
- Say in the setting's note what the player can do ("needs a window 1920 × 1080 or larger") rather than only that the window is small.

## Tests

Unit: `Game.resize(853.33, 533.33, 1.5)` keeps zoom 1. Unit for whichever large-text rule is chosen: at 1280 × 800 the setting at 1.5 draws the status row's letters at 1.5 × their size at 1.

## Decisions

- **Fewer columns, in graphics mode.** At a level of 1 or more graphics mode keeps a smaller least grid, the large-text grid `GRAPHICS_MIN_VIEW_COLS` × `GRAPHICS_MIN_VIEW_ROWS` = 52 × 26 (23 § Canvas and cells, § Tuning constants): 1.5 shows at 1280 × 800 (53 × 33 cells of 24 px), 1366 × 768 (56 × 32) and 1440 × 900 (60 × 37); 2 needs 1664 × 832. Every panel, the Settings screen, Help, the game menu, the main menu, New world and the world map were looked at over 53 × 26 cells of 24 px: they keep their widths and fit, the map view is narrower. Glyph mode keeps 80 × 45 at every level, as the work file said. A separate text scale for the words alone was not taken: the interface is one cell layout, and words twice as wide need the columns anyway.
- **Auto in graphics mode** asks for the largest level keeping 80 × 45, else 1, as before; 1 now fits wherever the large-text grid does, so 1024 × 640 draws 16 px cells over 64 × 40 rather than 12 px ones over 85 × 53 (the play-test's 8 px letters).
- **Browser zoom.** The fit is over the CSS size times the ratio, rounded, and a grid short of it by less than one CSS pixel fits (`fitPx`), so a whole zoom step is never lost to a fractional ratio (150 %, 175 %, 110 % and 300 % of a 1280 screen all keep zoom 1). The backing store rounds as the fit does. A browser zoom keeps the cells their device size, so text no longer shrinks; it does not grow either: the ratio cannot tell a browser zoom from a high-density screen, and the Interface size is the way to large text (24 § Accessibility and comfort).
- **Settings' note** names the window the size needs, by the mode's least grid at that level, in CSS pixels: `Zoom 2 (shown at 1.5: needs 1664 × 832 px)` (`menus-and-world.md` § Settings). Short, so it fits the 53-column grid.
- Found and left: at the large-text grid the status row's first line is cut with `»` (the speed field is lost), the Settings hint and New world's title are cut, and with a panel open the minimap and the gauge fill most of the map view (`T-1125-gui-narrow-grid-layouts`).
