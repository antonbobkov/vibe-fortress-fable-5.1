# T-1947 — The alert door waits for those outside while the foe walks in

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a paired sweep · **Status:** in progress (five steps, being measured)

Winter 26 of Year 4, an ambush at the gate. Hearth was called at once. Three children were outside, so the hatch below the gate, on Lock on alert, stayed open for `ALERT_LOCK_GRACE_TICKS` (400, eight hours). The children were dead long before. Goblins came down through the open hatch into the hall; I shut it by hand.

The page of the door now says that it waits, how long, and that Locked shuts it now. The rule is the same.

## Proposal

A door on alert gives up waiting when a foe on his feet is nearer to it, by walk, than every dwarf it waits for, and a walk of some ten steps or less away. Grazing animals outside already hold it no longer, and soldiers at their posts do not either (T-1880).

It shuts some dwarves out who would have got in, so it wants the sweep: dead in ambushes and raids, with civilians counted apart.

## Done when

A test with a dwarf far outside, a goblin five steps from the hatch and the alert: the hatch shuts. With the dwarf nearer than the goblin it waits for him.

**Check:** `out/t-playtest-76-saves/26-wi26-ambush-on-kolbein`, `27-wi26-goblins-below-the-hatch`.

## Progress

**Built** at ten steps first, on branch `t-door-and-wounded`: a foe on his feet with ten steps or fewer to the door, and fewer than every dwarf it waits for, locks it (`src/systems/buildings/door-foes.ts`, `tickAlertDoors`); the log and the door's page say why; `test/unit/buildings/door-stops-waiting.test.ts`.

**The rule for keeping it**, written on 2027-01-01 before anything was measured. Fights are played again from saves, each by four arms with the same rolls: as before, T-1947 alone, T-1948 alone, both. A fight in which neither rule acts is the same in every arm and counts as no difference. Dead are counted apart for soldiers, other adults and children. Intervals are the middle 95 of 100 of 10,000 draws of whole saves. T-1947 (alone against before, and as part of both against T-1948 alone) stays only if all of these hold, over the saved fights and the forced ones each:

1. Dead a fight, all of the hall: the upper end of the interval is below +0.10.
2. No group (soldiers, other adults, children) has its whole interval above 0.
3. Fights that cost ten or more, or half the hall, are not up by more than 1 in 100.
4. In the fights where the rule acted the dead are not more on average, and fewer foes come through the doors, or later.
5. Long halls in pairs, nine years: the dead and the living at the end are not worse by an interval that leaves out 0, and no more than one hall falls that stood before.

If one of the two fails, it is taken out and the other is handed back alone.

**Measured** on 2027-01-01 against `f5ae9bbfb`: 3,144 fights from 786 saved raids, ambushes and sieges, and 1,392 forced on the 58 play-test saves (half ambushes, half sieges). Run 53187658374 played them all; run 53207411711 played the 1,083 in which a rule had acted again on the finished code, every arm for the same 4,000 ticks. The numbers are the second run's, the others counted as no difference.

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

By its letter point 5 holds, for it asks for all the dead together. The interval of those who are no soldiers leaves 0 out, so a second dozen was played.

**The rule for the second dozen**, the coordinator's, written on 2027-01-01 before it was played. Twelve more halls of nine years, on seeds not played before (`three-years-p0-3`, `-4`, `p1-3`, `-4`, `p2-4` to `-6`, `p3-3`, `-4`, `p4-4` to `-6`), both rules against T-1948 alone (branch `t-door-and-wounded-1948`), so that the difference is this rule's only. T-1947 stays only if both hold; otherwise T-1948 goes in alone.

1. In the second dozen by itself the dead who are no soldiers change by less than +2.5 a hall.
2. In the two dozens together their interval is not wholly above 0.

**The second dozen** (run 53231595743): **the rule is not kept**, and T-1948 goes in alone.

| Dead a hall, change | Second dozen | The two together |
| --- | --- | --- |
| No soldiers | **+2.67** (-3.1 to +11.4); 157 to 189 | +4.04 (0.00 to +9.0) |
| Soldiers | -3.08 (-5.7 to -0.5); 166 to 129 | -1.08 (-3.3 to +1.3) |
| All | -0.42 (-7.2 to +7.8); 323 to 318 | +2.96 (-2.2 to +8.8) |

