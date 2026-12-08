# T-NEW — Designations, zones and every overlay on the graphical map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3. Owns `layers/overlays.ts`; parallel with the other layer tasks.

## Why

Every overlay of 23 step 8 must show in graphics mode, on the ground and never over a creature ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Overlays).

## What to do

- `layers/overlays.ts`: from the scene's overlays, on the topmost drawn surface of each column: designation tints with the queued, assigned and blocked blink; zone tints with the selected zone at twice the alpha and a dashed border on the zone's edge; priority digits, fluid levels and stockpile usage as small marks; temperature; light; jobs, paths, connectivity and chunks; squad stations and patrols; heard tunnels as dotted lines; the undiscovered designation outline.
- The small numeral and mark art in `render/sprites/art/marks.ts`.

## Files

Owns: `src/render/iso/layers/overlays.ts`, `src/render/sprites/art/marks.ts`.

## Spec

Written: 23 › Overlays.

## Tests

Unit: each overlay of the overlay menu draws on a hand-made map and only when switched on; a designation under a dwarf is drawn under the dwarf; a still frame (`animFrame` 0) shows every designation steady. Golden `iso-overlays` (designations, zones and stockpile usage on the reference fortress).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
