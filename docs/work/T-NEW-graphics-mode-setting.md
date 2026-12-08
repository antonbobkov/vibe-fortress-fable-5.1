# T-NEW — The Display setting, its key and the map painter switch

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Runs in parallel with the other five foundation tasks; see § Files for what it owns.

## Why

The owner chose a graphical mode beside the glyphs, picked in a setting ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode), [24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface), [graphical-mode.md](../01-architecture/graphical-mode.md) § The seams). Every other graphical task needs the switch, the map hole in the cell buffer and the `MapPainter` seam to plug into.

## What to do

- **The setting.** `UserSettings.display: 'glyphs' | 'graphics'`, default `glyphs`, read field by field as the other settings are (`readSettings`), saved in the settings store, kept by nothing else. Settings shows it as the row `Display: Glyphs / Graphics`, after Zoom. Strings through the strings table (`strings:check`).
- **The key.** A Global keymap row `toggle_display`, default `F6`, "glyphs / graphics display" (03-content `ui-keymap-and-screens.md` § Global; `content:export`). It acts on every screen as the music key does, and the fortress status row says "Display: graphics." or "Display: glyphs.".
- **The test parameter.** A test build starts in glyph mode whatever the store says; `?display=graphics` starts it in graphics mode (as `?intro=on` lets the setting decide).
- **The seam.** Add `render/map-view.ts` with `DisplayMode`, `TilePoint`, `MapFrame`, `MapPainter` and `MapView` exactly as [graphical-mode.md](../01-architecture/graphical-mode.md) gives them (the interfaces only; the glyph `MapView` is T-NEW-iso-in-game's).
- **The hole.** `GLYPH_MAP_HOLE` in `render/cellbuffer.ts`; `Compositor.compose` takes `holeMap: boolean` in its `ViewState` and, when set, fills the map rect with the hole and composes nothing there (no per-cell work). `Renderer.draw` skips hole cells (it neither fills their background nor draws a glyph), and `Surface.lines()` reads a hole as a space.
- **The switch.** `app/game.ts` keeps `mapPainter: MapPainter | null`: null in glyph mode, where the frame is exactly today's. In graphics mode the frame composes with the hole, calls `mapPainter.paint(frame)` with the map rect in device pixels, then draws the cells. Until T-NEW-iso-terrain-renderer lands, the graphics painter is a placeholder in `render/iso/painter.ts` that fills the rect with `abyss` and writes nothing else, so the switch can be seen and tested. Switching mode takes effect on the next frame and touches no world state; the camera, the level, the open panel and the tool stay.
- **The hook.** `window.__deepholm.display()` returns the mode.

## Files

Owns: `src/ui/settings.ts`, `src/ui/constants.ts` (the settings options and default), `src/ui/screens/settings.ts`, `src/render/map-view.ts` (new), `src/render/cellbuffer.ts`, `src/render/renderer.ts`, `src/render/iso/painter.ts` (new, the placeholder), `src/app/game.ts`, `src/app/main.ts`, the keymap and strings rows in `docs/03-content/` and their exports in `src/content/`. In `src/render/compositor.ts` it touches only `compose`'s top (the hole branch): T-NEW-scene-layers owns the rest of that file and merges after or before it with a trivial rebase.

## Spec

The rules are written: 23 § Graphical mode › The mode, 24 § Graphical interface › Switching, 24 § Settings. Edit them only where the code must differ, and say why in the commit.

## Tests

- `test/unit/ui/t-new-display-setting.test.ts`: the default, a bad stored value falls back, the Settings row cycles and saves, the key toggles, the status line.
- `test/unit/render/`: the compositor with `holeMap` fills the map rect with holes and the rest as before; the renderer skips holes (mock canvas: no `fillRect` or `drawImage` over them).
- E2E `display-mode`: boot with `?display=graphics`, the hook says `graphics`; `F6` goes back to glyphs and `cells()` shows the map again; the world hash is equal before and after.

## Gates

lint, typecheck, content:check, strings:check, interface:check, docs:check; the unit tests above and `test/golden/` (every golden byte-identical); CI on the branch (`e2e: N passed`). Presentation only: no sweep.
