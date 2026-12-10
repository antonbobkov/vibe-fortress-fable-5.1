# T-1084 — The world map's cursor is a thin small square that is easy to lose

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the world map in graphics mode the chosen region is marked by a one-pixel outline the size of a region's picture, the same colour family as the regions' own edges. Over forests and hills it disappears; a new player choosing where to embark cannot see what they chose without reading the side panel.

- Screenshot: `out/gui/shots/1280x800/start-06-world-map-region.png`, `out/golden/iso/gui-world-map.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, main menu `[n]`, seed `e2e-1`, `g`, `Enter`; move with the arrows.

## What to do

- Draw the world map's cursor as the map's cursor is drawn: a thick outline in `world_cursor` with a light fill, blinking unless Reduced motion is on, and the embarkable regions' marks under it.

## Tests

Unit: the world map's cursor draws at least two pixels of outline in `world_cursor`. `iso/gui-world-map` re-recorded and named.
