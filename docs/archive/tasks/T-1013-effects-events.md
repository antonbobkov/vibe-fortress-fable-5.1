# T-1013 — Hand the map layers the events: every blast, and each spell's true target

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-943's work file](T-943-iso-effects.md) › Decisions · **Size:** S · **Needs:** T-943 · **Status:** open

## Why

The graphical map's effects layer learns blows, casts, hits and blasts from the readers, because `IsoRenderer.onEvents` hands its events to the layer cache and the scene only. So it shows a blast only for a packed charge whose face changed: a misfire, powder set off by fire, a jolted cask of oil and a blast trap (03 § Blasting, `Blasted` with `cause` `misfire`, `fire`, `jolt`, `trap`) flash nothing. And it guesses where a support spell lands: Mend on the nearest wounded creature of the caster's faction (the patient is in `SpellCast.targetId`), Ward on the caster only (every warded creature is in `Warded`).

## What to do

- Let a map layer receive the renderer's events (a hook beside `registerDirtyRule`, per renderer), and in `layers/effects.ts` play `fx:blast` at every `Blasted`'s `tile` (`fx:blast/rune` for `cause: 'rune'`) instead of reading the charges, the impact of a `SpellCast` at its `tile`, and Ward's impact on each `Warded` creature.

## Files

`src/render/iso/renderer.ts` (the hook), `src/render/iso/layers/effects.ts`.

## Spec

23 › Projectiles and effects (what the map learns from events); `01-architecture/graphical-mode.md` § Map layers.

## Tests

Unit: a misfire's and a trap's `Blasted` play the blast at their tile; a Mend's impact plays on its `SpellCast` target.

## Gates

lint, typecheck, docs:check, the unit test; every golden under `test/golden/render/` byte-identical. Presentation only, no sweep.

## Decisions (as done)

- **The hook.** `src/render/iso/layer-events.ts`: `registerEventRule((scene, events) => void)` from a layer file, and `layerEvents(scene, events)`, which `IsoRenderer.onEvents` calls after the cache and the scene (one line in `renderer.ts`, the caching task's file). Its own file, not `layer-cache.ts`, to stay out of the caching task's. The plants (T-981) and weather (T-1008) layers use it too. No sim event was added: `Blasted`, `SpellCast` and `Warded` already carry what is needed.
- **Effects.** The layer keeps the events heard and plays them at its next frame: `fx:blast` at every `Blasted`'s `tile` (`fx:blast/rune` for `cause: 'rune'`), whatever its cause; the reading of 03's charges is gone. Daze (`single`), Dread and Mend play their impact at their `SpellCast`'s `tile` (the target's, the patient's), in the target's place on a shared tile, once the cast's four frames are done; Ward on each `Warded` creature; Call still on its newest summon (the reader), since its `SpellCast` names the caster. The cast at the caster is still read from the blow (16), so the cast and its impact keep their timing. The guess of Mend's patient is gone.
- **Known gap.** A blast whose tile is still a block (a charge too weak to break its face) is not seen: the moving pass visits no block (as in T-1006).
- **Tests.** `t943-effects.test.ts`: a blast at every cause's `Blasted` (charge, misfire, fire, jolt, trap, rune), played once; Mend's impact on its `SpellCast` patient, not the nearest wounded; Ward on every warded creature, and nothing without the events; the Daze test now sends its `SpellCast`.
- **Golden.** `iso/effects-volley`'s script sends the hexer's `SpellCast` and the charge's `Blasted` instead of scripting 03's charges; the Dread and the blast draw exactly as before (the moved pixels are T-1014's stain only).
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
