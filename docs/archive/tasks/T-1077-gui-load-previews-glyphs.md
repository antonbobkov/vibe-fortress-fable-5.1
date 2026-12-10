# T-1077 — The Load screen's save previews are glyph maps in graphics mode

**Closed:** 2026-12-10, in e3eeece1.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

In graphics mode every screen a new player meets is drawn in pictures except the Load screen: each save's preview is still the ASCII map of the glyph renderer (letters and box characters on black), beside the stone panels and key caps of the rest of the screen. It is the first thing a returning player sees, and it reads as a leftover of the old display.

- Screenshot: `out/golden/iso/gui-load.png`, `out/gui/shots/1280x800/ph-menu-06-save-menu.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window; with at least one save, press `[l]` on the main menu (or Esc in a fortress, `[S-l]` Load). The preview at the right of the list is drawn in glyphs.

## What to do

- In graphics mode draw the selected save's preview as a small picture of its map (the minimap's colours of `ui/graphical/minimap.ts`, or a still of the map painter at the hearth, held as a picture in the save's header), leaving its cells holes as the minimap does.
- Keep the glyph preview in glyph mode, untouched.

## Tests

Unit: in graphics mode the Load screen's preview cells are map holes with a picture drawn in them; in glyph mode the cells are as they were. `iso/gui-load` re-recorded and named.

## Decisions

- The picture is drawn from the thumbnail the header already holds (its glyphs and colours), not from a new picture in the header: saves made in glyph mode, and every save made so far, get one too, and the save format does not change.
- It is a map from above in the minimap's manner, three quarters of a cell a tile (36 × 21 cells for 48 × 27), in an iron-framed box under the selected row; its cells are map holes the screen paints (`ScreenPictures`), as the world map's are. The rows under it follow the box.
- A ground glyph (blank, floor, grass, water) is its colour over its background, softened toward the ground around it; a lone thing (tree, flower, creature) on the ground is a dot on it; things among things (a building's walls) are whole tiles; a third of the tiles a shade darker, as the minimap. Spec: `ui-screens/menus-and-world.md` § Load, 24 › Menus and dialogs, `graphical-mode.md` § The cell buffer's map hole.
