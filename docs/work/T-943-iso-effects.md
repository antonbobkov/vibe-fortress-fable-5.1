# T-943 — Projectiles, spells, hit flashes and blood on the graphical map

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-942 · **Status:** open

Phase 3. Owns `layers/effects.ts`.

## Why

Combat must be seen: bolts and arrows in flight, spells cast and landing, hits and the fallen ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Projectiles and effects).

## What to do

- `layers/effects.ts`: projectiles by their ammunition's sprite turned along their flight and lifted half a level; spells by `fx:<spell id>` (cast, flight, impact) from the events the painter receives; the hit flash; blood stains kept per tile in presentation memory until the tile changes or `ISO_STAIN_DAYS` pass (a new constant of 23, *unmeasured*).

## Files

Owns: `src/render/iso/layers/effects.ts`, the one constant row it adds to 23 and `render/constants.ts`.

## Spec

Written: 23 › Projectiles and effects; add `ISO_STAIN_DAYS` to § Tuning constants.

## Tests

Unit: a bolt's sprite turns with its direction and the camera; a spell's three phases follow its events; stains clear when the tile changes. Golden `iso-volley` (a scripted volley on a test world).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
