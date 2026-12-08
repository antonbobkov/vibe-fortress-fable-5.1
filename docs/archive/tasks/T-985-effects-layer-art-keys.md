# T-985 — Draw the swing arcs, blasts, blood spray and spell trails on the graphical map

**Closed:** 2026-12-08, in 59365bc8.

**Source:** [T-955](T-955-art-effects.md) · **Size:** S · **Needs:** T-943, T-955 · **Status:** open

## Why

T-955 drew art that no layer task yet shows: the swing arc of a melee blow (`fx:swing/<class>`), the blood a hit throws (`fx:blood/spray`), a flying spell's trail (`trail` of `fx:<spell id>`) and a charge's blast (`fx:blast`, `fx:blast/rune`). 23 › Projectiles and effects now says all four are drawn; T-943's work file names only projectiles, spells, the hit flash and stains.

## What to do

- In `render/iso/layers/effects.ts` (T-943's file, after it lands): on a melee blow, play `swingKey(weaponClass, attack)` from `art/effects.ts` at the attacker in the facing of the blow; on a hit, `fx:hit` and `fx:blood/spray`; while a spell flies, draw `trail` frame k at the k-th earlier point of its path; on a blast (03 § Blasting), `fx:blast` at the charge's face, `fx:blast/rune` for a burst rune.
- Missiles: `flightFrame(dx, dy)` of the screen velocity picks the `fly` frame of `fx:ammo/<ammo id>`; stains by `bloodStainKey(tile hash)`.

## Files

`src/render/iso/layers/effects.ts`.

## Spec

Written: 23 › Projectiles and effects.

## Tests

Unit: a blow plays its class's arc, a natural attack its bite, claw, gore or blow; a blast event plays the blast at the face.

## Gates

lint, typecheck, docs:check, the unit test; every golden under `test/golden/render/` byte-identical. Presentation only, no sweep.

## Decisions (made in the work)

Done in T-943's work ([its work file](T-943-iso-effects.md) › Decisions and › Spec text): the swing arc by `swingKey(weaponClass, attack)` toward the target, `fx:hit` and `fx:blood/spray` on a new (bleeding) wound, `trail` frame k k + 1 half-tiles behind a flying spell, `fx:blast` and `fx:blast/rune` at a charge's face, `flightFrame` of the screen direction, and stains by `bloodStainKey(tile hash)`. Tests in `test/unit/render/iso/t943-effects.test.ts` (`T-985 …`).
