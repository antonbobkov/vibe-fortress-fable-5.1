# Work that was cut off, and animals with no way out

Two small faults (T-1867, T-1868) and a mend for each. This report says how the mends are measured and what decides whether
they go in. **The plan and the numbers that decide were written and committed before the first run;** three more plans followed it, each before its own run.

## The mends

- **T-1867.** Work that nobody can come to any more, or that nobody has the labor for, is blocked within the hour and says why. It
  opens again as any blocked work does. The hint about work with no way to it is not shown while the alert is above calm.
- **T-1868.** An animal that leaves the map and can come to no edge is gone where it is, as before, but not in sight of a dwarf within
  20 tiles on its level: there it runs, and is gone once none sees it. (This is the second, smaller mend. The first one stayed out.)

## What came of it

240 games of a year in twelve old halls; differences are means over the halls, with 95% intervals. The plans below were each committed before their runs.

### T-1867 goes in, with two rules on the clock missed on the way

`work` against `before`, 80 courses each (52633296502, 52639762121, 52645872048):

| | Before | With the mend | Difference | Rule |
|---|---|---|---|---|
| Cut off for more than a day and still "open", jobs a year | 20.6 | 0 | | met |
| From the way's return to open | 0 ticks in the middle, 50 in nine of ten | the same | | met |
| From the way's return to somebody taking it, median | 865 ticks | 882 | +17 | met |
| Jobs done in a year | 2,232 | 2,268 | +36 [-26, 102] | met |
| Deaths | 11.96 | 12.10 | +0.15 [-0.23, 0.77] | met |
| Spirit | 59.3 | 59.3 | -0.1 [-0.4, 0.2] | met |

About 3% of the work whose way came back did not open again before the year ended, with the mend and without it alike (324 of 11,771; 332 of 12,039).

**The clock.** The first rule (hour's tick at most 5% dearer in a hall of Year 5 and one of Year 11) was missed: 0% and 6%. The second (six halls, 5% in the mean,
10% in any) was missed too: 0.2% in the mean, but 10.3% in `63 s17`. In those runs the two codes play different years. So the same moments were played with the look and without it (52652655165):

| Hall | Hour's tick, median | All other ticks, mean |
|---|---|---|
| `63 s17` | -0.0% | -0.8% |
| `63 a00` | -0.6% | -0.5% |
| `61 s29` | -0.6% | -0.6% |

The look costs nothing that can be measured, and this last rule is met. What was dearer in `63 s17` was its year: after twelve weeks it had 273 jobs on the board with the mend and 157 without.
That is not what the mend does as a rule: over the 80 courses the blocked jobs are as many as before (+0.1% [-0.2, 0.6]). **The decision to take it in rests on the third rule, made after two misses.**

**Found on the way:** goods set by for a job stayed set by for ever once the job was blocked. They now lapse as those of an open job do.

### T-1868: the first mend stays out, the smaller goes in

The first mend (only an animal with an edge it can come to leaves; any other runs) against `work`, 40 courses: blows of wild beasts that hit 8.5 -> 12.2 a year,
+42% [8, 89]. Its own rule keeps it out. (The second plan below gives 9.2 and 13.4: ten halls of the twelve.)

The smaller mend against `work`, 80 courses:

| | Without | With the mend | Difference | Rule |
|---|---|---|---|---|
| Vanished in sight of a dwarf, vermin aside | 38 in 40 courses | 0 in 80 | | met |
| Wild beasts on the map | 29.9 | 29.7 | -0.2 [-0.6, 0.0] | met |
| Blows that hit | 11.3 | 11.8 | +0.6 [-0.5, 1.6]; +5% [-6, 21] | met |
| Deaths | 12.1 | 12.3 | +0.15 [-0.29, 0.62] | met |
| Meat | 12.3 | 8.8 | -3.6 [-11.1, 0.6]; -29% | met, see below |

- **Meat is not settled.** The rule asks for an interval clear of zero, and it is not. But the middle is 29% less. Most of it is one course of `63 s17`, with 202 cuts of
  meat without the mend and 27 with it; the hall's other three are alike. A loss of a quarter can be neither shown nor ruled out here.
- **Vermin aside** was added in the second plan, after the first run had shown rats going from the larder. With the mend 41 vanished in sight, all of them rats.

- **The clock** (52651711623, a year in three halls) met its rule by the letter and settles little. The median hour's tick was 4% cheaper in `63 s17`, the same in `61 s29`, and half in `59 H5`,
  whose two years went quite different ways, so the mean of the three means nothing. In `61 s29` the dearest tenth and hundredth of the ordinary ticks rose (1.5 to 1.6 ms; 2.3 to 3.3 ms).
  The mean tick, which the rule names too, is not among what the script prints. The same moments were not timed with and without this mend. By the code it adds one look for a dwarf, and one step of flight, to an
  animal that wants to leave and has no edge.

### What this does not say

- **The hint about work with no way to it** never came in these games: every one of these halls had shown it already, and it is shown once in a hall's life. That it does not come under an alert is shown by a unit test only.
- The halls' runs cannot say what a tick costs (see below), so their times are not given.
- The commit 62544e5b5 (T-1867 alone) was on a branch for measuring that is gone: its game code is this branch's with the two commits of T-1868 (1cd7e46f1, f917a2484) taken back.
- The player here is a script. No game was played by hand in a browser with these mends.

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
