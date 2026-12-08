# T-NEW — Graphics: the remaining sidebar panels, the trade session and the labor manager

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

Every panel must be complete in graphics mode before the parity audit ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- Icons and layouts for Designate, Build, Zones, Jobs, Labors, Orders, Stocks, Military (but its squad list), Animals, Civilizations, Mood, Log, Overlays, Calendar and Debug; the trade session's two columns with item icons and merchants' portraits; the labor manager's grid with labor and skill icons.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: the files of those panels and of `src/ui/screens/{trade_session,labor_manager}.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each panel records its marks and keeps its actions. Goldens `gui-build`, `gui-labors`, `gui-trade`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
