# T-1923 — A soldier on duty walks to and fro when the fight he goes to comes and goes

**Closed:** 2027-01-01.

**Source:** [errands begun and dropped](../../../reports/audits/2026-12-31-errands-begun-and-dropped.md) · **Kind:** fault · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** done

## What happens

Two rules ask what is so at this moment and forget it at the next.

- **To a comrade** (`combat/to-comrade.ts`). He sets out for one of the hall whom a beast goes for, and turns back to his post when the beast looks away. When it
  looks again he sets out again. In the save `67-s03-wi7-eight-dead`, from tick 1090, a soldier at 35,49,28 turns round nine times in 90 ticks between his post at
  36,57,28 and a hunter fourteen levels down. He never leaves the head of the stair. 95 to 110 dwarf-hours in 48 saves, 38 soldiers.
- **A foe inside the doors** (`combat/foe-inside.ts`). A meal, a talk or a seat ends when a foe comes in. When the foe steps back over the line, the call is gone at the
  same tick, and the soldier sits down again. In `67-s13-su16-siege-coming` with the Hearth alert, dwarf 251660095 leaves his seat three times between ticks 2113 and
  2168. About 160 dwarf-hours, nearly all in halls under siege.

## What could be done

Each call lasts a little after it is last heard: an hour, say. A soldier under way to a comrade goes on to where that one was fought, and one called from his meal
stays up until the hour is over. `FoesInside.last` is there for the second already. The first needs a new optional field on the soldier (whom he goes to, and until when).

It is a change of how squads fight, so it wants the fights fought again (the arenas), not only a sweep.

## Done when

A test holds a soldier whose comrade is gone for and let be in turn, every ten ticks: he comes to him. Another holds a foe who steps in and out at the door: the
soldier leaves his meal once. The fights of the arenas are lost no more often than before.

## Progress

- **A foe inside the doors**: who steps out at the door counts as in for an hour (`INSIDE_STAY_TICKS`), with no new state; `16470cbf5` on `t-word-of-work`, test in `test/unit/combat/t1825-come-when-called.test.ts` (16 calls before, 4 after).
  **Written down before the runs:** against `e2e6b7530`, this alone, by the same ambushes and sieges as T-1922, and it goes in by the same measure of the dead.
- **To a comrade**: left. It needs a field of its own on the soldier, and a squad on *pursue* now goes by itself to a beast at one of ours (T-1916), which is part of the same case: count again what is left of it first.

**What the fights say**, the half inside the doors (runs 53097419513 and 53092045099; the intervals draw the saves and the rolls): forced ambushes, 640 pairs, all dead 1.83 to 1.82, −0.01
(−0.05 to +0.03), civilians −0.01 (−0.04 to +0.02); sieges again, 576 pairs, all dead 4.44 to 4.38, −0.07 (−0.21 to +0.01). Passed. So it goes in.

**What the probe says** (run 53101075680): meals, talks and seats broken off again and again for a call, 139 dwarf-hours to 88 over the 48 saves. The task stays open for the other half, *To a comrade*.

**To a comrade, counted again: written down before the count** (branch `t-loose-ends-probe`, `test/perf/dither/comrade.ts`, on `bc27f901a`, which holds T-1916). The same 48 saves, three days each, four
ways: as saved; with the Hearth alert for a day; every squad active and on pursue; the same with an ambush forced on the first and the third day. Three rolls each. It notes each way to a comrade that
ends because the foe looked away or they became too few, before the soldier came. *Lost* is a chain of three such ways or more by one soldier to the same comrade, each begun within six hours of the last, from first to last.
It *may have cost somebody* when the one who was gone for is killed or bleeds to death within six hours of such a turn, and the soldier had no more steps left to him than ticks were left.
The first probe is played again beside it, for the hours as they were counted before. **Worth a field on the soldier** if the lost hours are more than one in a thousand of the soldiers' hours on duty, or if it
may have cost more than one in a hundred of the dead. Else the numbers go here and the task is closed.

**What the count says** (run 53126376637, 576 games, 567,000 soldier-hours on duty). Lost: 583 hours, 1.03 in a thousand: 0.29 as saved, 0.05 under Hearth, 1.16 with every squad on pursue, 2.5 with ambushes
too. Of 1,256 killed or bled to death, 64 had been gone for and dropped within six hours before (5 in 100), 14 of them killed by a blow and 50 bled out. As saved it is 2 of 236. By the first probe (run
53125468877) 56 dwarf-hours are left of some 100. Both marks are passed, narrowly the first. Whether it costs lives the count does not show: most of the 50 lay bleeding and would have needed a
medic, no soldier, and of the 14 the soldiers turned back from 9 because they were too few, which is as it should be. So it is built, and the fights decide.

**Built:** who has set out goes on for an hour after the foe has let the other be (`COMRADE_STAY_TICKS`, `Soldier.goesTo`), and stands by him.
**Written down before the runs:** this alone against its parent. Forced ambushes, 16 saves with 20 rolls, plain and with the alarm; sieges again, 12 saves with 24 rolls, plain and under Hearth; and the count above
with the same rolls. It goes in if the interval of all dead lies above 0 in neither, the two changes together are not above +0.05, and the lost hours fall by half. Else it comes out again and the task is closed.

**What the fights say** (run 53131809971; the intervals draw saves and rolls). Forced ambushes, 640 pairs: all dead 1.892 to 1.848, -0.044 (-0.119 to +0.020). Sieges again, 576 pairs: 4.389 to 4.405, +0.016
(-0.087 to +0.127). No harm and no good shown. **But it does not do what it was for:** the lost hours rise from 583 to 3,332. Of these 2,934 are one save, `66-s20-wi12-troll` (212 before); without it they are
371 before and 398 after. The dead who had been gone for and dropped are 65 for 64. Why was not measured; likely, as a dwarf walks some eight tiles in an hour, he mostly goes a stretch farther and turns round all the same, and then
has farther home. So by what was written down it is out again.

**Closed without the half *To a comrade*.** What is left of it is 0.3 in a thousand hours on duty in halls as they were saved, and 1 to 2.5 in a thousand with every squad on pursue. It is not worth a field on
the soldier. The code that was measured is `61a9554f9`; whoever takes it up again should look at why the foe lets go, not at how long the soldier remembers.
