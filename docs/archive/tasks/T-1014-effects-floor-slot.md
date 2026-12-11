# T-1014 — Draw blood stains under the creatures and items on their tile

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-943's work file](T-943-iso-effects.md) › Decisions · **Size:** S · **Needs:** T-943 · **Status:** open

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

## Decisions (as done)

- **The floor call.** `drawStains` in `layers/effects.ts` runs in the moving pass at `TileLayer.Overlay`, listed after the overlays (one row in `renderer.ts`'s `MOVING_LAYERS`, the caching task's file), so a stain is drawn after the moving overlays and before the items, buildings, plants and creatures of its tile. The layer's frame detection keeps a seen set per call (floor and top), so the two calls a tile do not start two frames.
- **Under a creature: always. Under an item: still hidden.** A tile's items are usually a static picture, drawn before every moving one, which a stain in the moving pass would cover; so the stain is not drawn while an item lies on its tile (a corpse lies on its own stain). 23 › Projectiles and effects and § Draw order say so.
- **Constants.** `ISO_STAIN_DAYS` and `ISO_STEP_TWEEN_MS` are in `render/constants.ts` (T-999 for the second).
- **Golden.** `iso/effects-volley` moves in all three views, only by the bleeding warrior's stain, now drawn under him (176 px each; `effects-volley-*-cmp-region0.png` in the scratchpad's `gfx/t981/`).
- **Tests.** `t943-effects.test.ts` › T-1014: a stain under a standing creature is drawn before it; a stain under an item is hidden. The T-985 stain test no longer asserts the stain hidden under the wolf.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
