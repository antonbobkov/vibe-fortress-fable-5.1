# Work that was cut off, and animals with no way out

Two small faults (T-1867, T-1868) and a mend for each. This report says how the mends are measured and what decides whether
they go in. **The plan and the numbers that decide were written and committed before the first run.**

## The mends

- **T-1867.** Work that nobody can come to any more, or that nobody has the labor for, is blocked within the hour and says why. It
  opens again as any blocked work does. The hint about work with no way to it is not shown while the alert is above calm.
- **T-1868.** A frightened animal near the map's edge leaves only by an edge it can come to; any other runs. One whose time is over
  and that has no way out is gone where it is, as before, but not in sight of a dwarf.

## The plan

**Halls.** Twelve saves of play-tests 52 to 63, of Years 2 to 11 with 8 to 106 dwarves, played on for a year (112 days). Not the
script's young halls: they never have work cut off, and few of them have a cavern open for long. Four of the saves have work that was
cut off already, and all have beasts that live near the map's edge.

| Saves | Courses each |
|---|---|
| `52 sday`, `53 W03`, `54 p32`, `55 T44`, `56 s10`, `57 s6-autumn22`, `59 H5`, `60 s32` | 4 |
| `58 d01`, `61 s29`, `63 a00`, `63 s17` (large halls) | 2 |

That makes 40 courses. A course differs from another of the same hall by a few stones laid by at the start.

**Three codes**, each course on all three, on the same machine:

1. `before`: 05117c71e
2. `work`: with the mend of T-1867 (62544e5b5)
3. `both`: with both (79f639f7f)

(A first run was stopped before it had given a number: the tests had shown that goods set by for cut-off work were never given back.
That is mended in these commits.)

T-1867 is judged by `work` against `before`, and T-1868 by `both` against `work`.

**The player** is a plain one: says yes to what he is asked, sounds the Hearth alert while a raid is on the map and for one day
every four weeks (so that doors shut and open again), and marks twelve trees and twelve shrubs a week.
(`test/perf/cut_off_halls.test.ts`.)

**How it is reckoned.** The difference is taken course by course, and the mean of each hall's courses counts once. The interval is that
of a 95% bootstrap over the halls.

### What decides for T-1867

| | Goes in if |
|---|---|
| It tells the player | work cut off for more than a day that still stands open: less than a twentieth of `before` |
| It opens soon | from the way's return to open: 100 ticks (two hours) or less in nine of ten; to when somebody takes it: the median no more than 100 ticks longer than `before` |
| Work done | not less by 3% or more with the interval clear of zero |
| Deaths | not more with the interval clear of zero |
| Spirit | not lower by 2 or more with the interval clear of zero |
| Speed | the mean tick of a year no more than 2% dearer, and the hour's tick no more than 5% (`slow-ticks.ts year`, a hall of Year 5 and one of Year 11) |

### What decides for T-1868

| | Goes in if |
|---|---|
| Nothing vanishes in sight | none within 20 tiles and in sight of a dwarf away from an edge |
| Wild beasts on the map | their mean number no more than a quarter higher |
| Dwarves hurt by wild beasts | blows that hit: not a quarter or more higher with the interval clear of zero |
| Deaths | not more with the interval clear of zero |
| Meat | what the butcher cuts: not a quarter or more less with the interval clear of zero |

What an interval is too wide to show is said so.

## The second plan, for a smaller mend of T-1868

Written at 15:47, when ten of the twelve halls were reckoned and before the first run of what follows.

The first mend of T-1868 stays out by its own rule: with it wild beasts hit dwarves 13.4 times a year and hall, and without it 9.2
(45% more, 9 to 100). Probably a hurt beast that used to be gone when it fled near the map's edge now stays, heals and comes back (read from the code, not watched).

**The smaller mend (f917a2484):** an animal that leaves goes as it did, also when it can come to no edge, but not in sight of a dwarf
within 20 tiles on its level. There it runs from him and is gone once none sees it. It does not turn back into a beast of the map.

**The halls:** the same twelve, twice as many courses: the 40 from before and 40 fresh ones. `work` against `soft`, which is `work` with the smaller mend.
All 80 count together. What decides is the table above, unchanged. Vermin that leaves the larder is not counted as vanishing: that is its rule (08 § Vermin).

## A wider look at the hour's tick

Written at 15:53, before its run. The year on the clock (52631326273, on the first form of the mend, c57a1d14f) gave the hour's tick
as 4.6 ms before and after in the hall of Year 5, but 3.3 ms before and 3.5 after in the one of Year 11: 6% dearer, over the line of 5%.
The two years are not the same year, as the mend changes what is done in them, so one hall cannot tell the mend's cost from another year's.

So the same year is timed again with T-1867 as it is now (62544e5b5), in six old halls: `56 s10`, `58 d01`, `59 H5`, `61 s29`,
`63 a00` and `63 s17`. **It goes in if** the median hour's tick is no more than 5% dearer in the mean of the six, and no more than 10% in any.
This rule is easier than the first on one hall and asks more halls; the first look stays in the report as a miss.

## The fresh courses on the old code too

Written at 16:28, when both halls' runs were reckoned (T-1867 had met its rules on the first 40 courses, save the hour's tick) and before the run
of what follows. One fresh course of `61 s29` lost 29 dwarves with T-1867 in, with and without the smaller mend of T-1868. Nobody had played it
on the old code. So all 40 fresh courses are played on `before`, not only that one, and T-1867 is judged again by the same table on all 80.

The halls' runs cannot say what a tick costs: four games share a machine, and the last ones have it to themselves (7.1 ms against 11.5
for the same hall and code). Speed is judged by the year on the clock alone, one game at a time. The smaller mend of T-1868 is put on it as well, against
T-1867 alone, in `59 H5`, `61 s29` and `63 s17`: it has no rule for speed in the plan, and gets that of T-1867 (mean tick 2%, hour's tick 5%, in the mean of the three).

## What the look itself costs

Written at 17:13, after the wider look at the hour's tick (52643617241) and before the run of what follows. Over the six halls the hour's tick is
0.2% dearer, but in `63 s17` it is 10.3%: over the 10% that the second rule allowed in any one hall. **So the second rule is missed too, in the same hall as the first.**

Whether T-1867 costs that, or that year went another way, is asked directly (`test/perf/cut-off-cost.ts`): the year of `63 s17`, `63 a00` and `61 s29` is saved
at its start and every four weeks, and from each of the five saves the same 4,000 ticks are played with the look and without it, three times each in turns.
**T-1867 goes in if** in each hall the median hour's tick, in the mean of its five moments, is no more than 5% dearer with the look, and the mean of all other ticks no more than 2%.
If it is dearer it stays out. There is no fourth rule. The report says that two rules on the clock were missed, whatever comes of this.
