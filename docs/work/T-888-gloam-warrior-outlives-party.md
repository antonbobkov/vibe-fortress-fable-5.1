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

## Cause

Party 117441407 was an ambush of six. It came in on a day's turn (t146,400) and was sprung 20 ticks later (t146,420), while the rest of it was still trickling in: 18 spawns a party's members over `ARRIVAL_TICKS` (100), from a pending list the system keeps apart from the party. The three-year script's ambush log (run 47240830126) has it `ended` the day it sprang with one member dead, while warrior 117441416 killed a dwarf at t147,897, after the party had ended, and a dog bled out from its blow at t153,347.

18 ends a party when no member *on the map* is in it (every listed member dead, caged or gone), and its member list holds only those already spawned. The members already there stood at the edge they had come in by, so a retreat took them off the map at once (or they fell), and the party was `gone` before the rest had arrived. The pending spawns did not look at their party: they came into the ended party, which no think touches, and fought on. A day later (`PARTY_HISTORY_DAYS`) the Party entity was destroyed under them, and the T-176 check found a warrior naming a party that no longer exists. T-883 only moved the timeline (which dwarves were outdoors when the ambush came) into this gap.

The same check would find a second case the three-year script never plays: a member caught in a cage stays in its cage when its party ends (18 § Party AI), still naming the party, and so names a destroyed party a day later.

## Decision

- **A member still to come when its party has ended does not come.** A pending spawn whose party is `gone` (or already destroyed) is dropped. The party ended on its last member on the map, as every party does; it emitted its `RaidEnded` and the legend has its ending, so a member arriving after it would belong to nothing. A party in `retreat` still receives its late members: they arrive at their edge in a retreating party and leave with it, as before (18 § Arrival and warning).
- **No creature names a party that is gone.** When an ended party's entity is destroyed, a member still naming it (after the first rule, only a caged one can) gets `partyId` 0: it is nobody's, as a loose rockgnaw is. While the ended party is kept it still names it, so the raid lines count it as caught (18 § Party AI).
- **The invariant stays.** A raider that walked in after its party ended is not designed.
- Unit test `test/unit/threats/t888-party-ends-before-all-arrive.test.ts`: an ambush whose first member leaves before the other five arrive (the old rule spawns all five into the ended party), a raid sent home once all of it has come (unchanged), and a caged member after its party is destroyed (the old rule leaves it naming the destroyed party). Probe `test/perf/t888_party_probe.test.ts` (`T888_PROBE=1`) traces how each party ends on a sweep seed-shift, and any hostile spawned into an ended party.
