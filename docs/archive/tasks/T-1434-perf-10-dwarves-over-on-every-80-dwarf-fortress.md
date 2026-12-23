# T-1434 — System 10 is over its 0.50 ms on every 80-dwarf fortress: 1.2–1.4x on the fixtures, up to 3.6x in year 3, 10x in a siege

**Closed:** 2026-12-22, in t-perf-1222.

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1395 brought system 10 (dwarves) under 0.50 ms on the 20-dwarf played fortress: 0.264 ms on a fast runner, and 0.31–0.39 ms on the runners of today's runs. It is over everywhere with 80 dwarves (GitHub, ms a tick):

| Fortress | 10 | x allocation | Run |
|---|---|---|---|
| Furniture fixture (80 dwarves; the fixture the budgets were set on) | 0.62–0.69 | 1.2–1.4 | 51096128346, 51097649227 |
| Reference fortress (80 dwarves, workshops, squads) | 0.61 | 1.2 | 51097649227 |
| Three-year seeds, year 3 (65–80 dwarves): mean of the four-week windows (worst window) | 0.60 (0.69) p0-1, 1.08 (1.25) p2-3, 1.55 (1.80) p4-1 | 1.2–3.6 | 51097649227 |
| Year-6 siege save (78 dwarves, 56 gloam) | 5.29–5.34 | 10.6 | 51097649227 |

The furniture fixture's figure is not new. It read 0.68 ms in the 2026-10-16 reference report. On the timing runs it read 0.43–0.81 ms from 2026-11-05 to 2026-12-12 depending on the runner, 0.86–0.96 ms after T-1357, and 0.50–0.64 ms after T-1395. `per-system.test.ts` holds that fixture at twice the allocation, so nothing failed (see T-NEW `perf-allocations-gated-on-runner-speed`).

## Causes (CPU profiles; local, shared i5-9400F, about 1.3–1.7x a runner's times)

### A. The 80-dwarf fixtures: many small per-dwarf, per-tick costs (furniture fixture, 10 = 1.26 ms locally)

- `findFleeTile` → `fleeTileAvoiding`, 0.09–0.12: the step-count search from a threat, through `pathing.searchEdges` (T-1395).
- `walkTo`/`moveAlongPath` per step, 0.14–0.18. Of this, `armorSpeedModifier`, 0.07–0.10, works out the armour weight from the equipment and two content tables on every step of every dwarf.
- `idleGoal` → 14's `hearthHallTiles`, 0.07–0.09, worked out afresh for each idle dwarf (T-NEW `perf-14-reader-scans-every-building`).
- `fleeFire` → `fireDanger`, 0.03–0.06: each dwarf's tile and its neighbours, every tick, with no fire on the map.
- 10's `moved` handler → `zonesAt`, 0.07–0.09. This is counted as core by the timing suite (T-NEW `perf-core-is-mostly-event-handlers`).

### B. Grown fortresses: the tool search behind `hasWork` (three-year p4-1, day 300, 80 dwarves; 10 = 1.64 ms locally)

- `hasWork` → `toolHeldElsewhere` → `findTool` → 13's `findItem` (`radiusItems`), 0.56. For a job that needs a pick or an axe, each dwarf that asks whether it has work searches the map for a free tool, every tick. Nothing is remembered between dwarves or ticks.
- `stepWorker` 0.26; `armorSpeedModifier` 0.09; `zonesAt` 0.09.

### C. The siege: the urgent-job check under the hearth alert (siege save; 10 = 7.9 ms locally, of which `hasUrgent` 5.8)

- `tickDwarf` calls `jobs.hasUrgent(id, PRIORITY_MAX)` for every dwarf every tick. With `PRIORITY_MAX` no job is skipped by priority, so this means "is any open job eligible". `hasUrgent` walks every job id and calls `eligible` on each until one passes.
- Under the alert, `eligible` → `shelteredFrom` → `isShelterWork` (3.3). For each dwarf it asks `shelterInside`, which calls 19's `retreatTile` (a search from the dwarf, 1.7) and `shelterArea` (0.3). The memo holds for one tick only, so this runs again every tick for every dwarf. Then `workedInside` runs for every open job (0.77).
- T-1348 found the same hot path in this save and kept no change ("reordering the urgent check moved the hash for no gain").

## What to do

