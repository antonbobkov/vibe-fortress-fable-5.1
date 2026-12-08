# T-1014 — Draw blood stains under the creatures and items on their tile

**Source:** [T-943's work file](../archive/tasks/T-943-iso-effects.md) › Decisions · **Size:** S · **Needs:** T-943 · **Status:** open

## Why

The effects layer runs in the renderer's moving pass at `TileLayer.Projectile`, after the creatures and items of its tile, so a blood stain would cover their feet. It is hidden instead while a creature stands or an item lies on its tile: a fight's blood appears only once the fighters move off.

## What to do

- Give the effects layer a floor call at the ground's place in the moving pass (after the overlays, before the items: `TileLayer.Overlay` or a key between it and `TileLayer.Item`), and draw the stains there, always.
- Move `ISO_STAIN_DAYS` (`layers/effects.ts`) and `ISO_STEP_TWEEN_MS` (`layers/creatures.ts`) to `render/constants.ts`, their home by 23 § Tuning constants.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/layers/effects.ts`, `src/render/iso/layers/creatures.ts`, `src/render/constants.ts`.

## Spec

23 › Projectiles and effects (the stain is drawn under what stands on it); `01-architecture/graphical-mode.md` § Map layers.

## Tests

Unit: a stain under a standing creature is drawn before it.

## Gates

lint, typecheck, docs:check, the unit test; `iso/effects-volley` moves only where a stain lies under a creature; every golden under `test/golden/render/` byte-identical. Presentation only, no sweep.
