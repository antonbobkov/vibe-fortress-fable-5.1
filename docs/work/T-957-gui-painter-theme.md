# T-957 — The graphical interface painter and its theme

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-929, T-934 · **Status:** open

Phase 4, the graphical interface. The base every screen task builds on; parallel with all phase 3 tasks.

## Why

The interface in graphics mode keeps its cells and draws them in carved stone, iron and brass ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface); D-256).

## What to do

- `ui/graphical/theme.ts`: the theme's colours as palette rows (`gui_stone`, `gui_stone_dark`, `gui_iron`, `gui_iron_light`, `gui_brass`, `gui_lantern`) added to `glyphs-and-colors.md` § State and UI colors (new rows number last, `row-order.md`), with the colorblind palette's equivalents; bevel, rivet and stone-noise parameters.
- `ui/graphical/painter.ts`: `GraphicalUiPainter` draws a frame's cells (skipping map holes) on stone, the text in the bundled font, and every `UiMark` kind as 24 › Marks says (`ui/graphical/widgets.ts`). Icons and portraits draw their glyph fallback until their tasks land.
- The app uses it in graphics mode for every screen, the fortress's sidebar, log and status rows included.

## Files

Owns: `src/ui/graphical/{theme,painter,widgets}.ts` (new), the palette rows in `docs/03-content/glyphs-and-colors.md` and `row-order.md` and their export, the painter choice in `src/app/game.ts`.

## Spec

Written: 24 › Graphical interface, Marks. Add the theme colours to `glyphs-and-colors.md`.

## Tests

Unit: each mark kind's drawing on the raster backend (a bar's fill is proportional; a disabled button is greyed; a selected row is brass); a cell with no mark is drawn as its glyph. Picture goldens `gui-settings` and `gui-units` (the Settings screen and the Units panel). E2E `graphics-panels`: open and close every panel by its key in graphics mode with no console error.

## Gates

lint, typecheck, docs:check, content:check, strings:check; the unit tests, the two goldens and the e2e; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
