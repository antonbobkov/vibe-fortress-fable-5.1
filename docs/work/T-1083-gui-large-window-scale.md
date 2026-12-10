# T-1083 — At 1920 × 1080 the interface stays at 16 px cells: tiny menus and a black strip

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

At 1920 × 1080 the cells stay 16 px, so the interface is the 1280 × 800 one on a bigger canvas: the main menu is a small box in a sea of black, the sidebar's words are small for the distance most people sit from a big screen, and 1080 is not a multiple of 16, so an 8 px black strip runs along the bottom under the status bar.

- Screenshot: `out/gui/shots/1920x1080/start-01-main-menu.png`, `out/gui/shots/1920x1080/start-07-embark.png`, `out/gui/shots/1920x1080/ph-menu-00-home.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev`, open `?display=graphics` in a 1920 × 1080 window.

## What to do

- Choose an interface scale for graphics mode (24 px cells or a 1.5× scale from about 1600 px wide), set by a Settings row with an Auto default; the map's zoom stays its own.
- Fill the leftover pixels at the bottom and right with the status bar's stone, not black.

## Tests

Unit: at 1920 × 1080 with Auto the cell is larger than 16 px and the canvas has no unpainted strip; at 1280 × 800 nothing changes (the picture goldens).
