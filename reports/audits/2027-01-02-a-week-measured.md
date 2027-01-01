# Is a hall better or worse off than a week ago?

**Branch:** t-week-measured · **Now:** c1d1cde7b (2027-01-01) · **A week ago:** 982ff3f7b (2026-12-27, the last merge before the 28th)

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
