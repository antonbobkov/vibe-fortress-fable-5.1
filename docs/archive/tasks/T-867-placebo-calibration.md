# T-867 — Calibrate the paired sweep against placebos

**Closed:** 2026-12-02, in e8cb1b08.

**Source:** [T-849](T-849-proximity-wake.md) § Measured, and the decision · **Size:** M · **Needs:** — · **Status:** open

## Why

T-849's placebo (one extra draw on 18's stream after generation, no change in behaviour) read **trace** on the paired sweep: peril 4 deaths +24 and living −37.25 (−1.51 noises) against master `37a83c33` (run 46831750832 against 46773045487). A change that does nothing should pass well inside the noise.

Two likely causes, not exclusive:
- **The noise is too narrow.** The paired noise is the spread of seed-shift differences, but at peril 4 a re-rolled raid stream decides whole timelines (a fortress lives or dies), so the differences are heavy-tailed and four shifts of 24 seeds do not show the tail.
- **Master's timelines are selected.** Every adopted change had to pass the paired sweep on these same 80 seed-shifts, so master drifts toward timelines where they turn out well. Any re-roll then regresses toward the mean and reads as a cost, mostly at peril 4.

## What to do

- Run several placebos on master (different no-op draws: 18's stream, 10's, the generation stream), each a paired sweep against the same base. Record the spread of their pooled deaths, living and rise counts by peril.
- From that, either widen the noise (an empirical floor from the placebos, by peril) or change the judging rule (for example, judge a change that re-rolls a stream against the placebos' spread, not the base). Write the rule into `testing-strategy.md` § Judging a change by its paired seed-shifts, and teach `sweep:compare` to print it.
- Check selection: compare master's peril-4 deaths at the current seeds with fresh seeds or larger shifts that no change was judged on.

## Placebos run

Each is master `0cecaa3d` plus no-op draws on one stream, on a helper branch that is never merged:

| Placebo | Branch, commit | What it adds |
|---|---|---|
| a | `t867-placebo-a`, `48bb78a6` | one draw on 18's stream after the embark spawns (T-849's placebo again, on this master) |
| b | `t867-placebo-b`, `3fdc16bf` | two draws on 18's stream at the same place |
| c | `t867-placebo-c`, `1a926e46` | one draw on 10's stream at 10's init |
| d | `t867-placebo-d`, `7a1724d7` | one draw on 16's stream at 16's init (the fight rolls; 16 is the stream a raid's outcome turns on; peril-0 timelines barely move) |

No placebo draws on the generation stream: a draw before generation makes another map, not a re-rolled timeline of the same fortress. 16's stream stands in as a third stream, one that raids turn on without changing when they come.

Sweeps (Measure runs): master `0cecaa3d` 46900756216 (shifts 0 to 150, the orchestrator's base), a 46900886788, b 46900893214, c 46900900094, d 46900908410; at fresh shifts 200 to 350, master (branch `t867-master` at `0cecaa3d`) 46900918962 and placebo a 46900924971. T-849's pair: master `37a83c33` 46773045487, placebo `18237062` 46831750832. Master's p4-2 at shift 100 failed an invariant (a dwarf frozen idle in a fight; [T-871](../../work/T-871-frozen-fighter-p4-2.md)) and placebo a's p2-5 at shift 50 a witness (no hearth hall in that timeline); both wrote their figures and are counted.

## Measured

Each placebo paired with its master, by the seed-shift spread (before the floor). Deaths and living are pooled means over the shifts; the rise count is seed-shifts whose deaths rose / fell.

| Pair | Moved | Peril 0 deaths, living, rise | Peril 2 | Peril 4 | Pooled deaths (noises) | Pooled living (noises) | Rise / fall (noises) |
|---|---|---|---|---|---|---|---|
| a vs master | 77 of 80 | 0, +0.75, 1/1 | −5, −8.5, 10/14 | −15.5, +19.75, 6/16 | −20.5 (−1.37) | +12 (+0.43) | 17/31 (−2.02) |
| b vs master | 80 | 0, −1.5, 0/0 | −8.75, −11.25, 11/15 | −5.5, −4.5, 9/15 | −14.25 (−0.92) | −17.25 (−0.57) | 20/30 (−1.41) |
| c vs master | 80 | +1.25, +2, 2/0 | −11, +22.5, 9/16 | −6.75, +13.5, 10/14 | −16.5 (−1.04) | +38 (+1.32) | 21/30 (−1.26) |
| d vs master | 56 | +0.5, −1, 2/0 | −0.5, −2.25, 11/14 | −2, −23.5, 8/14 | −2 (−0.13) | −26.75 (−1.25) | 21/28 (−1) |
| a vs master, shifts 200 to 350 | 77 | −0.25, −0.75, 0/1 | +10.5, −25.75, 15/8 | −11.25, −10, 10/13 | −1 (−0.06) | −36.5 (−1.39) | 25/22 (+0.44) |
| T-849's placebo vs `37a83c33` | 55 | −0.5, +1.5, 0/2 | −5.75, −7.25, 10/10 | +24, −31.5, 11/7 | +17.75 (+1.18) | −37.25 (−1.51) | 21/19 (+0.32) |

Among the placebos themselves (six pairs of a to d) pooled deaths ran from −2.25 to +18.5 and living from −64.75 to +55.25 (d against c: −64.75, 2.01 noises, a `cost` by the spread alone).

**The spread.** Of each group of sweeps of one code (master and a to d; master and a at shifts 200 to 350; T-849's two), the standard deviation of the pooled figures, pooled over the groups (6 degrees of freedom) and × √2, is the spread of a difference of two of them. Against it, the seed-shift spread (its root mean square over the same pairs):

| | Placebo spread, deaths | Seed-shift spread, deaths | Placebo spread, living | Seed-shift spread, living |
|---|---|---|---|---|
| Peril 0 | 0.67 | 0.65 | 1.75 | 2.29 |
| Peril 2 | 7.46 | 7.31 | 18.87 | 17.98 |
| Peril 4 | 12.84 | 15.9 | 23.7 | 21.98 |
| Pooled | 12.79 | 17.4 | 36.3 | 28.46 |

So the seed-shift spread is about right, a little wide on the deaths and about a quarter narrow on the living (6 degrees of freedom: a standard deviation known to about 30%). A noise clustered by seed (the 20 seeds' sums) fits no better (root mean square z over the twelve pairs: deaths 0.8 either way, living 1.25 by seed-shift, 1.41 by seed). The rise count's z had a root mean square of 1.06: calibrated.

**Judged both ways** (24 directed pairs): by the spread alone 20 pass, 2 trace (T-849's placebo, living 1.51; b against c, 1.58), 2 cost (d against c, living 2.01; master against a, rise count 2.02); with the floor 21 pass, 2 trace (living 1.52 and 1.78), 1 cost (the same rise count). The bars allow about one in fifteen costs and one in five traces with no cost; the placebos sit inside that.

**Selection.** Master's peril-4 deaths at the judged shifts are not lower than at fresh ones: `0cecaa3d` had 140.25 at shifts 0 to 150 and 136 at 200 to 350 (placebo a: 124.75 at both); pooled 203.75 and 191.5 deaths, 1009.25 and 1058.5 living. Its four placebos at the judged shifts had 124.75 to 138.25 peril-4 deaths (mean 132.8), all four fewer deaths pooled than master (−2 to −20.5): this master is unlucky there, where T-849's base was lucky (114.25 against its placebo's 138.25). Master's luck at the judged shifts swings with each merge that re-rolls a stream (`0cecaa3d` is T-849's own, which read +8.75 deaths), so there is no drift toward lucky timelines to correct, and the base side's luck is already in the paired noise.

## Decisions made in the work

- **An empirical floor, not a placebo base.** The paired noise stays the seed-shift spread; when a change re-rolls the timelines (three quarters or more of a group's seed-shifts moved; the pooled figures count perils 2 and 4), its noise is never below the placebo spread × √(the share moved). The bars (1.5 and 2 noises) stay. Judging a change against placebos would need placebo sweeps for every master and correct a selection that is not there.
- **The floor counts perils 2 and 4 for the pooled figures**, since peril 0 adds almost nothing to the spread and a change that moves only peril-0 timelines (T-818: 25 of 26 at peril 0) must keep its small noise. Below three quarters moved no floor applies: a change that nudges a third of the timelines (T-795, 34 of 80, living spread 9.05) would otherwise be judged three times too wide.
- **A traced re-roll** looks for deaths the change itself causes; finding only parted timelines, it is adopted (as T-849 was). Written into testing-strategy.md.
- **The rise count keeps its √(rises + falls) noise**: the placebos say it is calibrated; its one placebo cost (2.02) is the one in 44.
