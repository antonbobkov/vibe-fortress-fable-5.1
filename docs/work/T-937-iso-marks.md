# T-937 — The cursor, the hover outline and the interface's marks on the graphical map

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-933, T-936 · **Status:** open

Phase 2. Owns `render/iso/layers/marks.ts`; parallel with the map content tasks.

## Why

Tools must show what they will do: the box being drawn, a zone's valid and blocked tiles, a building's ghost, the blast's cube and ring ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Cursor and marks).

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
