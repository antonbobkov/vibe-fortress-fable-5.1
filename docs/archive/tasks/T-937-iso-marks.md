# T-937 — The cursor, the hover outline and the interface's marks on the graphical map

**Closed:** 2026-12-08, in bb2e2429.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-933, T-936 · **Status:** open

Phase 2. Owns `render/iso/layers/marks.ts`; parallel with the map content tasks.

## Why

Tools must show what they will do: the box being drawn, a zone's valid and blocked tiles, a building's ghost, the blast's cube and ring ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Cursor and marks).

## What to do

- Draw every `MapMark` kind on the view's level: boxes (the box being drawn and a selection) as outlined and filled diamonds, tile lists by style in the colours their cells use, the ghost as the building's sprite at 60% tinted per tile with a cross on a tree it fells, the room border, the depot's gaps, the fuse zones and the blast preview.
- The map cursor (outline and half fill in `world_cursor`, the blink and Reduced motion of 23 § Animation, the drop line over an open tile) and the hover outline.
- Hand the iso painter the screen's marks each frame (the screen's `mapMarks()`), and stop the glyph mark painter writing cells in graphics mode.

## Files

Owns: `src/render/iso/layers/marks.ts`; the one call in `src/app/game.ts` that hands over the marks.

## Spec

Written: 23 › Cursor and marks.

## Tests

`test/unit/render/iso/t-new-iso-marks.test.ts`: each mark kind's ops on a hand-made map; the cursor blinks only without Reduced motion; a ghost's tiles take their validity colours. Golden `iso-tools`: a dig box, a zone rectangle and a workshop ghost on the played fixture.

## Gates

lint, typecheck, docs:check; the unit test and the `iso-tools` golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (as done)

- **The cursor and the hover reach the painter as two more marks.** `drawMarks(ctx, marks)` is the layer's only entry and the renderer was not to change (T-998 works in it), so `MapMark` gained `cursor` and `hover` (graphics only): `app/game.ts`'s `isoMarks` hands the iso painter the screen's `mapMarks()`, then the cursor shown (`shownCursor`, a log line's mark too) and the tile under the pointer (the fortress screen's `hoverPoint()`, now public). The glyph compositor still draws its own cursor and the glyph mark painter ignores both kinds. graphical-mode.md § `MapMark` says so.
- **The glyph mark painter writes nothing in graphics mode** (`paintMapMarkCells` returns when `surface.mode === 'graphics'`): its cells landed on the map hole, in glyph-camera places.
- **Where a mark sits.** On the tile's drawn surface, the one picking answers: a block's top (plane `z + 1`), else the floor plane. Boxes and tile lists on the view's level; a ghost where its tiles lie. Marks in the screen's order, then the hover outline, then the cursor (so the cursor stays readable over a box).
- **Looks** (23 › Cursor and marks): a box being drawn fills every tile in `text` at 35% (the glyph map inverts the cells), a selection only its border, both outline the box's edge in `text`; zone tiles in `text_good` / `text_bad`, a room's openings `text_bad`, the depot's gaps `alert`, the blast cube and a rune's line `ghost_bad`, all at half opacity, with a black cross where the cell shows `x`; a fuse ring is a `ghost_bad` dot per tile. A ghost tile is the building's picture (a workshop's piece by `pieceOf`, a one-tile picture by `quarterTurn`) at 60% tinted `ghost_ok`/`ghost_bad`, over its diamond at 30%, a `red` cross on a felled tree. The cursor is filled at half and outlined in `world_cursor`, hidden in the odd `FLUID_ANIM_MS` phase unless Reduced motion; over a see-through tile a line drops to the first surface below (else the lowest level drawn). The hover outline gives way to the cursor on its tile, in the blink's hidden phase too. The alphas are named in `marks.ts`, as the buildings layer names its own.
- **A canvas-backend bug fixed in passing:** `backend-canvas.ts` filled a diamond row by a run started at `-1` as "none", so every diamond left of world px 0 (every tile with `u < v`, about half the map) drew nothing in the browser: the marks, the creatures' state rings, the hearth's glow, a ruin trap's ring. The raster backend (goldens) was right. The run is now `null` when none; a unit test pins it.
- **The golden** is `iso/marks-tools` (T-935's loop claims `iso-*`): the played fixture's surface, a dig box over trees, a zone rectangle split by what each tile holds, a carpenter's ghost by the woods felling a tree, the cursor and the hover, at turn 0 zoom 1 and turn 1 zoom 2. Its marks are made in the test from the world, not by the screen. No shared golden moved (the harness draws with no marks).
- **The e2e** `graphics-marks`: a level under the surface, the dig tool, a 5 × 5 box held by the mouse brightens the canvas at three tiles inside it, and the release designates 25 tiles.
- **Expectations changed:** none.
- **Screenshots** of the played fixture in the real app (imported through Load), graphics mode: a stockpile rectangle being dragged by the wagon (valid and blocked tiles), a carpenter's ghost on grass, a dig box dragged a level down in the rock; looked at.
