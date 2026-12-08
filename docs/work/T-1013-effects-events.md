# T-1013 — Hand the map layers the events: every blast, and each spell's true target

**Source:** [T-943's work file](../archive/tasks/T-943-iso-effects.md) › Decisions · **Size:** S · **Needs:** T-943 · **Status:** open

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
