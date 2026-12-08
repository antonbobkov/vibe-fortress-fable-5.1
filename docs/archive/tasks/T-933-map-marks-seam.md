# T-933 — The fortress screen hands its map drawings over as marks

**Closed:** 2026-12-07, in e5efc043.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. A refactoring of the fortress screen's drawing with no change in what the glyphs show; runs in parallel with the other foundation tasks.

## Why

The fortress screen draws seven things on the map by writing cells itself: the selection box and its border, a zone rectangle's valid and blocked tiles, the room border, the depot's gaps, the building ghost, the fuse zones and the blast preview (`drawSelection` … `drawBlastPreview` in `src/ui/screens/fortress.ts`). In graphics mode the map is not cells, so these must reach the map painter as data ([graphical-mode.md](../../01-architecture/graphical-mode.md) § `MapMark`).

## What to do

- `src/render/map-marks.ts` (new): the `MapMark` union of graphical-mode.md, with whatever fields the seven drawings need to be redrawn exactly (a box's corners and whether it is being drawn; a tile list with its style; the ghost's building, orientation and each tile's validity and fell flag; the blast preview's cube and ring).
- In the fortress screen, each `drawX` becomes `marksX(): MapMark[]`, computed from the same state; `drawScreen` collects them into `this.mapMarks` (read by the app through the screen's `mapMarks()`), then paints them through the glyph mark painter.
- `src/ui/map-marks-cells.ts` (new): the glyph mark painter, which writes exactly the cells the seven functions write today (the same `Surface` calls: `invertMap`, `put`, the box's text-colour rule, the cursor's cell kept).
- Do not edit `src/ui/surface.ts` (T-934 owns it): use its existing methods.

## Files

Owns: `src/render/map-marks.ts`, `src/ui/map-marks-cells.ts` (both new) and the drawing section of `src/ui/screens/fortress.ts` (`drawScreen` to `drawBlastPreview` and their helpers). T-936 later changes the same file's map arithmetic, after this task merges.

## Spec

None changes; 23 § Graphical mode › Marks describes the seam.

## Tests

- Every file under `test/golden/render/` byte-identical, the `m8-panels` and designation goldens included.
- `test/unit/ui/t-new-map-marks.test.ts`: for a box being drawn, a selection, a zone rectangle over valid and blocked tiles, a ghost on a tree, a fuse zone and a blast preview, the screen's marks name the right tiles and styles, and the glyph painter writes the same cells as before (compare against the cells drawn on the base commit, kept as a small fixture).

## Gates

lint, typecheck, docs:check; `npx vitest run test/unit/ui test/golden`; CI on the branch (`e2e: N passed`: `designate-by-drag`, `drag-place`, `build-and-stockpile` draw these marks). Every golden byte-identical, no sweep.

## Decisions

- **The union is graphical-mode.md's, with the fields spelled out.** `box` (corners, `drawing` or `selection`), `tiles` (six styles), `ghost` (`at`, `building`, `orientation`, and per tile `ok` and `fells`) and `line` (`rune`). Nothing was added to the kinds or the styles. `render/map-marks.ts` declares its own `TilePoint` (render may not import `ui/`, and `render/map-view.ts` is the mode-setting task's); the shape is the same as the panels', so the types are interchangeable. Once `map-view.ts` is on master, `map-marks.ts` should import its `TilePoint`: [T-972](../../work/T-972-one-tile-point.md).
- **The screen decides which tiles; the painter decides the cells.** The screen keeps every rule of what is shown: a designation box only on the levels it spans, a selection and a zone rectangle on their first corner's level, a fuse ring without the charges' faces and without a tile where a creature the map shows stands, the blast preview's cube and ring on the view's level. The glyph painter keeps every rule of how: the glyphs and colours, the clip to the map rectangle, and the cursor's cell kept under a box (by `invertMap`), a zone rectangle, a fuse ring, the blast cube and a rune's line, but not under a room opening, a depot gap or a ghost, as before.
- **A tile list carries its tiles, on any level; the painter draws the view's level.** A room's open border and the depot's gaps are handed whole (the screen used to skip other levels itself). A ghost's tiles are drawn where they fall, whatever their level, as before.
- **The blast preview is two or three marks**: its cube (`tiles`/`blast`, or `line`/`rune` for a burst rune) and its ring (`tiles`/`fuse`, the fuse zones' style: the same `∙` in the ghost's red). Unlike a charge's zone, the preview's ring does not leave out a creature's tile, as before.
- **A drag of a one-tile type is one ghost per tile** (`at` is the tile, `fells` false), as graphical-mode.md's "one ghost per tile of the rectangle" reads; a single ghost's `at` is the placement's origin (the aim when the origin is off the map).
- **The marks are painted in the old order** (selection, selection border, room, depot, ghost, fuse zones, blast preview), so overlaps resolve as before. The screen keeps them in `marks`, read through `mapMarks()`.
- **The fuse zones are gathered over `viewColumns()`**, the glyph view's columns, so T-936 swaps that one helper for `MapView.columns()`.
- **The fixture** `test/fixtures/t933-map-marks-cells.json` was drawn by the screen on the base commit (0a5165e7, `T933_RECORD=1`): for each of eleven set-ups (a box being drawn and one spanning levels, a selection, a zone rectangle over rock and floor, a room's openings, a ghost over trees, a refused ghost, a bed drag, two charges' fuse zones, a keg's and a rune's blast preview), the map cells the draw changed over a patterned buffer, with the map cursor's cell set. The depot's gaps need a caravan's way and are checked on the painter alone.
