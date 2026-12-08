# T-NEW — The fortress screen hands its map drawings over as marks

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. A refactoring of the fortress screen's drawing with no change in what the glyphs show; runs in parallel with the other foundation tasks.

## Why

The fortress screen draws seven things on the map by writing cells itself: the selection box and its border, a zone rectangle's valid and blocked tiles, the room border, the depot's gaps, the building ghost, the fuse zones and the blast preview (`drawSelection` … `drawBlastPreview` in `src/ui/screens/fortress.ts`). In graphics mode the map is not cells, so these must reach the map painter as data ([graphical-mode.md](../01-architecture/graphical-mode.md) § `MapMark`).

## What to do

- `src/render/map-marks.ts` (new): the `MapMark` union of graphical-mode.md, with whatever fields the seven drawings need to be redrawn exactly (a box's corners and whether it is being drawn; a tile list with its style; the ghost's building, orientation and each tile's validity and fell flag; the blast preview's cube and ring).
- In the fortress screen, each `drawX` becomes `marksX(): MapMark[]`, computed from the same state; `drawScreen` collects them into `this.mapMarks` (read by the app through the screen's `mapMarks()`), then paints them through the glyph mark painter.
- `src/ui/map-marks-cells.ts` (new): the glyph mark painter, which writes exactly the cells the seven functions write today (the same `Surface` calls: `invertMap`, `put`, the box's text-colour rule, the cursor's cell kept).
- Do not edit `src/ui/surface.ts` (T-NEW-ui-marks owns it): use its existing methods.

## Files

Owns: `src/render/map-marks.ts`, `src/ui/map-marks-cells.ts` (both new) and the drawing section of `src/ui/screens/fortress.ts` (`drawScreen` to `drawBlastPreview` and their helpers). T-NEW-iso-in-game later changes the same file's map arithmetic, after this task merges.

## Spec

None changes; 23 § Graphical mode › Marks describes the seam.

## Tests

- Every file under `test/golden/render/` byte-identical, the `m8-panels` and designation goldens included.
- `test/unit/ui/t-new-map-marks.test.ts`: for a box being drawn, a selection, a zone rectangle over valid and blocked tiles, a ghost on a tree, a fuse zone and a blast preview, the screen's marks name the right tiles and styles, and the glyph painter writes the same cells as before (compare against the cells drawn on the base commit, kept as a small fixture).

## Gates

lint, typecheck, docs:check; `npx vitest run test/unit/ui test/golden`; CI on the branch (`e2e: N passed`: `designate-by-drag`, `drag-place`, `build-and-stockpile` draw these marks). Every golden byte-identical, no sweep.
