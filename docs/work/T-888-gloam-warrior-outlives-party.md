# T-888 — A Gloam warrior outlives its party on three-years-p4-5

**Source:** [T-883](../archive/tasks/T-883-stranded-outside-warning.md)'s paired sweep, change run 47240830126, job `sweep (p4-5, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

T-883 moved `three-years-p4-5` at shift 150 into a T-176 invariant failure that its base (47213981205) did not reach:

`hostile.party-missing (gloam_warrior) from tick 148800: t148800: creature 117441416 partyId=117441407 role warriors state approach`

A warrior still approaching names a party entity that no longer exists. T-883 changes only dwarves' sleep and retreat, so the timeline moved into an existing gap in 18's party bookkeeping: a party ended (left, broken or removed) while a member was still on the map, or a member made after its party was gone. [T-879](../archive/tasks/T-879-gloam-siege-loiters-p4-5.md) works on the same seed's siege parties at shift 50 and may touch the same code.

## What to do

- Replay `three-years-p4-5` at shift 150 on GitHub to tick 148,800 and find how the party was removed with a member left.
- Fix 18's rule: a party ends only when its members are gone or leaving, or a member whose party ends leaves or takes another party's goal. Fix the invariant only if a partyless warrior is designed.
- A unit test of the path.