Point 1 fails, narrowly: +2.67 is not less than +2.5. One hall makes it, `p1-4` with 46 more; the other eleven have 14 fewer together. In one ambush there, on day 386, the gate locked with 18 outside and 17 died. The other arm never had that ambush, for the two histories had parted by then, so it shows how the harm is done and not what the rule cost. Of the two dozens together those killed (not bled) are up by more than chance: +3.04 a hall (+0.8 to +5.8).

**Who dies** (874 of the saved fights in which the door locked early, with the same dwarves followed in both arms from that tick; both arms with T-1948):

| | Dwarves | Died, the door waits | Died, it locks at ten steps | At five steps |
| --- | --- | --- | --- | --- |
| Outside, no soldiers | 1,596 | 232 | 275 | 230 |
| of them with 11 to 40 steps to the door | 302 | 115 | 164 | 138 |
| Inside, no soldiers | 21,026 | 145 | 83 | 75 |
| Inside, soldiers | 6,180 | 270 | 114 | 141 |

So it is those locked out who die, above all the ones who were a run of eleven steps or more away; nearer ones die as often either way. In the 138 forced fights it is worse for them: of 98 outside 68 died with the door that waits, 85 at ten steps, 80 at five. Those inside live for it, about seven of every ten of them soldiers. A dwarf locked out has no shelter and goes back to work in the open until a foe is at him (19 § Hearth alert retreat).

**Two other forms**, fought again from the same saves, against T-1948 alone:

| Dead a fight | Saved, no soldiers | Saved, all | Forced, no soldiers | Forced, all |
| --- | --- | --- | --- | --- |
| Ten steps, as built | -0.022 (-0.083 to +0.042) | -0.214 (-0.327 to -0.104) | -1.05 (-2.09 to -0.23) | -1.79 (-3.43 to -0.46) |
| **Five steps** | -0.082 (-0.133 to -0.036) | -0.245 (-0.348 to -0.149) | -0.50 (-1.26 to +0.10) | -0.90 (-2.09 to +0.04) |
| Ten steps, and it opens and waits again once no foe is within ten | -0.022 (-0.082 to +0.040) | -0.200 (-0.314 to -0.090) | -1.11 (-2.12 to -0.33) | -1.81 (-3.43 to -0.54) |

**Proposed next:** five steps in place of ten. In the saved fights no more of the locked out die than with a door that waits, and most of the gain inside stays. In the forced ones more of them still die (+0.12 each, +0.01 to +0.23), and it saves about half of what ten steps do. It was picked after the numbers were seen and no long hall was played with it, so it wants its own rule and its own halls. To open again changes nothing.

The code is on branch `t-door-and-wounded`, the two other forms and the fights on `t-door-and-wounded-measure`.

## Five steps

**Built** on branch `t-five-steps`, from `origin/t-batch-next` at b9bdaa9ae: the same rule with a number of its own, `ALERT_GIVE_UP_STEPS` = 5. `ALERT_FOE_STEPS` (10) is only T-1948's now.

**The rule for keeping it**, written on 2027-01-01 before anything of it was dispatched; 1 and 2 are the coordinator's, the rest says how they are counted. Both must hold.

1. **Halls.** 24 new pairs of nine years, this branch against b9bdaa9ae, on seeds no run has used: `three-years-p0-61` to `-64`, `p1-61` to `-64`, `p2-61` to `-66`, `p3-61` to `-64`, `p4-61` to `-66`. The change in all the dead a hall is 0 or less, and that of those who are no soldiers is less than +1.0. Each is the mean of the differences with the largest and the smallest left out (of 24, 22 count), each figure leaving out its own two.
2. **Fights.** 300 or more fights from saves of these halls and not of the old ones, the same rolls in both arms: the change in the dead who are no soldiers, a fight, has an interval whose upper end is below +0.03.

How the fights are counted:

- The saves are of every raid, siege and ambush of the 24 halls of b9bdaa9ae, from the tick it comes. Each is fought by the script's own commands and with Hearth called at once, four times each with other rolls, every arm for the same four days.
- Only fights in which a door stopped waiting count, and there must be 300 of them. All the others are the same in both arms and would only make the interval narrower. The figure over all fights is told beside it and decides nothing.
- The interval is the middle 95 of 100 of 10,000 draws of whole halls, for the fights of one hall are not independent.

A pair that the runner loses is played again on the same seed. Nothing is added after the numbers are seen.

If either fails, the rule is struck out for good, the reason is written here, and no third number of steps is tried.
