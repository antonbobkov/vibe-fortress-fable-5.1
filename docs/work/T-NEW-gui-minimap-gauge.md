# T-NEW — Graphics: the minimap and the level gauge

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme, T-NEW-iso-in-game · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The mock's minimap and z slider, as conveniences over keys that already exist ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The minimap of the view's level (discovered tiles by material colour, the view's frame, hostiles red, dwarves by state) and the level gauge over the map view's right edge; a click centres or steps the level; the Settings row `Minimap`.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/graphical/minimap.ts` (new), its Settings row and strings.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: a click on the minimap centres on the tile under it; the gauge steps the level; the setting hides both. Golden `gui-minimap`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
