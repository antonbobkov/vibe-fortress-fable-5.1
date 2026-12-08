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

## Decisions

- **The painter replaces the renderer in graphics mode, for every screen.** `Game` makes a `GraphicalUiPainter` beside the map painter when the Display setting is `graphics` and drops it in glyphs; `drawCells` sends the frame's cells and its surface's marks to it, or to the `Renderer` as before. The `Surface` of every frame now carries `mode` (the display in effect), so a panel can lay out for graphics. Glyph mode makes exactly the calls it made before: every file under `test/golden/render/` is byte-identical.
- **Four passes** (`painter.ts`): backgrounds, marks in the order recorded, iron rules, glyphs. A black cell is dark stone (`gui_stone_dark`), a `panel_bg` cell is stone (`gui_stone`), a cell inverted to the `text` colour (glyph mode's focus or selection where no mark says so) is brass with its dark text, any other background is drawn as itself (a legend swatch, a zone colour). Map holes are never touched.
- **Text is the atlas's glyphs.** Every word is drawn from the same `GlyphAtlas` sheets as in glyph mode, at the same pixels; a test proves a cell with no mark draws the same text pixels as the renderer.
- **The un-inversion.** A selected row, a hot button and an active tab were inverted by their widget; under their plate the painter swaps a cell's colours back when its background is the lighter, so the words read in their own colours on brass or iron.
- **Box-drawing rules are iron.** A box-drawing glyph in `panel_border` (or under a `frame` mark) is drawn as an iron rule from the cell's centre to each edge it joins, lit on its top and left, with a rivet at a corner; in any other colour it stays a glyph. So every boxed panel, separator and sidebar edge is iron before the panels record their `panel` marks (T-973). A `panel` mark draws its own frame through the middle of its edge cells and hides the edge's box glyphs, and puts its title (the run of text on the top edge) on a brass-edged plate. Its stone is laid only over stone cells, so a coloured cell inside a panel keeps its colour.
- **A key cap is its brackets.** The `[` and `]` cells of a key cap are not drawn; the cap is a dark plate with an iron rim across the mark's cells, inset a quarter cell at each side, and its key is drawn in `gui_lantern` (dim when its button is dim).
- **Marks that stand for their cells** (bar, toggle, scrollbar) hide their glyphs. A bar's fill is `round(value × inner / max)` px of its trough, in `text_good` or `text_bad` by tone, brass for a skill, and for a need or a value the colour its `▓` cells were drawn in. A toggle is a slotted plate with its handle up and green when on, down and iron when off. A scrollbar's thumb is an iron plate, `rows / of` of the groove, at `at / of`.
- **Icons and portraits draw their glyph fallback**: an icon is a plinth and a portrait an iron frame, with the cells' glyph drawn over each, until the atlas's icons (T-956) and the portraits (T-959) are drawn there. A card is a stone plate tinted by its tone with a stripe of the tone at its left (note grey, alert amber, danger red, mood `hollow_violet`, trade brass).
- **Not done: hover and press.** 24 § Marks has buttons lit on hover and sunk when pressed, and hovered rows lit; the painter has no pointer state yet (the app keeps none outside the screens). Follow-up T-NEW-gui-hover-press, which also folds these painting rules into 24 § Marks (24 is not this task's file).
- **Theme.** Six palette rows numbered last (`row-order.md`): `gui_stone` #211E25, `gui_stone_dark` #17151A, `gui_iron` #4A505B, `gui_iron_light` #9AA3B1, `gui_brass` #C9963E, `gui_lantern` #FFB347, from the T-920 mock's tokens. The colorblind palette keeps them (no red and green pair among them); the state tones are the palette's own rows and follow it. The look's numbers are `theme.ts` constants in sixteenths of a cell (`GUI_UNIT_CELL_PX`): bevel 1, rivet 3, iron rule 2 units; the stone is a 256 px × 8-row texture per colour and cell size, made once, with a fine grain (±5%), a 16 px mottling (±7%) and a faint diagonal tooling, from a hash: no random stream.
- **Picture goldens on a raster canvas.** `backend-raster.ts` (the iso draw list's backend) does not exist yet, and the painter draws through `Ctx2D`, so the tests draw on `test/unit/ui/graphical/raster-canvas.ts`: a `Ctx2D` over an RGBA buffer whose `fillText` stamps the bundled font's design bitmaps, so the atlas reads back the real glyphs. The goldens `iso/gui-settings` and `iso/gui-units` hash the whole 1280 × 800 frame (the units one with the map rect zeroed, so the map layers' tasks do not move it) and write PNGs under `out/golden/iso/`.

## Spec

`glyphs-and-colors.md` § State and UI colors: the six `gui_` rows and a line on what they are. 24 § Marks is unchanged: its rules hold as written; the painting rules above go into it with T-NEW-gui-hover-press.

