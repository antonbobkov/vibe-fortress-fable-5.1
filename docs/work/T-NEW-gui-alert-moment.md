# T-NEW — Graphics: the raid banner, the red edges and raiders' tags

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme, T-NEW-iso-creatures · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The moment a raid arrives should look like one, and say what to do ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The banner across the map view's top for a raid's arrival with its party, count and the three actions as buttons with their keys; the `danger` tint on the map view's edges while the hearth alert stands or a raid is on the map; raiders' red rings and name tags on the map (in the creatures layer's hook); the Threats panel with hostiles' portraits, the morale gauge and renown as a bar.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/raid-lines.ts`, `src/ui/panels/threats.ts`, `src/ui/graphical/banner.ts` (new), the tag hook in `src/render/iso/layers/creatures.ts` (one function, after T-NEW-iso-creatures merges).

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: the banner appears on `RaidArrived` and closes on `Esc` or a click; its buttons do what their keys do. Golden `gui-siege`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
