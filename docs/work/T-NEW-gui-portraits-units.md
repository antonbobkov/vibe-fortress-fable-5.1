# T-NEW — Graphics: portraits, and the Units, squads and population lists

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme, T-931 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

A dwarf should look the same in the list, the sheet and on the map ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- `ui/graphical/portraits.ts`: the 32 × 32 bust from `appearanceOf`, a soldier's helm, a species' portrait for the unnamed; drawn through `portrait` marks.
- The Units list (both tabs), a squad's member list, the Population panel and the immigrants' lines with a portrait, an activity icon and the mood coloured.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/graphical/portraits.ts` (new), `src/ui/panels/units.ts`, `units-all.ts`, `population.ts`, the squad list of `military.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: the same name gives the same portrait and the map sprite's appearance; the Units rows in graphics mode hold the glyph rows' words. Golden `gui-units-portraits`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
