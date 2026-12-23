# T-1467 — In a siege, 10's urgent-job check still walks every open job for every sheltering dwarf

**Closed:** 2026-12-22, in c472c8d95.

**Source:** T-1434 (t-perf-1222) · **Size:** M · **Needs:** — · **Status:** done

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

## Decision

Done in t-followups-1222 (2026-12-22). World hashes are identical to master's (`f5ecd92b`) on the six saves of `t_perf_1222_probe.test.ts` (played, furniture, scripted, the siege, three-year p4-1 and p2-3 at day 300) every 250 ticks over 2,000 (GitHub run 51245385233), and on the siege save every 100 ticks over 600 and every 250 over 2,000 locally.

- **One list per shared shelter area.** 10's `shelterArea` returns one function for the hearth hall while its tiles are the same (`ShelterArea.shared`), so the civilians sheltering there share a key. For that key (or for "no shelter") the board keeps the ids of the jobs a sheltering civilian might be offered: every job but one whose anchor is fixed by the job's own fields (`data.anchorTile`, a numeric work tile, a target that is no creature or item) and that `mayBeWorkedInside` turns down, and that cannot be patient care (17's jobs on a creature are always kept). The list does not depend on a job's state, priority or patient status; the walk reads those as before.
- **The count of writes** (`anchorWrites`) is what the list is kept by: a job made, a job's anchor moved (`moveAnchor`, now the only writer of `data.anchorTile`: the hunt's step and the quarry's death) and the board loaded. A job's state changing needs no count, as the list keeps jobs in every state. A job removed is skipped in the walk.
- **The order of `eligible` is unchanged.** The walk over every job runs as before until the first job that asks for the shelter (so `shelterInside`, with its no-shelter clock, is asked at the same job), then goes on over the kept list from that job's id, with the same tests. A flood-filled area (no hearth hall) is not shared and is walked as before.
- On the siege save over 600 ticks: 28,399 sheltering checks read the kept lists (3 jobs each on average, of about 211 open), and the list was made again 15 times.

| GitHub, EPYC 7763, run 51245385233 (interleaved A/B, 3 passes, ms a tick) | 10, base → new | whole tick, base → new |
|---|---|---|
| Siege | 2.80 → 1.42 | 6.15 → 4.67 |
| p4-1 | 0.81 → 0.81 | 2.44 → 2.45 |
| p2-3 | 0.69 → 0.68 | 2.18 → 2.17 |
| Furniture | 0.61 → 0.60 | 3.09 → 3.10 |
| Scripted | 0.60 → 0.60 | 3.88 → 3.87 |
| Played | 0.39 → 0.38 | 0.96 → 0.96 |

The siege's 10 is still about 2.8 times its 0.50 ms; what is left is the rest of its siege behaviour (retreat, flight, the per-dwarf facts), not the urgent check. Tests: `test/unit/t1467-urgent-shelter-candidates.test.ts` (fails without the counts of a job made and of an anchor moved).

## Progress

2026-12-22: done in t-followups-1222; ci.yml run 51249025546 green on 7ffa1a6c0 (e2e: 64 passed).
