# T-1947 — The alert door waits for those outside while the foe walks in

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a paired sweep · **Status:** in progress (built; the long halls leave it open)

Winter 26 of Year 4, an ambush at the gate. Hearth was called at once. Three children were outside, so the hatch below the gate, on Lock on alert, stayed open for `ALERT_LOCK_GRACE_TICKS` (400, eight hours). The children were dead long before. Goblins came down through the open hatch into the hall; I shut it by hand.

The page of the door now says that it waits, how long, and that Locked shuts it now. The rule is the same.

## Proposal

A door on alert gives up waiting when a foe on his feet is nearer to it, by walk, than every dwarf it waits for, and a walk of some ten steps or less away. Grazing animals outside already hold it no longer, and soldiers at their posts do not either (T-1880).

It shuts some dwarves out who would have got in, so it wants the sweep: dead in ambushes and raids, with civilians counted apart.

## Done when

A test with a dwarf far outside, a goblin five steps from the hatch and the alert: the hatch shuts. With the dwarf nearer than the goblin it waits for him.

**Check:** `out/t-playtest-76-saves/26-wi26-ambush-on-kolbein`, `27-wi26-goblins-below-the-hatch`.

## Progress

**Built** on branch `t-door-and-wounded`: a foe on his feet with ten steps or fewer to the door, and fewer than every dwarf it waits for, locks it (`src/systems/buildings/door-foes.ts`, `tickAlertDoors`); the log and the door's page say why; `test/unit/buildings/door-stops-waiting.test.ts`.

**The rule for keeping it**, written on 2027-01-01 before anything was measured. Fights are played again from saves, each by four arms with the same rolls: as before, T-1947 alone, T-1948 alone, both. A fight in which neither rule acts is the same in every arm and counts as no difference. Dead are counted apart for soldiers, other adults and children. Intervals are the middle 95 of 100 of 10,000 draws of whole saves. T-1947 (alone against before, and as part of both against T-1948 alone) stays only if all of these hold, over the saved fights and the forced ones each:

1. Dead a fight, all of the hall: the upper end of the interval is below +0.10.
2. No group (soldiers, other adults, children) has its whole interval above 0.
3. Fights that cost ten or more, or half the hall, are not up by more than 1 in 100.
4. In the fights where the rule acted the dead are not more on average, and fewer foes come through the doors, or later.
5. Long halls in pairs, nine years: the dead and the living at the end are not worse by an interval that leaves out 0, and no more than one hall falls that stood before.

If one of the two fails, it is taken out and the other is handed back alone.

**Measured** on 2027-01-02 against `f5ae9bbfb`: 3,144 fights from 786 saved raids, ambushes and sieges, and 1,392 forced on the 58 play-test saves (half ambushes, half sieges). Run 53187658374 played them all; run 53207411711 played the 1,083 in which a rule had acted again on the finished code, every arm for the same 4,000 ticks. The numbers are the second run's, the others counted as no difference.

| Against the code before, dead a fight | Saved | Forced |
| --- | --- | --- |
| All | -0.072 (-0.109 to -0.038) | -0.190 (-0.381 to -0.046) |
| Soldiers | -0.062 (-0.087 to -0.039) | -0.074 (-0.151 to -0.014) |
| Other adults | -0.008 (-0.028 to +0.012) | -0.098 (-0.193 to -0.023) |
| Children | -0.002 (-0.005 to +0.002) | -0.019 (-0.047 to +0.002) |
| Fights that cost ten, or half the hall | -0.002 (-0.005 to +0.001) | -0.005 (-0.014 to +0.003) |
| Where the rule acted | 1.02 to 0.79, in 963 | 8.61 to 6.69, in 138 |

Beside T-1948 the numbers are the same to a hundredth or two. Foes came in past the doors in 18 of the 138 forced fights where it acted, before in 51. Point 4 asks for fewer foes too, and there one save stands against the rule: in `64-s39-su14-horde2` (8 or 9 of the 138) the horde, before a door that locked early, dug its tunnel into the hall, and before it had waited in the open. The count of foes past the doors takes the whole horde for inside from then on, so the average goes up (1.75 to 4.04 a fight); without that save it goes down (1.49 to 0.35). The hall lost 194 in those nine fights before and 96 now.

In the named saves the rule does not act: in `26` the door waits for a dwarf who is nearer than the foe, and in `27` the goblins are below the hatch already. As many live as before (17 and 15).

**The long halls** (run 53207411711, twelve pairs of nine years, both rules together against the code before): no hall fell; 79.6 dwarves at the end against 79.4, +0.2 (-0.8 to +1.0). Dead a hall 19.8 against 13.5, +6.3 (-0.6 to +14.5). Soldiers +0.9 (-2.5 to +4.6), the others +5.4 (+1.0 to +10.6; 151 dead against 86).

By its letter point 5 holds, for it asks for all the dead together and that interval has 0 in it. It holds narrowly, and the interval of those who are no soldiers leaves 0 out, so **this rule is not called safe yet**.

- For chance: in the 484 saved fights that followed the script's own orders, with the same rolls in both arms, the others die as often with the rule as without (0.40 a fight against 0.39; -0.04 to +0.08). Three halls of the twelve hold most of the rise, and 14 of the 65 more dead fell in one ambush that sprang inside the halls, where no alert door has a say.
- Against it: the door now locks with dwarves outside far oftener, as it is meant to. In the ambushes for which the script's squad stood down, somebody was outside as the gate locked in 64 of 85, before in 6 of 92.

**The rule for the second dozen**, the coordinator's, written on 2027-01-02 before it was played. Twelve more halls of nine years, on seeds not played before (`three-years-p0-3`, `-4`, `p1-3`, `-4`, `p2-4` to `-6`, `p3-3`, `-4`, `p4-4` to `-6`), both rules against T-1948 alone (branch `t-door-and-wounded-1948`), so that the difference is this rule's only. T-1947 stays only if both hold; otherwise T-1948 goes in alone.

1. In the second dozen by itself the dead who are no soldiers change by less than +2.5 a hall.
2. In the two dozens together their interval is not wholly above 0.

To take the rule out alone, `tickAlertDoors` in `src/systems/buildings/build.ts` no longer asks `foeAtDoor`.
