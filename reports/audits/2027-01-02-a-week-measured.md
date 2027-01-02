# Is a hall better or worse off than a week ago?

**Branch:** t-week-measured · **Now:** c1d1cde7b (2027-01-01) · **A week ago:** 982ff3f7b (2026-12-27, the last merge before the 28th)

## First reading (2027-01-01, 18:30): not the result

The first twelve jobs of run 53176581270 as they were sent off, not the first to finish: seeds 1 to 12 at perils 1 to 4, nine years, *old* against *now*. 48 pairs were sent, **46 are counted and 2 were cut**, p1-4 and p1-11, both on *now*. Each was the last hall in its job's queue and ran out of the job's five hours behind a very slow hall (p3-4 on *old*, p4-11 on *now*); all others of those jobs are whole and counted. Both pairs are played again.

**By the rules below: nothing is shown worse but the tick in small halls, and nothing is settled, as it has to show in the second half too.** Deaths as a whole: the same, but the interval still holds a quarter fewer and a third more.

| Halls of perils 1 to 4, nine years | A week ago | Today | Change (95 in 100) |
|---|---|---|---|
| Dead a hall a year | 3.25 | 3.26 | 0.01 (−0.78 to 0.99) |
| in ambushes | 1.94 | 1.57 | −0.37 (−0.71 to −0.08) |
| in raids and sieges | 1.03 | 1.19 | +0.17 (−0.29 to 0.79) |
| of hunger or thirst | 0.03 | 0.23 | +0.20 (−0.02 to 0.61): 77 of the 94 in one hall |
| Halls that fell | 1 of 46 | 3 of 46 | |
| Things made a dwarf a year | 16.9 | 17.2 | +2% (−1 to 5) |
| Mood | 63.4 | 63.9 | +0.5 (0.0 to 1.0) |
| Critically hungry or thirsty | 0.03% | 0.09% | not shown |
| Wealth, thousands, Year 3 | 73 | 82 | +11% (4 to 20) |
| Year 6 | 136 | 139 | +2% (−9 to 16) |
| Year 9 | 191 | 216 | +13% (−7 to 37) |
| Idle | 4% | 22% | the endless hauling of a week ago is gone: 281 hauls a dwarf a year, now 38 |
| Time a tick, 10 to 29 dwarves | | | +11 to 12% (5 to 21): past the mark of a tenth |
| 70 dwarves and more | | | −12% (−17 to −5) |

Two single halls of *now* are to be looked into, whatever the averages say. Each is one in 46, so nothing says yet that it is new this week:

- **A siege that never ended** (p3-3). Forty came on day 764 and were never told of as gone: the siege was still in its approach after ten days, which the checker calls a broken rule. The hall stood behind the Hearth alert until all 77 had starved by day 843, with the last food gone and 600 drink left. None of the 46 on *old* has a raid without an end.
- **A hall that grinds** (p4-11): 20 ms a tick in Year 8 and 65 in Year 9, one tick in a hundred over 850 ms. The slowest of *old* is at 20 ms.

**The plan's halls are too few.** The deaths of a pair differ by 26, not by 12 as in the base's twelve seeds: seeds 5 to 12 have hard years that those do not. 192 pairs tell a change of about an eighth; a tenth would take some 310.

Not read yet: what the guests did, the order of the workshops, the fights fought again, the second half.

## The plan, written before any result was read (2027-01-01)

**What is compared**

| Name | Commit | What it is |
|---|---|---|
| old | 982ff3f7b | the last first-parent commit before 2026-12-28 00:00, with guests and the traveller |
| before | 5cb5f1eba | the last commit with guests, 2026-12-28 22:32 |
| after | 65624d7c1 | the next one: guests and the traveller gone, nothing else |
| parent | 5d2ea9140 | the first parent of now: without "the order with the soonest priority goes first" |
| now | c1d1cde7b | today |

**The base is the older commit, guests and all.** The commit after the guests went would hide the 20 commits of the 28th before it, among them that a raid leaves, that a squad gathers, and that a healed wound stops hurting. These are what the question is about. What the guests did is measured apart, *before* against *after*, and can be taken off.

**One script.** Every tree plays today's `test/scenarios`, laid over its own (`W_SCRIPT=1`). The old code runs it as it is.

**What would be a worry,** at perils 1 to 4. A figure is all halls' together: all the dead over all the years the halls stood. The interval is the middle 95 of 100 draws of whole pairs of halls.

