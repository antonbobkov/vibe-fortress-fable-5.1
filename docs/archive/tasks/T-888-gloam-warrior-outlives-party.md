# T-888 — A Gloam warrior outlives its party on three-years-p4-5

**Closed:** 2026-12-04, in ef7675ba.

**Source:** [T-883](T-883-stranded-outside-warning.md)'s paired sweep, change run 47240830126, job `sweep (p4-5, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

T-883 moved `three-years-p4-5` at shift 150 into a T-176 invariant failure that its base (47213981205) did not reach:

`hostile.party-missing (gloam_warrior) from tick 148800: t148800: creature 117441416 partyId=117441407 role warriors state approach`

A warrior still approaching names a party entity that no longer exists. T-883 changes only dwarves' sleep and retreat, so the timeline moved into an existing gap in 18's party bookkeeping: a party ended (left, broken or removed) while a member was still on the map, or a member made after its party was gone. [T-879](T-879-gloam-siege-loiters-p4-5.md) works on the same seed's siege parties at shift 50 and may touch the same code.

## What to do

- Replay `three-years-p4-5` at shift 150 on GitHub to tick 148,800 and find how the party was removed with a member left.
- Fix 18's rule: a party ends only when its members are gone or leaving, or a member whose party ends leaves or takes another party's goal. Fix the invariant only if a partyless warrior is designed.
- A unit test of the path.

## Cause

It still fails at master `3e346e0e`. A trace (run 47368032169: the probe `test/perf/t888_party_probe.test.ts` with `T888_PROBE=1`, master plus the probe, no other code) has the same party, warrior and ticks:

- Party 117441407, an ambush of six, arrives at t146,400; 18 spawns a party's members over `ARRIVAL_TICKS` (100), one every 16 or 17 ticks, from a pending list the system keeps apart from the party. Its first member, an archer, is spotted at once: the ambush springs at t146,401.
- A dwarf kills that archer at t146,432. One of the two members on the map is lost, half the party as its member list counts it: it retreats. The other archer stands at the edge it came in by and leaves at once; the third member spawns at t146,433 into the retreat and leaves too. No member is left on the map: the party is `gone` (`RaidEnded repelled`, t146,433).
- The last three spawn into the ended party anyway, which no think touches. Two lose their nerve on arriving (its morale is spent) and leave at once (t146,450, t146,483); the first of them ends the party a second time, with a second `RaidEnded`. Warrior 117441416 (t146,466) has a dwarf in reach and fights: it kills a dog (t146,626) and a dwarf (t147,897), and walks on alone.
- `PARTY_HISTORY_DAYS` (a day) after the party ended, its entity is destroyed under the warrior, and the T-176 check at t148,800 finds a warrior naming a party that no longer exists.

18 ends a party when no member *on the map* is in it, and its member list holds only those already spawned; the pending spawns never looked at their party. T-883 only moved the timeline (which dwarves were outdoors when the ambush came) into this gap.

The same check would find a second case the three-year script never plays: a member caught in a cage stays in its cage when its party ends (18 § Party AI), still naming the party, and so names a destroyed party a day later.

## Decision

- **A member still to come when its party has ended does not come.** A pending spawn whose party is `gone` (or already destroyed) is dropped. The party ended on its last member on the map, as every party does; it emitted its `RaidEnded` and the legend has its ending, so a member arriving after it would belong to nothing. A party in `retreat` still receives its late members: they arrive at their edge in a retreating party and leave with it, as before (18 § Arrival and warning).
- **No creature names a party that is gone.** When an ended party's entity is destroyed, a member still naming it (after the first rule, only a caged one can) gets `partyId` 0: it is nobody's, as a loose rockgnaw is. While the ended party is kept it still names it, so the raid lines count it as caught (18 § Party AI).
- **The invariant stays.** A raider that walked in after its party ended is not designed.
- Unit test `test/unit/threats/t888-party-ends-before-all-arrive.test.ts`: an ambush whose first member leaves before the other five arrive (the old rule spawns all five into the ended party), a raid sent home once all of it has come (unchanged), and a caged member after its party is destroyed (the old rule leaves it naming the destroyed party). Probe `test/perf/t888_party_probe.test.ts` (`T888_PROBE=1`) traces how each party ends on a sweep seed-shift, and any hostile spawned into an ended party.

## Measurements

Read by the orchestrator, 2026-12-04, at 226724e7 (base `t888-base` = master 3e346e0e):

- **Paired sweep**, base 47367595047 and change 47369698894: **pass**. 1 of 80 seed-shifts moved (p4-5 at shift 150, deaths 160 -> 168 summed over the shift, +1 noise); living +0.25. `sweep (p4-5, 150)`, which failed `hostile.party-missing` at base, passes its invariants. Both sides fail `sweep (p4-4, 50)` on the T-156 witness "seven bedrooms (4)", a master failure since 3e346e0e and not this change's ([T-890](../../work/T-890-p4-4-seven-bedrooms.md)).
- **Defence** 47369704597: pass. **Instrument** 47369711069: pass, no bounds exceeded. **CI** 47369717473: green.
- **Probe** 47387105574 (`T888_PROBE=1`, p4-5 shift 150): no `[t888_orphan]` line and no `hostile.party-missing`. One `[t888_late]` line: an ambush's member spawned on the tick its party was sprung and repelled (t146433), already dead when the line was written; it names no ended party afterwards, so it is not an orphan.
