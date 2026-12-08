# T-NEW — The graphical map in play: MapView, camera controls and picking

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-929, T-930, T-933, T-NEW-iso-terrain-renderer · **Status:** open

Phase 2. Owns the fortress screen's map arithmetic; runs beside the map content tasks, which own only their layer files.

## Why

With the terrain drawn, the player must be able to play on it: pan, zoom, turn, step levels and click tiles, with every key working as in glyph mode ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Camera, Picking, Keyboard and mouse; [graphical-mode.md](../01-architecture/graphical-mode.md) § `MapPainter` and `MapView`).

## What to do

- `render/map-view-glyph.ts`: the glyph `MapView` over `UiState.camX`, `camY`, `z` and the layout, behaving exactly as today's code; `render/iso/map-view-iso.ts`: the graphics `MapView` over `IsoCamera` and `picking.ts`, writing the glyph camera back as it moves.
- The fortress screen reaches the map only through `MapView`: `pointOfCell`, `centerPoint`, the cursor's keyboard steps (`cursorStep`), the cursor scroll margin, the edge scroll, Look's follow box and every `camX`-relative computation. Pointer events carry their pixel as well as their cell, so the iso view picks by pixel and by sprite (`creatureAt` before `tileAt` in the click ladder).
- The app: the camera of each mode, the switch keeping the centre and the level, the graphics zoom preference (`Auto` and `ISO_ZOOM_LEVELS`, a Settings row `Graphics zoom`), `Ctrl` + wheel and `Ctrl+↑↓` zooming at the pointer.
- Keys: Map keymap rows `turn_left` `Ctrl+←` and `turn_right` `Ctrl+→` (`ui-keymap-and-screens.md` § Map, `content:export`); arrows pan along the screen arrows; the drag rules of D-255 (left drag with no tool pans in graphics mode; `Shift` + left drag selects in both modes).
- The e2e hook: `isoView()` → `{ centre, z, turn, zoom, tileAt(x, y), screenOf(tile) }`.

## Files

Owns: `src/render/map-view-glyph.ts`, `src/render/iso/map-view-iso.ts` (new), the map arithmetic and input of `src/ui/screens/fortress.ts`, `src/ui/screen.ts` (`CellPointer` gains `px`, `py`), `src/app/game.ts`, `src/platform/input.ts` (the pixel), the Map keymap rows and the Settings row with their strings.

## Spec

Written: 23 › Camera, Picking, Keyboard and mouse; 24 › Input model (Mouse), Settings. Fold D-254 and D-255 into the spec as they stand and leave their rows for the owner.

## Tests

`test/unit/ui/`: in glyph mode the fortress screen's tile under every cell, cursor steps, edge scroll and follow are what they were (the existing tests unchanged, plus a cell-by-cell comparison over a viewport); in graphics mode a click on a wall's top designates the wall at every turn, the cursor reaches every tile by arrows, a mode switch keeps the centre and the level, a turn keeps the centre. E2E `graphics-designate`: with `?display=graphics`, turn once, drag a dig box by the mouse, and the designations are the tiles under the box.

## Gates

lint, typecheck, docs:check, content:check, strings:check; the unit tests and the e2e above; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
