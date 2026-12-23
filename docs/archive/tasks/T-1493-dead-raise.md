# T-1493 — Unquiet dead E: the raise spell, the risen and what they leave

**Closed:** 2026-12-23, in 38b16024b.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-e) · **Size:** L · **Needs:** T-1482 · **Status:** open

## What to do

- Part E's raising: the `wielder` column, the raise branch, `Risen`, the remains, the three new fade triggers. No caster carries it yet.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `bone_raise`, `bone_caps`, `bone_not_raisable`, `bone_caller_dies`, `bone_dwarf`, `bone_hall_cannot`, `bone_save`.

## Decision

- 13, not 25, emits `RisenFell` and splits the stone: 13 makes the remains, and 18 has destroyed the dead hostile before 25 hears of it.
- `Item.stoneSplit` marks a dead caller's wand, so the channel carries no spell for anyone and Look can say so.
- The reason `raid_ended` is dropped: a party ends only when no member is at large, so its caller has died, is caged or has left.
- Which bodies can be raised, and `RAISE_MAX_SIZE`, live in 13 beside the corpses.
- "Walking" is kept on 14's record of the dead (`buildings.walks(dwarfId)`): no slab names a dwarf whose body is up. 10 has no word for a dead dwarf's body on this branch; when the lingering brings one, it reads this.
- A dwarf's child's corpse now carries `Corpse.juvenile`, so that it can be told from a grown dwarf's. A world's hash moves only where a child dies.
- The risen bears the body's weapon, shield and ammunition but wields nothing; all of it drops when it falls.
- With nobody in sight it walks for the three nearest it can reach in turn, so a shut door before the nearest does not hold it.
- `Raised.first` makes a caller's first raising an alert and the later ones notes; a dwarf's is always an alert.
- A raised dwarf's end is told by `RisenFell` alone: its `CreatureDied` makes no line.
- The testing embark brings no wand of raising.
- The looks are the mock-ups' picks 2 and 3. The words `own colour` and the second token of the `named` cell are the revenant's part's, written here the same way.
- A body with no picture of its own gone dead (a species outside the art's list) is `creature:risen`, a gloam warrior's.

## Progress

- Tests: `test/unit/runecraft/t1493-raise.test.ts`, each acceptance row by name; the caller there is a hexer with a bone in its wand.
- Sweep: skipped (light-testing week).
