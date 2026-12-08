# T-961 — Graphics: workshops, stockpiles and the building panels

**Closed:** 2026-12-08, in f5be5398.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The mock's workshop and stockpile screens, in the sidebar (D-256) ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The workshop panel's recipes as cards with item icons, a recipe that cannot be made dimmed with a lock and its reason as the tooltip; the worker picker with portraits.
- The stockpile editor's categories as toggle tiles with icons, what it holds as an item grid with counts; the building panels (container, rack, candle stand, hive, depot) with item icons.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/panels/building.ts`, `stockpile-editor.ts`, `depot.ts`, the workshop panel's file.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each recipe card names its recipe and its inputs as the glyph row does; toggling a category tile sends the same command as its row. Goldens `gui-workshop` and `gui-stockpile`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **The workshop panel's file is `orders.ts`** (its `drawWorkshopPanel`); this task touched only that function, the shared `wrappedList` (two optional hooks: a row's own `lines(width)` and a `decorate` call per drawn row, both unused in glyph mode, so the Orders panel and Add order draw as before) and a graphics section at the file's end. The Orders panel itself is T-966's.
- **Pictures are `icon` marks over one cell that holds the content row's glyph in its colour** (`drawIcon` in `building.ts`, with `itemIcon`, `categoryIcon`, `matchIcon`, `buildingIcon`, `creatureIcon`): keys `item:<id>`, `item-cat:<path>`, `building:<id>`, `creature:<id>`, read through the atlas's `SpriteKeyTable` so the glyph is the one the atlas falls back to. A recipe input or a want that names a category or a tag rather than an item (`fuel`, `drink`) takes its category's key. The painter still draws an icon mark as a plinth under its glyph; drawing the atlas's art there is a follow-up (below), after which T-948's and T-949's item art shows with no change here.
- **A recipe is a card** (`recipeCard`): the output's picture, two cells, the glyph row's words (`• Barrel`, `○ Bed · no log`), and each input's picture with its count past one, right-aligned on the first line when they fit and on a line of their own (four cells in) when not. A makeable card is a `card` mark in the `trade` tone (brass stripe), an unmakeable one `note` (grey) with an `icon:ui/lock` mark over its `○`; the selected card is a selected `row` (brass). Its tooltip is the row's words with the whole note (the shared one too) and the inputs by name. The lock's key is new: T-956 draws it (follow-up), until then the `○` shows on its plinth.
- **The worker picker** gives each dwarf two rows: a `portrait` mark (2 × 2 cells, the species glyph in its first cell until T-959's portraits draw there), the `●`/`○` and name, then the skill and busy words, split at the row text's first ` · `. `Anyone` has no portrait. The selected row is a selected `row`, the assigned one `marked`.
- **Stockpile tiles** replace the tree in graphics mode with the tree's own state: two tiles a line over `visibleRows` (children follow their opened parent), `tree.selected` is the selected tile, `tree.scroll` the first tile shown (a multiple of two). A tile is a `row` mark, its category's picture, its name, the tree's arrow and its `[■]` box; the box is a `toggle` mark unless partial (`[▪]` stays a glyph, the toggle mark has no third state). The click regions match the tree's: the name selects and opens, the box toggles (`toggleCategory`, the same `SetStockpileFilter`). The tooltip is the row's words as the tree draws them, so no new string.
- **What a stockpile holds** is new in graphics mode (glyph mode shows only its usage): under the tiles, `Holds:` (`ui.building.contents`, reused) and a grid of 7-cell places, the picture and the units, grouped by item type and material over the zone's tiles and their containers, the most first; tooltips `ui.building.contents_type`; `Holds nothing` (`ui.building.contents_none`) when empty, `+n` in the last place when they do not all fit. The tiles take the lines they need and keep at least four rows for it when six remain for the tiles. No new string key: `strings.ts` is not this task's file.
- **Building and depot panels**: `BuildingLine.icon`; in graphics mode `drawBuildingLines` draws a line's picture in its first cell and its words two cells in (its wrap width two less), and records a `row` mark per line with an action. Pictures: the building's own before its name, a caged creature, the first held and first wanted item, a rack's items and rows' outputs, a candle stand's wanted candle, a hive's honeycomb, each contents line its category. The depot's rows put the goods' picture after the `▶`, each a `row` mark.
- **Glyph mode is untouched**: every branch is behind `s.mode === 'graphics'`; glyph mode records no new mark and writes the same cells, so every render golden is byte-identical.

- **Gates**: the six static checks; `npx vitest run test/unit/ui test/golden` (240 files, 1721 tests); CI run 48074596243 on the branch, every job green, e2e: 49 passed. Screenshots of every window in graphics mode were looked at.
