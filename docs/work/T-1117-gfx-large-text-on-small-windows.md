# T-1117 — No large text on a laptop screen; browser zoom makes text smaller

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** M · **Needs:** — · **Status:** open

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
