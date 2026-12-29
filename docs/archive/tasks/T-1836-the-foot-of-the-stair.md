# T-1836 — Soldiers and goblins crowd on one tile of the stair

**Closed:** 2026-12-28.

**Source:** the soldiers' comparison of 2026-12-27 (the ten five-year halls of the week's sweep) · **Kind:** balance · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Of some 30 soldiers who died over ten five-year halls, 12 to 17 died in goblin ambushes on the gatehouse stair. In hall p1-1 (day 513) five soldiers stood at the stair's foot, went up, and fought nine goblins from one tile of the stair for 600 ticks; all five died. In p1-4 (day 214) five met six goblins the same way and two died.

## Cause

- A soldier with a kill order, a target or a post beyond a stair walks up it, whoever comes down. Both sides then stand on one tile: more than two on a tile are slowed (22 § Crowding), all alike, and four of each side strike (16, The front of a tile). The better fighters and the landing's room count for nothing.
- The front of a tile (T-1630) is not the cause. The first ambushes hinted at it; the fresh ones do not bear it out (below).

## The rule

- Soldiers of a squad on `pursue` who are on their way over a stair that foes are on stop at its end on their own side, spread round it, and fight there what steps off it (16 § Squads, The end of a stair; `combat/stair-end.ts`).
- A kill order and a post stand: the squad only waits with them, `STAIR_WAIT_TICKS` at most with nobody coming off the stair. In the halls the soldiers go up because of a kill order, so a rule that left such an order out would mend nothing.
- They go up at once for one of the hall who is fought up there, unless the foes on the stair are plainly too many.
- An open doorway counts as a place beside the stair: the four tiles round the halls' gatehouse stair are all doorways.
- Foes have no such rule. A squad on `hold` goes nowhere anyway, and our own raids abroad keep their own conduct.
- Left out: a wounded soldier does not step back for a fresh one. The squad's rules on the wounded stand as they are.

## Checked

**In the arena** (`test/perf/t1836_stair_arena.test.ts`, 100 fights a row, soldiers dead of five; the squad has a kill order):

| Fight | As today | As today, no front of a tile | Stair held | Stair held, no front |
|---|---|---|---|---|
| 6 goblins, a foot like the gatehouse's | 0.20 | 0.18 | 0.10 | 0.09 |
| 10 goblins, the same foot | 1.10 | 1.17 | 0.18 | 0.43 |
| 10 goblins, a foot in an open room | 1.08 | 1.32 | 0.51 | 0.48 |
| 10 goblins at peril 3 against steel, an open room | 1.47 | 1.70 | 1.18 | 0.95 |

In an open room some rows show no gain (60 fights each: 5 iron on a post against 10 goblins 0.58 to 0.50; 9 steel against 10 0.82 to 0.87; 5 iron against 6 0.10 to 0.20). `STAIR_WAIT_TICKS` made no difference there: the goblins come at once.

**In the halls**, every ambush of the ten five-year halls was played on four ways from the tick it was sprung, for 1800 ticks, under the same commands (measure run 52435090519, code on `t-stair-fight-probe`). 71 ambushes; in 26 the squad held a stair, or fought on one without the rule.

| | As today | Stair held | As today, no front of a tile | Stair held, no front |
|---|---|---|---|---|
| Soldiers dead on or beside a stair | 23 | 17 | 19 | 17 |
| Soldiers dead | 32 | 26 | 23 | 23 |
| Civilians dead | 40 | 46 | 39 | 35 |
| Ticks with both sides on one tile of a stair | 7047 | 2176 | 4759 | 2352 |

- The rule does what it says: the crowd on the stair is mostly gone. Fewer soldiers died in five ambushes and more in two. The change is -6 soldiers (95 % by resampling the ambushes: -17 to +3) and 0 in all (-19 to +25), so the halls do not show that it helps.
- It has a price. In p3-3, day 309, three soldiers held the foot against eight goblins and died. The goblins were then in the hall, and twelve civilians died; without the rule the three died up on the stair, the goblins turned back there, and two civilians died. Without that hall both sides of the count lean the rule's way (-7 soldiers, -7 in all), still within chance.
- With the front of a tile off and nothing else changed there are 9 fewer soldiers dead (-19 to -2) and 10 fewer in all (-21 to -2): fewer soldiers in five ambushes, more in none. The arena says the opposite. Four ways were compared, so this is a lead and no proof. It says nothing about gates and sieges, for which T-1630 was made.
- Whole halls, one game each, tell nothing: 73 dead by goblins within a day and a half of an ambush with the rule, 65 without, 97 with the front of a tile off (run 52424018731); p3-3 alone moves the sums by more than that.

