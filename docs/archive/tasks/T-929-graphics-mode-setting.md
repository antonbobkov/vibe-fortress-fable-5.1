# T-929 — The Display setting, its key and the map painter switch

**Closed:** 2026-12-08, in 2c74662e.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Runs in parallel with the other five foundation tasks; see § Files for what it owns.

## Why

The owner chose a graphical mode beside the glyphs, picked in a setting ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode), [24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface), [graphical-mode.md](../../01-architecture/graphical-mode.md) § The seams). Every other graphical task needs the switch, the map hole in the cell buffer and the `MapPainter` seam to plug into.

## What to do

- **The setting.** `UserSettings.display: 'glyphs' | 'graphics'`, default `glyphs`, read field by field as the other settings are (`readSettings`), saved in the settings store, kept by nothing else. Settings shows it as the row `Display: Glyphs / Graphics`, after Zoom. Strings through the strings table (`strings:check`).
- **The key.** A Global keymap row `toggle_display`, default `F6`, "glyphs / graphics display" (03-content `ui-keymap-and-screens.md` § Global; `content:export`). It acts on every screen as the music key does, and the fortress status row says "Display: graphics." or "Display: glyphs.".
- **The test parameter.** A test build starts in glyph mode whatever the store says; `?display=graphics` starts it in graphics mode (as `?intro=on` lets the setting decide).
- **The seam.** Add `render/map-view.ts` with `DisplayMode`, `TilePoint`, `MapFrame`, `MapPainter` and `MapView` exactly as [graphical-mode.md](../../01-architecture/graphical-mode.md) gives them (the interfaces only; the glyph `MapView` is T-936's).
- **The hole.** `GLYPH_MAP_HOLE` in `render/cellbuffer.ts`; `Compositor.compose` takes `holeMap: boolean` in its `ViewState` and, when set, fills the map rect with the hole and composes nothing there (no per-cell work). `Renderer.draw` skips hole cells (it neither fills their background nor draws a glyph), and `Surface.lines()` reads a hole as a space.
- **The switch.** `app/game.ts` keeps `mapPainter: MapPainter | null`: null in glyph mode, where the frame is exactly today's. In graphics mode the frame composes with the hole, calls `mapPainter.paint(frame)` with the map rect in device pixels, then draws the cells. Until T-935 lands, the graphics painter is a placeholder in `render/iso/painter.ts` that fills the rect with `abyss` and writes nothing else, so the switch can be seen and tested. Switching mode takes effect on the next frame and touches no world state; the camera, the level, the open panel and the tool stay.
- **The hook.** `window.__deepholm.display()` returns the mode.

## Files

Owns: `src/ui/settings.ts`, `src/ui/constants.ts` (the settings options and default), `src/ui/screens/settings.ts`, `src/render/map-view.ts` (new), `src/render/cellbuffer.ts`, `src/render/renderer.ts`, `src/render/iso/painter.ts` (new, the placeholder), `src/app/game.ts`, `src/app/main.ts`, the keymap and strings rows in `docs/03-content/` and their exports in `src/content/`. In `src/render/compositor.ts` it touches only `compose`'s top (the hole branch): T-932 owns the rest of that file and merges after or before it with a trivial rebase.

## Spec

The rules are written: 23 § Graphical mode › The mode, 24 § Graphical interface › Switching, 24 § Settings. Edit them only where the code must differ, and say why in the commit.

## Tests

- `test/unit/ui/t-new-display-setting.test.ts`: the default, a bad stored value falls back, the Settings row cycles and saves, the key toggles, the status line.
- `test/unit/render/`: the compositor with `holeMap` fills the map rect with holes and the rest as before; the renderer skips holes (mock canvas: no `fillRect` or `drawImage` over them).
- E2E `display-mode`: boot with `?display=graphics`, the hook says `graphics`; `F6` goes back to glyphs and `cells()` shows the map again; the world hash is equal before and after.

## Gates

lint, typecheck, content:check, strings:check, interface:check, docs:check; the unit tests above and `test/golden/` (every golden byte-identical); CI on the branch (`e2e: N passed`). Presentation only: no sweep.

## Decisions (as done)

- **The hole is glyph index `0xFFFF`** (`GLYPH_MAP_HOLE`). No glyph has that index, so `GlyphMap.char` already reads it as a space and `Surface.lines()` needed no edit (`ui/surface.ts` is T-NEW-ui-marks's). The hole cells keep `black` in fg and bg.
- **The compositor's hole branch** sits right after the buffer is cleared, before every per-frame index: with `holeMap` it fills the map rect's rows with the hole and returns. Outside `compose` it adds only the optional `ViewState.holeMap` field and the `GLYPH_MAP_HOLE` import.
- **The renderer** skips the whole-canvas `clearRect` when the frame has a hole (every other cell is an opaque fill), splits background runs at hole edges, and never fills or blits a hole. A frame with no hole makes exactly the calls it made before.
- **The frame order** in graphics mode: compose with the hole, the fortress screen and the tutorial write their cells, the painter paints the map rect in device px (`layout.map × atlas.cellPx`), then the renderer draws the cells. Cells the UI writes over the map (the selection box, a ghost, a tooltip, a dialog) still draw over the picture until the map-marks seam moves them to marks.
- **`MapFrame.marks` is `readonly unknown[]`** for now: `render/map-marks.ts` belongs to T-NEW-map-marks-seam, which was not in. Whichever of the two merges second points the field at `MapMark` (one line); the app hands `[]` until then.
- **The mode lives in `UserSettings.display`**; `Game.display` reads it from the painter (`null` is glyphs). The painter is created or dropped in `applySettings`, so the Settings row, the key, Reset to defaults and a loaded store all switch it, on the next frame, with nothing else touched.
- **The test build's mode** is applied by `Game.startDisplay` after the store loads and is not saved by itself; a later change of any setting saves whatever mode is showing.
- **The key** is handled in `Game.handleKey` beside the music key (a screen that does not use F6 passes it to the app; a key capture keeps it), so `ui/screens/fortress.ts` is untouched. Its wording needed an `ACTION_IDS` row in `src/ui/keymap.ts` (the keymap throws on a wording with no id), and its strings are UI defaults in `src/ui/strings.ts`: two files outside the task's list, one line and five lines.
- **The Settings row** is after Zoom, as decided. The screen's `value` and `change` now switch on the row's name, not its index. Seven tests step down the list by count and step one more now; four tests that used `F6` as a free key for rebinding use `F10`.
- **The spec** was written by T-928 (23 § Graphical mode › The mode, 24 § Graphical interface › Switching, 24 § Settings). This task added only the content rows (`ui-keymap-and-screens.md` § Global and § Settings) and the Settings wireframe (`ui-screens/menus-and-world.md`).
