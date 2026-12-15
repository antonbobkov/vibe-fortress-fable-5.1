# T-1213 — On the three-year fixture an hour saved from the walks goes to idling, not to work

**Closed:** 2026-12-14, in 2f158d4c.

**Source:** [T-1168](T-1168-walks-to-needs-pacing.md) (its measurements, Progress) · **Size:** S (a measurement first) · **Status:** open

## Why

T-1168 made a want-level hunger or thirst take the food and drink nearest by the walk. On the pacing probe (days 8–224) that cut the hours a dwarf-day on the way to needs from 5.98 to 5.18 on `pt9-a` and from 5.46 to 4.81 on `three-years-p0-3`, but the work share did not rise: it went from 35.2% to 33.3% and from 32.8% to 29.2%, while `other` (idle, duty, flight) rose from 21.3% to 25.3% and from 23.4% to 29.2%. So on the fixture work is short of jobs, not of hours: a dwarf back from a meal sooner finds nothing to do. The owner's play-test note was that dwarves are seen walking and resting more than working.

## What to do

Split the probe's `other` bucket into idle, duty and flight, and for idle record what the jobs board offered (no open job the dwarf may take, or all claimed). Then decide whether the three-year script under-orders work for its population (a script change, batched), or whether a rule keeps jobs from idle dwarves.

## Tests

The probe's split figures on `pt9-a` and `three-years-p0-3`.

## Decision (agent, 2026-12-14)

The three-year script under-orders work for its population; no game rule keeps jobs from the idle. The rules that do (a workshop's job held for its assigned worker, 12 § Operation; a dig or a felling left to the dwarves who hold the picks and axes, 11 § Assignment) work as specified, and both follow from the script's own choices: workshops with dedicated workers, and one pick for six miners (`MINERS_PER_PICK`). A script change, batched: `keepIdleHandsBusy` (`test/scenarios/three_years_economy.ts`) gives idle masons the fortress's rough stone to smooth and then engrave, nearest the hearth first, at priority 7 (below routine work): at a look with 2 or more idle, 6 tiles waiting for each, within 32 tiles and 6 levels of the hall. It lifts work by 6–7 points but the fortress's rough stone runs out from about day 140 on `three-years-p0-3`; the rest needs the script to grow the fortress for its population, filed as a follow-up ([T-NEW](../../work/T-1215-fixture-grows-for-its-population.md)).

## Progress

- The pacing probe (`test/perf/pacing_probe.test.ts`) splits `other` into idle, fight, flee, retreat, duty, patient, and every 10 ticks asks each idle dwarf why (`idleWhy`): a day off, a child, unable to work, queued, a job it may take open now, open jobs none of its labors (`labor`), none it reaches, open jobs it is barred from (`barred`, with the eligibility check failed in `barredWhy`), or none open (`allClaimed`, `blockedOnly`, `empty`). It also counts the board's jobs by state, the blocked jobs' reasons, the work by job type, the script's tiles waiting for idle hands (`idleHands`), and work / idle / duty by 28 days.
- Days 8–224, before (master 6fad59c7, runs 49456910434 / 49456917284) and after (runs 49460343238 / 49460346580):

  | | `pt9-a` before | after | `three-years-p0-3` before | after |
  |---|---|---|---|---|
  | Work | 40.8% | 48.2% | 28.5% | 34.8% |
  | Other | 17.3% | 10.7% | 30.1% | 24.1% |
  | … idle / duty / flight, fight, retreat, patient | 17.3 / 0 / 0 | 10.7 / 0 / 0 | 30.1 / 0 / 0 | 24.1 / 0 / 0 |
  | Idle: barred / labor / all claimed / child / job open | 60.3 / 19.1 / 10.3 / 10.0 / 0.3 | 49.2 / 26.8 / 10.5 / 13.5 / 0.1 | 77.6 / 10.8 / 6.5 / 4.5 / 0.1 | 78.4 / 13.9 / 1.4 / 6.1 / 0.2 |
  | Smooth + engrave, % of work | 2.4 + 0.9 | 6.1 + 8.1 | 2.8 + 0.6 | 9.6 + 13.0 |
  | Idle samples with no idle-hands tile waiting | | 70.6% | | 71.3% |

  "Barred" is an open job of the dwarf's labors that it reaches and may not take: on both seeds after the change nearly every barred sample has the craftsdwarf's job held for its assigned worker (`craft:heldForAnother`), and a few a dig or felling left to the pick or axe holders (1–10% of the barred samples). A diagnostic run on `three-years-p0-3` days 84–140 before the change (run 49458405841): barred 46.8%, all claimed 35.4%, labor 15.4%; digs left to the pick holders 2.4 a barred sample.
- By 28 days on `three-years-p0-3` (after): idle 2–10% to day 140 (7–32 dwarves), then 24–38% (44–56 dwarves) while the idle hands' tiles run out: the fortress within reach of the hearth is smoothed and engraved. Before: idle 23–41% from day 84. `pt9-a` (42 dwarves at most): idle 24% only in days 196–224 (27% before).
- A first try at 4 tiles each within 24 tiles (runs 49459446101 / 49459449440) measured the same (48.3 / 34.8% work): the stone runs out, not the tiles waiting.
- Tests: `test/unit/t1213-idle-hands.test.ts` (idle masons are given the rough stone nearest the hearth at priority 7, smooth it and then engrave it; nothing with fewer than two idle).
