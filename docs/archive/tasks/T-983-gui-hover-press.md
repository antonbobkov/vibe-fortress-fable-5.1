# T-983 — The graphical interface lights what is hovered and sinks what is pressed

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-957's work file](T-957-gui-painter-theme.md) · **Size:** S · **Needs:** T-957 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

24 § Graphical interface › Marks has a button "lit on hover, sunk when pressed" and "hovered rows lit". T-957's `GraphicalUiPainter` draws every mark from the frame's cells and marks alone: the app keeps no pointer cell or button state outside the screens, so nothing is lit or sunk yet. T-957 also made painting rules that 24 § Marks does not state (T-957 did not own 24).

## What to do

- `app/game.ts`: keep the pointer's cell and whether the primary button is down (from the pointer events it already routes), and hand them to `GraphicalUiPainter.draw`.
- `ui/graphical/painter.ts` and `widgets.ts`: a button, tab or row under the pointer drawn lit (the hot plate's lantern tint), a button under a pressed pointer drawn sunk (its bevel reversed, its text one pixel down).
- 24 § Graphical interface › Marks, as spec text, T-957's rules: black cells are dark stone and panel cells stone; a cell inverted to the text colour with no mark is brass; a selected row, hot button or active tab shows its words un-inverted on its plate; box-drawing lines in the border colour are iron rules with rivets at corners; a key cap's brackets are the cap; a bar's need or value fill takes the colour its cells were drawn in.

## Tests

Unit: a button under the pointer is lit, under a pressed pointer sunk, and the same button elsewhere is neither; a hovered row is lit. Every file under `test/golden/` byte-identical (the picture goldens draw with no pointer).

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`. No sweep.

## Decisions (made while building it)

- **The app keeps the pointer.** `Game` keeps the pointer's cell and whether the left button is held (`UiPointer`, set by `pointerDown`, `pointerMove` and `pointerUp`; cleared by the canvas's `mouseleave`, which `app/game.ts` listens for beside `contextmenu`) and hands it to `GraphicalUiPainter.draw` with every frame. A move to another cell redraws in graphics mode even on a screen that takes no moves. The picture goldens draw with no pointer, so none moves.
- **What is lit:** the last `button` (not disabled), `tab` or `row` mark recorded whose cells hold the pointer's (`hoveredMark`), so a button on a row is lit and not the row. A lit button is the hot plate's lantern tint (`litTop`, `litBottom`, a lantern lit edge; a hot one's rim lantern); a lit inactive tab the same; the active tab's brass edge turns lantern; a lit row gets a lantern wash (`GUI_HOVER_WASH` 16%, see-through, so a coloured cell keeps its colour); a selected row's brass edge turns lantern.
- **What is sunk:** the lit button while the left button is held: its bevel reversed (a shadow under its top edge, the face dark above and light below, a lit bottom edge), its words and any key cap inside it a drawing unit lower (a pixel at a 16 px cell), cut at the cell's bottom so nothing spills into the row below.
- **See-through fills without `globalAlpha`:** `Ctx2D` has no alpha, so a wash is a 1 × 1 canvas of the colour and alpha stretched by `drawImage` (cached); the raster canvas of the tests blends it as the browser does.
- **24 › Marks** now states T-957's painting rules (stone, brass, un-inversion, iron rules and rivets, key caps as their brackets, a bar's colour) and the hover and press rules.

## Tests

`test/unit/ui/graphical/t983-gui-interaction.test.ts` (T-983): a button under the pointer is lit, under a pressed pointer sunk with its words a unit lower, the same button elsewhere neither; a disabled button is never lit; a hovered row is lit and a button on a row is what is lit; through the game, a main-menu row lights under the pointer and not once it leaves.

## Gates (run, for all seven: T-983, T-1015, T-1016, T-1018, T-1020, T-1021, T-1022)

lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/ui test/golden` (271 files, 1852 tests); every file under `test/golden/render/` and the world hashes unchanged; picture goldens moved: `iso/gui-alert` (ring of cells gone), `iso/gui-embark` and `iso/gui-embark-supplies` (fields as troughs), `iso/gui-confirm` new; CI ci.yml run 48198530772 on c5b8f181, every job green, e2e: 51 passed. Screenshots of each changed screen and state looked at.
