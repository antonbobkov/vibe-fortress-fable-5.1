# T-1483 — Unquiet dead A, first half: the tomb's tier, the remembered dead, epitaphs, the tomb panel

**Closed:** 2026-12-23, in 753d863d5.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-a) · **Size:** M · **Needs:** — · **Status:** open

## What to do

- Part A rules 1 to 3 and the tomb panel's rows.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- Part A's acceptance rows for them.

## Decision

- The epitaph gives the dwarf's age at death ("Aged 84.") in place of its years in the hall: a dwarf's arrival is not recorded, and recording it would move every run.
- The facts are kept from the death, not taken at the burial, when the dwarf is gone; so a run with a dwarf's death and no burial saves a little more than before, and plays the same.
- The values by tier are read from the `buried_friend` row itself; there is no second constant for them.
- A slab placed for a dwarf whose coffin was destroyed takes the facts of the first epitaph with it.
- The tomb panel's and the epitaph's strings are `ui.zone.tomb.*` and `ui.epitaph.*`, beside the panel's others.

## Progress

Built with T-1484 on t-dead-memory: the remembered dead, the epitaph (Look, the building panel, the legend record), the tomb panel's rows, a friend's burial by the tomb's tier.
