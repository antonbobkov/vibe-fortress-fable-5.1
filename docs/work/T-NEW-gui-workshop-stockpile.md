# T-NEW — Graphics: workshops, stockpiles and the building panels

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The mock's workshop and stockpile screens, in the sidebar (D-256) ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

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
