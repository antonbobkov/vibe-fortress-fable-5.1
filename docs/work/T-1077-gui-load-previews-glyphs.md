# T-1077 — The Load screen's save previews are glyph maps in graphics mode

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

In graphics mode every screen a new player meets is drawn in pictures except the Load screen: each save's preview is still the ASCII map of the glyph renderer (letters and box characters on black), beside the stone panels and key caps of the rest of the screen. It is the first thing a returning player sees, and it reads as a leftover of the old display.

- Screenshot: `out/golden/iso/gui-load.png`, `out/gui/shots/1280x800/ph-menu-06-save-menu.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window; with at least one save, press `[l]` on the main menu (or Esc in a fortress, `[S-l]` Load). The preview at the right of the list is drawn in glyphs.

## What to do

- In graphics mode draw the selected save's preview as a small picture of its map (the minimap's colours of `ui/graphical/minimap.ts`, or a still of the map painter at the hearth, held as a picture in the save's header), leaving its cells holes as the minimap does.
- Keep the glyph preview in glyph mode, untouched.

## Tests

Unit: in graphics mode the Load screen's preview cells are map holes with a picture drawn in them; in glyph mode the cells are as they were. `iso/gui-load` re-recorded and named.
