# T-NEW — Graphics: the creature view (the dwarf sheet)

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-portraits-units · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The dwarf sheet is where the player reads a dwarf ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- Look's creature view in graphics mode: the portrait, needs as bars, skills with level pips and progress, the mood gauge, thoughts with their hint cards, health on a body outline, the worn and held gear as a paper doll of item icons, the animal and hostile views likewise.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/panels/look-dwarf.ts`, `look-animal.ts`, `look-hostile.ts`, `look-activity.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: every line of the glyph view has its graphical place (a test that walks the glyph view's facts and finds each in the graphics layout's cells or tooltips). Golden `gui-dwarf`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