| Measure | Worse, if the interval lies wholly past zero and the change is at least |
|---|---|
| Dead a hall a year, and by cause | a tenth |
| Halls that fell | 3 in 100 more |
| Things made a dwarf a year | a tenth fewer |
| Critically hungry or thirsty, share of the time (85 or more) | a tenth more; any more dead of hunger or thirst |
| Mood | 2 points lower |
| Wealth in Years 3, 6 and 9 | a tenth less |
| Time a tick at the same number of dwarves, by tens | a tenth more |

Of some thirty rows, one or two will lie past zero by chance. So the halls are played in two halves of 96 pairs that share no seed: what shows in the first has to show in the second, or it is not believed. "No worse" is said only where the interval leaves out a change of a tenth.

**How many halls.** In the two bases of 12-29 and 12-30 the deaths of one seed in nine years differ by about 12 from sweep to sweep (one hall: 8.5), of some 17. To tell a tenth, 1.7, takes (1.96 × 12 / 1.7)², about 190 pairs.

| What | Halls | Runner hours |
|---|---|---|
| old and now, perils 1 to 4, seeds 1 to 24, nine years | 192 | 71 |
| old and now, seeds 25 to 48, nine years | 192 | 71 |
| before, after, parent: seeds 1 to 12, six years (parent is paired with the first six years of now) | 144 | 32 |
| sieges, raids and ambushes fought again | about 340 fights, 3 ways, 4 times, both trees | 15 |
| kept for the search for a cause | | 40 |
| together | | about 230, 29 hours at eight jobs |

**The fights.** Every raid, siege and ambush of 24 of the old halls is saved as it arrives. At most 340 are drawn, by lot, before any is fought. Each is fought on *old* and *now* from the same save, with the same moves of combat's chance, four times in each of three ways: as the script did; under Hearth with every squad active and without orders; the same under Watch. Worse is: dead a fight up, its interval by whole halls above zero; or fights with ten dead or more up by 1 in 100.

**If something is worse,** the merges between are halved on the measure that moved, on the fights where it is a fight's measure, else on halls.

## Progress

- 2027-01-01 09:42: a trial, two halls of two years on *old*, *before* and today's tree: all play, saves of the fights are kept and can be fought (run 53175042092).
- 09:55: the first half, and *before*, *after* and *parent*: run 53176581270, 36 jobs, eight at once. Next: the fights from the states of its first six jobs, then seeds 25 to 48.
- 15:10: 340 states drawn by lot, before any fight, from the 849 raids, sieges and ambushes of the 24 halls (branch t-week-measured-states, 367cfe611): 189 ambushes, 110 raids, 41 sieges.
- 14:55: **one hall was cut by the job's five hours:** p1-4 on *now*, the last in the queue of job 164670486273, after p3-4 on *old* had taken four hours and eight minutes. A pair is not left out for that, as the slow halls are the large ones that live. p1-4 is played again, both sides in one job, when the first run is done. From now on a hall writes its years as it goes, and the second half has six halls to a job, not eight.
- 18:21: jobs 0 to 11 are in; the first reading is above. Job 164670486770 was cut as well, by p1-11 on *now* behind p4-11.
- To do, in this order, when run 53176581270 has ended and the eight jobs are free: (1) p1-4 and p1-11 again, both sides, and any pair cut later; (2) p3-3 on *now* with `W_NEEDS=1 W_NEEDS_SAVES=762-776`, for the saves of the siege that stays, and p4-11 on *now* with saves of Year 8, for a profile; (3) the fights: `R_BRANCH=t-week-measured-states`, `R_TREES` *old* and *now*; (4) seeds 25 to 48; (5) the cause of the slower small halls, by halves; (6) CI on the finished branch.
- 2027-01-02 02:36: run 53176581270 is over; guests and workshop order are in (48 pairs each, six years).
- 03:16: the 340 fights are in, 8,160 with none failed. By the plan's rule nothing is worse: dead a fight 2.22 to 2.35 (+0.13, −0.07 to 0.36), fights with ten dead or more +0.4 in 100. **One group stands out: sieges under the Watch alert with every squad active and no orders, 8.7 to 12.2 dead (+3.5, 0.4 to 6.9).** It is one row of two dozen, so it is put to a test that it had no part in: the 54 sieges of the same halls that the lot left out (branch t-week-measured-sieges, 853f31f34), fought the same way. Written before any of them is fought: it is believed if the dead under Watch are up there too with the interval above zero.
