# T-1137 — The square under the pointer lines up with it when the view is above the ground

**Closed:** 2026-12-12, in eb0c7b99.

**Source:** the owner's play-test of the live game in graphics mode (2026-12-12): "When I'm up a few layers, the square doesn't line up with the mouse." · **Size:** S · **Needs:** none · **Status:** open

## Why

Picking (23 › Picking) answers a pixel that shows the ground seen down an open column with the column's tile on the view's level, as glyph mode's look-down does. The hover outline, and a box being drawn, were drawn on that tile's own floor plane: in the air, `ISO_LEVEL_PX` higher on the screen for each level between the view and the ground (30 px at zoom 1 three levels up, 90 px at zoom 3). Picking itself was right: its tests pass at every turn and zoom.

## What to do

- Draw a view-level tile of the hover outline, a box and a tile list on the surface its column shows (the one picking answers it for): down an open tile with no liquid, the first floor, liquid or block top below, to the lowest level drawn; the view's floor plane when none is drawn. The cursor keeps its own surface and its line down; a building's ghost stays where its tiles lie.
- A test that picks the pixels of views at several levels over flat ground, at every zoom and turn, and finds each under its hover outline; and a wall's top and a pit's floor.

## Files

`src/render/iso/picking.ts` (`shownPlane`), `src/render/iso/layers/marks.ts`; 23 › Cursor and marks.

## Gates

lint, typecheck, docs:check; the iso unit tests; every iso and render golden byte-identical (no golden draws a mark over an open column).