1. C first, the biggest. Keep `shelterInside`'s answer (the retreat tile and its area) per dwarf across ticks while the connectivity revision, 14's revision and the alert are unchanged, and the dwarf is still in the area. Answer "is any open job eligible under the alert" from the jobs that lie in some shelter (anchor inside), not by testing every job for every dwarf. The order of the choice must not change. Check the siege save's world hash at every 100 ticks over 600, as T-1348 did.
2. B: remember `findTool`'s answer per (labor, walker label) for the tick, or keep a count of free tools per kind by label in 13, so that `toolHeldElsewhere` asks once per tick, not once per dwarf.
3. A: `armorSpeedModifier` per dwarf, kept until its `Equipment` changes. `fireDanger` skipped when 05 reports no burning tile. 14's reader fixes (separate work file).
4. Measure again on the furniture fixture, the siege save and a year-3 save, on two GitHub runs. The goal is the furniture fixture under 0.50 ms on a typical runner. The siege should come down by the size of C.

## Evidence

- GitHub run 51097649227 (branch `t-perf-alloc-probe`, `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures,years`). It gives the per-system figures per fixture (two passes) and per four-week window of three three-year seeds, and saves `three-years-*-day{224,300,336}.deepholm` (artifact `perf`, kept 14 days).
- Profiles: `PROBE_CASE=profile PROBE_SAVE=furniture|siege|<save path>` on the same branch.

## Spec

- `docs/02-systems/10-dwarves.md` § Behavior selection; `docs/02-systems/11-jobs-and-labor.md` (`hasUrgent`, § The alert); `docs/02-systems/19-defense-and-traps.md` § Hearth alert retreat; `docs/01-architecture/performance-budget.md` (10's row).

## Tests

- Hash equality on the siege save (600 ticks), the furniture fixture and the played fixture (2,000 ticks).
- A unit test that a sheltering dwarf's retreat search runs once while nothing it depends on changes, over several ticks.

## Decision

Done in t-perf-1222 (2026-12-22). World hashes are identical to master's on six saves (played, furniture, scripted, the siege, three-year p4-1 and p2-3 at day 300) every 250 ticks over 2,000, on GitHub and locally.

- **C, the siege.** `hasUrgent` reads the alert, duty and no-shelter facts once per dwarf. For a sheltering dwarf it passes over a job without `eligible` when the job's anchor is neither inside its shelter nor beside it (`mayBeWorkedInside`, a cheaper superset of `isShelterWork`'s test). Every job that may pass still goes through `eligible`, in id order. 19's `retreatTile` sorts the hall tiles by one numeric key and tests the cheapest facts first. It still returns the first passing tile in the same order (edit to t-siege-breach's 19, kept minimal). **Not done:** keeping `shelterInside` across ticks, and a list of shelter jobs kept across dwarves. Anchors, patient status and the anchor tile change between dwarves within a tick, and no count of board writes exists to key such a list. What is left is in T-NEW `perf-10-siege-urgent-check-walks-every-job`.
- **B, grown fortresses.** T-1433 had already made the tool search one per region per tick. Its key held `Position`'s revision, which every creature's step bumps, so in practice it searched again for nearly every dwarf. It now uses 13's `placeNotices` (an item placed, lifted, contained, made or gone) and 14's revision. That cut p4-1 by 12%.
- **A.** `armorSpeedModifier` keeps each piece's weight on its armour row and material, checked against the row's weight. A first version keyed by (type, material) per registry failed squads.test.ts, which swaps a content row mid-test. 14's `freeBeds` reads the beds through `byTag('sleep')`. `hearthHallTiles` and `zonesAt` were done by T-1435. Not done: `fireDanger` skipped when nothing burns. `Burning` flags are written directly in many places, so no count says that nothing burns.

| GitHub, ms a tick (base → new) | EPYC 7763, run 51200907033 | EPYC 9V45, run 51196313269 (before B's key) |
|---|---|---|
| Siege | 5.24 → 2.80 | 2.73 → 1.53 |
| p4-1 | 0.94 → 0.83 | 0.55 → 0.55 |
| Furniture | 0.59 → 0.61 | 0.37 → 0.37 |
| Played | 0.39 → 0.39 | 0.24 → 0.23 |

On the normalised figure (T-1440) the furniture fixture's 10 reads 0.36–0.39 ms, 78% of its allocation (timing run 51200935646). Raw on a 7763 it is still about 0.6 ms. The per-dwarf costs of A that are left are small and many.
