# T-1084 — The world map's cursor is a thin small square that is easy to lose

**Closed:** 2026-12-10, in e3eeece1.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the world map in graphics mode the chosen region is marked by a one-pixel outline the size of a region's picture, the same colour family as the regions' own edges. Over forests and hills it disappears; a new player choosing where to embark cannot see what they chose without reading the side panel.

- Screenshot: `out/gui/shots/1280x800/start-06-world-map-region.png`, `out/golden/iso/gui-world-map.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, main menu `[n]`, seed `e2e-1`, `g`, `Enter`; move with the arrows.

## What to do

- Draw the world map's cursor as the map's cursor is drawn: a thick outline in `world_cursor` with a light fill, blinking unless Reduced motion is on, and the embarkable regions' marks under it.

## Tests

Unit: the world map's cursor draws at least two pixels of outline in `world_cursor`. `iso/gui-world-map` re-recorded and named.

## Decisions

- The frame stands outside the region's cell (black rim, `world_cursor` an eighth of a cell thick and at least 2 px, black rim), with a tick at the middle of each side half a cell long, so the region's own picture is not covered and the mark is found at a glance.
- Only the light fill (`WORLD_CURSOR_FILL`, 30% of `world_cursor`) blinks, with the designation blink, steady with Reduced motion; the frame never blinks, so the cursor is never lost between blinks. The region's river, home or ruin shows through the fill.
- Spec: `ui-screens/menus-and-world.md` § World map, 24 › Screens outside the fortress.