**Not checked:** raids, sieges and beasts with the rule; a stair's head in the arena (a unit test only); the constants one by one.

## The second measurement: the plan

Decided by the orchestrator on 2026-12-28 and written down before any of its games was started.

**The rule was mended first.** In p3-3, day 309, three held the foot against eight: the rule never asked how many come. Now nobody makes a stand when the foes on the stair and the rest of their parties are more than `STAIR_ODDS_PERCENT` (200) percent of those who would hold it. It is judged when the stand begins, so nobody leaves the landing because one of them fell; those too few do as their order says. The number is chosen from that one case and from the arena, where five hold against ten; it is not tuned further.

**Games.** Eighteen halls that nobody has played: `three-years-p1-5` to `p1-10`, `p2-5` to `p2-10`, `p3-5` to `p3-10`, five years each at perils 1, 2 and 3, with the mended hall script. The game itself is played as today, without the stair rule. From the tick each ambush is sprung two loads run beside it for 1800 ticks under the same commands: one with the stair rule, one with the front of a tile (T-1630) off. An ambush sprung while another is followed is not played. About 125 ambushes are expected. Every one counts, however many there are, and no hall is added afterwards. A hall whose job breaks is run once more with the same seed, else left out and named.

**The number that decides:** all of the hall who die (soldiers and civilians) within the 1800 ticks, the arm less the game as today, per ambush. Its interval is the middle 95 % of 10,000 draws of whole halls with all their ambushes, for the ambushes of one hall share its soldiers. Soldiers' deaths are taken the same way.

| Outcome | What is done |
|---|---|
| Over the 71 old and the fresh ambushes together, deaths in all are not up with the stair rule, and the interval of the change in soldiers' deaths lies below zero | The stair rule is merged |
| On the fresh ambushes alone, the interval of the change in all deaths with the front of a tile off lies below zero | Sieges and raids on the gate are played the same way in the same halls, three arms from the tick each arrives, before anything of T-1630 is changed |
| Neither | The branch stays on the shelf, this file says so, and there is no third round |

The 71 old ambushes enter as they were measured (run 52435090519), with the rule before it was mended. They count the loss of p3-3 against it.

## The second measurement: what came of it

Runs 52450389568 and 52454721411, code e96420f4e. All eighteen halls were played, 122 ambushes, none left out; p3-10 fell in its fourth year and counts with its six. In 36 of the ambushes the squad held a stair.

| | As today | Stair held | As today, no front of a tile |
|---|---|---|---|
| **Fresh, 122 ambushes:** soldiers dead | 67 | 55 | 65 |
| civilians dead | 56 | 63 | 57 |
| all dead | 123 | 118 | 122 |
| soldiers dead on or beside a stair | 50 | 36 | 46 |
| **Old and fresh together, 193:** soldiers dead | 99 | 81 | |
| civilians dead | 96 | 109 | |
| all dead | 195 | 190 | |

- **The stair rule is merged,** as the plan has it. Over all 193 ambushes deaths in all are not up (-5; -0.026 an ambush, -0.135 to 0.091), and the soldiers' interval lies below zero (-18; -0.093 an ambush, -0.177 to -0.022). On the fresh ones alone it does so too (-12; -0.098, -0.192 to -0.015).
- **T-1630 stays as it is.** On the fresh ambushes its change in all deaths is -1 (-0.008 an ambush, -0.109 to 0.083). The 10 fewer of the first measurement did not come again. No siege was played.
- **The price.** The rule spares soldiers and does not show that it spares the hall: 13 more civilians died with it (0 to 30, drawn the same way; this was not one of the numbers the plan decides by). It is plainest where a small squad holds and still loses: the goblins are then at the foot and not up on the stair, as in p2-5, day 243 (five soldiers against six, three dead either way, and four civilians more) and in p3-3, day 309, before the mend.

**Raids and sieges, checked before the merge** ([raids and sieges](../../../reports/audits/2026-12-28-raids-and-sieges.md)): over 282 of them deaths in all changed by -0.01 a raid (-0.03 to -0.00), and in 127 with the squads sent out at the raiders by -0.15 (-0.47 to 0.00). It does no harm there; that it helps there is not shown, for it seldom acts.

**Not checked:** beasts with the rule; a stair's head beyond a unit test; the constants one by one.
