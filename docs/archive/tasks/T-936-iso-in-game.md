# T-936 — The graphical map in play: MapView, camera controls and picking

**Closed:** 2026-12-08, in 24036170.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-929, T-930, T-933, T-935 · **Status:** open

Phase 2. Owns the fortress screen's map arithmetic; runs beside the map content tasks, which own only their layer files.

## Why

With the terrain drawn, the player must be able to play on it: pan, zoom, turn, step levels and click tiles, with every key working as in glyph mode ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Camera, Picking, Keyboard and mouse; [graphical-mode.md](../../01-architecture/graphical-mode.md) § `MapPainter` and `MapView`).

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

## Decisions (as done)

- **The `MapView` grew four methods** (graphical-mode.md § `MapPainter` and `MapView`): `tileAtCell(col, row)` for a pointer that comes without its pixel (the unit tests' screens), `panPx(dx, dy)` for the graphics drags, `marginPan(p, margin)` (the arrows' steps that keep the cursor `CURSOR_SCROLL_MARGIN` inside: glyph mode the old edge arithmetic, graphics whole arrow steps by the diamond's screen position, a cursor step being half a diamond) and `follow(p)` (glyph mode the old `followBox`, graphics the middle half of the map rect's pixels). `followBox` moved to `render/map-view-glyph.ts`; `ui/screens/fortress.ts` re-exports it.
- **Who moves the camera.** The fortress screen still moves it through the host (`pan`, `changeZ`, `centerOn`, `home`, `zoom(delta, at?)`), so the ninety test hosts that stub those work unchanged; the app hands each to the view of the mode. The turn, a graphics drag and Look's follow go to the view itself. A host with no `mapView()` gets a glyph view over its `ui` and layout.
- **The graphics view owns the camera the painter draws with** (`IsoMapPainter`'s new `camera` option; with none the painter follows the glyph camera as T-935 left it). The saved camera stays the glyph one: the view re-centres on the glyph view's centre whenever `camX`/`camY` differ from what it last read or wrote, and writes `toGlyph` back after every move. In graphics mode the app's per-frame clamp is the view's (it keeps the picture's place when the sidebar opens or shuts, by `panPx` of half the change, and writes the clamped glyph camera back), and the glyph mode's "widened camera" restore is not recorded, so a panel opening never re-centres the picture.
- **`Auto` measures the map view with the sidebar shut** (the canvas width), so opening a panel never changes the zoom; 23 › Camera says so.
- **Turn keys:** `turn_left` (`Ctrl+←`) and `turn_right` (`Ctrl+→`), one row each, Help wording "turn the camera a quarter left / right"; `Ctrl+→` turns the picture clockwise (`IsoCamera.turnBy(+1)`). A turn keeps the centre and does not end Look's follow, as zoom does not; in glyph mode the keys are consumed and do nothing.
- **Zoom:** in graphics mode `Ctrl` + wheel and `Ctrl+↑↓` step `ISO_ZOOM_LEVELS` at the pointer (the keys at the pointer while it is over the map, else the centre) and store the level reached as `graphicsZoom`, as the glyph zoom stores its level. The Settings row `Graphics zoom` (`Auto`, `1×` … `4×`) is the last row, after `Wheel up goes`, and is drawn only while the display is graphics: it scales nothing in glyph mode, and the glyph Settings screen (golden `m8-screens`, `t332`) stays byte-identical; `SETTINGS_GRAPHICS_ZOOM_OPTIONS` in `ui/constants.ts`. The graphics picture golden `gui-settings` gains the row.
- **D-255's drag:** in graphics mode a left press with no tool and no panel picking waits: once it moves `MAP_DRAG_PX` (4 device px, new in 24 § Tuning constants, *unmeasured*) it pans with the ground under the pointer and ends follow; released before that it is the click ladder's click, on the release. `Shift` + press keeps glyph mode's press-and-select. The middle drag pans by pixels in graphics mode, by cells in glyph mode as before.
- **Pointer pixels:** `CellPointer` and `CellWheel` carry optional `px`, `py` (canvas device px), which the app fills; `platform/input.ts` already gave the pixel and is unchanged.
- **`creatureAt`** picks from the painter's `creatureBoxes()`, empty until T-942's creatures layer reports its sprite boxes (T-942's work file already names them); the click ladder asks it first and treats a hit as a click on the creature's tile.
- **The e2e hook** `isoView()` gives `{ centre, z, turn, zoom, tileAt(x, y), screenOf(tile) }` in canvas-local CSS px, null in glyph mode.
- **Expectations changed:** none.
- **Follow-up:** `Space` + left drag, which 23 and 24 say pans in both modes, is not implemented in either (T-995).
- **Gates run:** lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/ui test/unit/render test/golden` green locally, every render golden and the world hashes unchanged, `gui-settings` moved by its new row (PNG looked at); the e2e `graphics-designate` and `display-mode` locally; CI run 48080606515 on the branch green (unit in four shards, e2e 50 passed). The real app checked in the browser with `?display=graphics` (pan, `Ctrl+↓` zoom, wheel level, `Ctrl+→` turn, drag pan, click to Look, a dig box dragged), no console errors.
