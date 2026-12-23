# T-1467 — In a siege, 10's urgent-job check still walks every open job for every sheltering dwarf

**Source:** T-1434 (t-perf-1222) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1434 cut system 10 on the year-6 siege save from 2.73 to 1.53 ms a tick (GitHub, EPYC 9V45, interleaved A/B, run 51196313269). It is still about three times its 0.50 ms. Of what is left, the largest part is `jobs.hasUrgent(id, PRIORITY_MAX)` itself. Under the `hearth` alert each of the ~53 sheltering dwarves walks all ~263 open jobs every tick: priority, patient care, then `mayBeWorkedInside` (the anchor inside the shelter or beside it). About one job each reaches `eligible`. Locally that loop's own cost was ~2.7 ms of the 4.9 ms `hasUrgent` took.

## What to do

1. Keep, per tick, the open jobs whose anchor lies inside or beside some shelter area (most sheltering dwarves share the hall's area), keyed by the area and a count of the board's job writes (opened, taken, closed, anchor moved). Walk only those, in id order, then `eligible` as now. A count of writes is needed because jobs change between dwarves within a tick (T-1434's Decision: no list kept across workers without one).
2. Hash equality on the siege save every 100 ticks over 600, and on the six fixtures of `t_perf_1222_probe.test.ts` (branch `t-perf-1222-probe`) every 250 over 2,000.

## Evidence

- `PROBE_CASE=profile PROBE_SAVE=siege` on branch `t-perf-1222-probe`. `hasUrgent`'s self time and `mayBeWorkedInside`.

## Spec

- `docs/02-systems/11-jobs-and-labor.md` (`hasUrgent`, § The alert); `docs/01-architecture/performance-budget.md` (10's row).

## Tests

- A unit test that a sheltering dwarf's urgent check reads no job far from every shelter. Hash equality as above.
