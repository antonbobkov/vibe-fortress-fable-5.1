# Audit: every system's tick against its allocation

**Branch:** t-perf-alloc · **Date:** 2026-12-22 · **Commit measured:** `0857754a` (master, after T-1395) · **Kind:** a timing of each system's tick against [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Per-system tick budget, on the timing suite's fixtures, the reference fortress, a Year-6 siege and the late years of three three-year seeds · **Source:** T-1395 ([its work file](../../docs/archive/tasks/T-1395-perf-reference-system-10-over-allocation.md)), whose system 10 stayed over its allocation for four days without any gate seeing it

## The answer

- **Over on a gated fixture, today:** on the 80-dwarf furniture fixture, which every budget was set on, **10 dwarves** measures 0.62–0.69 ms (0.50), **18 threats** 0.20–0.23 ms (0.20) and **core** 0.28–0.34 ms (0.30). None of them fails a check: `perf_reference.test.ts` holds the allocations on the 20-dwarf played fortress only, and `per-system.test.ts` holds the furniture fixture at twice each budget. 10 has read over 0.50 there on most runs since the first timing run (2026-11-05), and was 0.68 in the 2026-10-16 report.
- **Near (within 20 %) on a gated fixture:** only **06 weather** on the played fortress (0.010–0.017 of 0.02; a few hundredths of a millisecond, not worth a task). Next closest: **10** on the played fortress at 62–78 % (0.31–0.39 ms; T-1395's 0.264 came on a fast runner) and **11 jobs** on the furniture fixture at 62–78 %. A slow runner would put either within 20 %.
- **Over on the live fortresses** (with 65–80 dwarves): **11 jobs** at 2.3–3.6x (reference fortress 1.96 ms, year 3 1.4–2.1 ms, siege 1.7 ms), **10** at 1.2–3.6x in year 3 and 10.6x in the siege, **16 combat** at 1.5x on the reference fortress, 2–3x in year 3's fights and 10x in the siege, **18** at 12.7x in the siege, **08 animals** at 1.6x in the siege and up to 1.2x in year 3, **19 defense** at 4.3x in the siege, **13 items** at 1.03–1.13x on the reference fortress and the siege, and **core** at 1.4x on the reference fortress.
- **Grew most since the allocations were set** (same machine, interleaved, master of 2026-10-22 against today): **11 on the reference fortress, 2.0x** (1.48 → 3.02 ms locally). This is a step on 2026-12-17: T-1323's empty-barrel count walks 3,168 barrels every tick. Then 13 on the played fortress 1.9x (0.03 → 0.05 ms), 10 on the played fortress 1.5x, 18 on the furniture fixture and the reference fortress 1.4–1.5x. 04 fluids (0.77x), 08 (0.68x) and 15's tick (0.34x) shrank, so the furniture fixture's whole tick went from 5.37 to 4.66 ms.
- **The runner moves every figure by 1.4–1.9x.** The same code read 0.497 and 0.632 ms for 10 on the furniture fixture on two of today's runs. Any single-run figure within about 40 % of its allocation can pass or fail by the runner it gets.

Eight work files, one per system worth fixing plus the gate: `docs/work/T-NEW-perf-*.md` (§ Work files).

## How it was measured

- **The timing suite** on this branch (same code as master 0857754a4): `gh workflow run measure.yml --ref t-perf-alloc -f suite=timing`, run **51096128346**. Its `perf_reference` lines give each system's `tick` per tick over 2,000 ticks after 200: the played fortress once, the furniture fixture twice.
- **A probe** on branch `t-perf-alloc-probe` (not for master): `test/perf/t_perf_alloc_probe.test.ts`, run with `suite=perf -f perf_env="PROBE_CASE=fixtures,years"`, run **51097649227** (runner: AMD EPYC 7763, 4 cores). It wraps every system's `tick` and `handle` and the connectivity pass, so it splits the suite's "core" into event handlers (`on`) and the rest.
  - *fixtures*: played, furniture, the reference fortress (`reference-fortress.deepholm`, the reference scenario with a settlement: standard 96 × 96 map, a river, a waterfall channel and one breached cavern) and the Year-6 siege save (`siege-late-p4.deepholm`, play-test 25's, 78 dwarves and 56 gloam). Each was loaded, run 200 ticks, then timed for 2,000 ticks, and the whole round was made twice. The first pass of the played fortress ran cold (0.99 against 0.71 ms a tick).
  - *years*: three-year seeds p0-1, p2-3 and p4-1 played as the sweep plays them (`playThreeYears` with the script's checks) to day 336. The systems were timed in four-week windows. Saves were written at days 224, 300 and 336 and 300 ticks after each party's arrival in year 3 (artifact `perf`, kept 14 days). These maps are 48 × 48, a quarter of the standard map. Each window's "avg" includes the script's own commands, so core is not read from them.
- **History:** every `measure.yml` run whose timing step ran, found through the jobs API (18 runs since 2026-11-05; § History), and `git log` of `performance-budget.md`: set 2026-09-17 (W2), 21 at 0.01 (C-009, 2026-10-07), 08 and 18 raised and 04 and 22 lowered (T-417, 2026-10-22). Since then only the rows' mitigation text has changed (T-1153, T-1154, T-1161, T-1395), no number.
- **Same-machine growth:** the probe's *fixtures* case run locally at master of 2026-10-22 (`6f5051fbf`, the allocations' last change), 2026-11-15 (`df68548f5`), 2026-12-08 (`7a1cd7a88`) and today, interleaved, twice each (i5-9400F, a machine shared with seven other agents, so absolute figures are 1.3–1.7x a runner's; the ratios are what count). A bisect of master's first-parent commits for 11's step on the reference fortress.
- **Profiles:** the probe's *profile* case (the same ticks as the timed pass, on a fresh load, V8's sampling profiler, each sample charged to the outermost `src/systems/<folder>` frame on its stack), locally, on played, furniture, the reference fortress, the siege, and the p4-1 and p2-3 day-300 saves.
- Not done: a map with all cavern monsters awake (`wakeCavernMonsters`) was not timed. The reference fortress is the big map with a breached cavern, and every three-year map has 13–18 cavern monsters about. Two GitHub runs of four were used. A third dispatch, 51097513287, was cancelled while queued and replaced by 51097649227, which also logs the runner's CPU.

## The table

ms a tick (each system's `tick`, amortised over its cadence), GitHub. Ranges cover the timing run and the probe's two passes. Year 3 is the mean of the four four-week windows from day 225 to 336, with the worst window in brackets. Headroom is that of the gated fixtures (the worst of played and furniture), against the allocation. **Bold** is over the allocation, *italic* is within 20 % of it.

| System | Alloc. | Played (20 dw.) | Furniture (80 dw.) | Reference fortress | Siege (Y6) | Year 3 p0-1 | Year 3 p2-3 | Year 3 p4-1 | Headroom (gated) | Cause if near or over |
|---|---|---|---|---|---|---|---|---|---|---|
| 03 terrain | 0.10 | 0.003–0.004 | 0.006–0.008 | 0.009–0.010 | 0.005 | 0.006 (0.007) | 0.007 (0.008) | 0.007 (0.008) | 92 % | — |
| 04 fluids | 1.25 | 0.004–0.005 | 0.79–0.86 | 0.80–0.81 | 0.004–0.005 | 0.005 (0.010) | 0.006 (0.011) | 0.006 (0.011) | 31 % | — |
| 05 materials | 0.15 | 0.001 | 0.001–0.002 | 0.001 | 0.001 | 0.002 (0.004) | 0.004 (0.008) | 0.002 (0.006) | 99 % | — |
| 06 weather | 0.02 | *0.010–0.017* | 0–0.001 | 0–0.001 | 0.002–0.005 | 0.002 (0.003) | 0.002 (0.002) | 0.003 (0.005) | 15 % | `rain` and `exposedColumns` over the surface columns, about 0.015 ms; too small to file |
| 07 plants | 0.15 | 0.001–0.004 | 0–0.002 | 0.001–0.002 | 0.009–0.013 | 0.008 (0.010) | 0.009 (0.012) | 0.008 (0.011) | 97 % | — |
| 08 animals | 0.80 | 0.003–0.007 | 0.50–0.55 | 0.47–0.48 | **1.27–1.32** | 0.52 (**0.86**) | 0.64 (**0.85**) | **0.84 (0.95)** | 31 % | 14's `byType`/`hearthHallTiles` per tame animal (`hearthSpot`), `nearestDwarf`'s radius query: [14 reader](../../docs/archive/tasks/T-1435-perf-14-reader-scans-every-building.md) |
| 09 foraging | 0.05 | 0–0.001 | 0.001 | 0.001 | 0.001 | 0 | 0 | 0 | 98 % | — |
| 10 dwarves | 0.50 | 0.31–0.39 | **0.62–0.69** | **0.61–0.62** | **5.29–5.34** | **0.60 (0.69)** | **1.08 (1.25)** | **1.55 (1.80)** | **−39 %** | Fixtures: many small per-dwarf costs (flight search, armour per step, hall tiles, fire check). Year 3: `hasWork`'s tool search. Siege: `hasUrgent` × `shelterInside` per dwarf per tick: [10](../../docs/archive/tasks/T-1434-perf-10-dwarves-over-on-every-80-dwarf-fortress.md) |
| 11 jobs | 0.60 | 0.10–0.17 | 0.37–0.47 | **1.95–1.97** | **1.68–1.74** | **1.38 (1.57)** | **1.70 (1.84)** | **2.01 (2.14)** | 22 % | `problem()` re-counts every order by walking items (T-1323's barrel count 1.17 ms), blocked jobs' input searches, `openProblem`: [11](../../docs/archive/tasks/T-1433-perf-11-jobs-counts-every-tick.md) |
| 12 workshops | 0.10 | 0–0.001 | 0–0.001 | 0 | 0 | 0 | 0 | 0 | 99 % | — |
| 13 items | 0.30 | 0.03–0.05 | 0.04–0.05 | **0.32–0.34** | *0.27*–**0.31** | 0.13 (0.18) | 0.12 (0.15) | 0.15 (0.18) | 83 % | Hauling's tick, spread thin (`takeTurns` → `findSlot`, `bestFor`, `scanContainers`, `settle`); not filed, see § Not filed |
| 14 buildings | 0.10 | 0.001 | 0.004–0.005 | 0.004–0.006 | 0.011–0.013 | 0.002 | 0.004 (0.006) | 0.006 (0.007) | 95 % | Its reader's costs are charged to 08, 10, 11 and 15 |
| 15 morale | 0.20 | 0.007–0.014 | 0.02–0.03 | 0.02 | 0.025–0.029 | 0.015 (0.017) | 0.020 (0.022) | 0.020 (0.021) | 84 % | Its movement handler (0.12–0.14 on the furniture fixture) is counted as core: [core](../../docs/archive/tasks/T-1439-perf-core-is-mostly-event-handlers.md) |
| 16 combat | 0.20 | 0.06–0.09 | 0.10–0.13 | **0.29–0.30** | **1.93–1.99** | 0.08 (0.09) | **0.43 (0.58)** | *0.19* (**0.23**) | 34 % | `threatScan`'s radius query per hostile per tick, `stepSquads`: [16](../../docs/archive/tasks/T-1436-perf-16-combat-threat-scan-and-squads.md) |
| 17 health | 0.10 | 0.007–0.009 | 0.007–0.011 | 0.007–0.008 | 0.010–0.011 | 0.003 | 0.005 (0.007) | 0.004 (0.005) | 89 % | — |
| 18 threats | 0.20 | 0.05–0.07 | **0.20–0.23** | *0.20*–**0.21** | **2.53–2.56** | 0.13 (0.15) | *0.18* (**0.22**) | *0.17* (*0.20*) | **−13 %** | The fortress snapshot per step, cavern monsters' pocket pick (T-1259 +15 %), siege: the loot search per member: [18](../../docs/archive/tasks/T-1437-perf-18-threats-loot-search-and-snapshot.md) |
| 19 defense | 0.05 | 0.003–0.006 | 0.009–0.010 | 0.009 | **0.21–0.22** | 0.004 | 0.04 (**0.10**) | 0.03 (*0.04*) | 80 % | The line of fire traced per shooter every 10 ticks (T-1294): [19](../../docs/archive/tasks/T-1438-perf-19-fire-line-per-shooter.md) |
| 20 trade | 0.02 | 0.001 | 0.001 | 0.011–0.013 | 0.003–0.005 | 0.001 (0.002) | 0.002 (0.003) | 0.001 (0.002) | 95 % | — |
| 21 immigration | 0.01 | 0 | 0–0.001 | 0 | 0 | 0 | 0 | 0 | 90 % | — |
| 22 pathing | 0.75 | 0.03–0.04 | 0.45–0.47 | 0.48–0.49 | 0.07 | 0.11 (0.14) | 0.14 (0.19) | 0.12 (0.17) | 37 % | — |
| core | 0.30 | 0.09–0.15 | **0.28–0.34** | **0.41–0.42** | 0.17–0.19 | — | — | — | **−12 %** | Of the furniture fixture's 0.28–0.31 (probe), 0.25–0.27 is systems' event handlers (15's `movementThoughts`, 10's `moved`): [core](../../docs/archive/tasks/T-1439-perf-core-is-mostly-event-handlers.md) |
| *handlers (in core)* | — | 0.07–0.11 | 0.25–0.27 | 0.37–0.38 | 0.13–0.16 | 0.14 (0.16) | 0.29 (0.33) | 0.20 (0.22) | | |
| **Average tick** | 5.95 | 0.71–1.01 | 3.42–3.75 | 5.59–5.69 | 13.57–13.74 | | | | | |

Year 3's fortresses come to 65–80 dwarves and 1,300–3,500 items. Their average tick, with the script's commands, was 2.9–5.6 ms over a window, within the 6 ms target only because 04 and 22 cost little on a 48 × 48 map.

## Since the allocations were set

Local, the same machine, each master run twice in turn (ms a tick, mean of the two). 2026-10-22 is `6f5051fbf`, T-417, the last change to an allocation.

| Fixture | System | 2026-10-22 | 2026-11-15 | 2026-12-08 | Today | Today / 10-22 |
|---|---|---|---|---|---|---|
| Reference fortress | 11 | 1.48 | 1.92 | 1.78 | 3.02 | **2.04** |
| Reference fortress | 18 | 0.19 | 0.28 | 0.22 | 0.28 | 1.46 |
| Reference fortress | 16 | 0.37 | 0.43 | 0.42 | 0.42 | 1.15 |
| Reference fortress | 10 | 0.83 | 1.21 | 0.99 | 0.94 | 1.13 |
| Reference fortress | 13 | 0.62 | 0.78 | 5.67 | 0.41 | 0.66 |
| Reference fortress | average tick | 6.96 | 8.62 | 13.05 | 8.01 | 1.15 |
| Played | 13 | 0.029 | 0.028 | 0.086 | 0.055 | **1.90** |
| Played | 10 | 0.32 | 0.37 | 0.52 | 0.48 | **1.51** |
| Played | 11 | 0.165 | 0.185 | 0.273 | 0.203 | 1.23 |
| Played | average tick | 1.13 | 1.21 | 1.58 | 1.29 | 1.14 |
| Furniture | 18 | 0.20 | 0.28 | 0.22 | 0.28 | 1.36 |
| Furniture | 13 | 0.041 | 0.068 | 0.089 | 0.053 | 1.29 |
| Furniture | 10 | 0.93 | 1.19 | 1.07 | 0.90 | 0.97 |
| Furniture | 11 | 0.59 | 0.68 | 0.63 | 0.53 | 0.91 |
| Furniture | 04 | 1.22 | 1.32 | 1.45 | 0.95 | 0.77 |
| Furniture | 08 | 1.00 | 1.05 | 1.08 | 0.68 | 0.68 |
| Furniture | 15 (tick) | 0.089 | 0.095 | 0.097 | 0.030 | 0.34 |
| Furniture | average tick | 5.37 | 6.16 | 6.03 | 4.66 | 0.87 |

- **11 on the reference fortress** stepped from 1.66 to 3.18 ms at `eb0ab8052` (Merge T-1323, T-1324, T-1326, T-1317, T-1327, T-1329, 2026-12-17). Bisected over 247 first-parent commits; the commits either side measured 1.66/1.68 and 3.18/3.24. T-1323 counts a container output only while it is empty (`{ type, emptyContainer }`). That filter is not a one-type filter, so a `maintain` barrel order's "stocked" check walks every barrel (3,168 there, 1,170 µs a call) every tick instead of reading the stock counts.
- 13 on the reference fortress was 5.7 ms at 2026-12-08 (the hourly hauling spike T-1153 and T-1161 cut), and is below its October figure now.
- 18 measured 0.27/0.31 before T-1259's merge (`9c68add5e`) and 0.36/0.33 after (furniture, local).
- The Actions history (§ History) agrees but cannot rank the growths by itself: the runner moves each run's figures by up to 1.9x.

## History: every timing run since 2026-11-05

GitHub, the furniture fixture's first pass and the played fortress, ms a tick. "Avg" is the furniture fixture's average tick, which shows the runner's speed (the code's own changes moved it little: 5.37 → 4.66 ms on one machine).

| Date | Commit | Run | Furn. avg | Furn. 10 | Furn. 11 | Furn. 18 | Furn. core | Played 10 | Played 11 |
|---|---|---|---|---|---|---|---|---|---|
| 11-05 | 9949c64bd | 42067810657 | 4.49 | 0.81 | 0.46 | 0.19 | 0.32 | 0.39 | 0.12 |
| 11-05 | 9949c64bd | 42067840245 | 4.19 | 0.72 | 0.42 | 0.18 | 0.29 | 0.40 | 0.12 |
| 11-05 | 9949c64bd | 42067863787 | 3.83 | 0.69 | 0.41 | 0.17 | 0.30 | 0.32 | 0.10 |
| 11-16 | 270f1f578 | 43824547580 | 3.49 | 0.62 | 0.37 | 0.16 | 0.26 | 0.19 | 0.10 |
| 11-17 | 0e4e7cfa6 | 44016930570 | 2.63 | 0.48 | 0.27 | 0.11 | 0.20 | 0.19 | 0.08 |
| 11-17 | f6f5e4709 | 44016549446 | 2.38 | 0.43 | 0.24 | 0.10 | 0.18 | 0.19 | 0.08 |
| 12-09 | d87bbad89 | 48275430678 | 4.10 | 0.65 | 0.41 | 0.15 | 0.30 | 0.34 | 0.16 |
| 12-10 | a538fbc1b | 48482633161 | 3.81 | 0.61 | 0.39 | 0.14 | 0.29 | 0.30 | 0.14 |
| 12-10 | 5997212cb | 48487214122 | 2.90 | 0.48 | 0.27 | 0.10 | 0.23 | 0.24 | 0.10 |
| 12-10 | 3a226b3a8 | 48642923541 | 4.58 | 0.75 | 0.42 | 0.16 | 0.32 | 0.37 | 0.15 |
| 12-10 | 3a226b3a8 | 48643917385 | 3.52 | 0.56 | 0.34 | 0.12 | 0.26 | 0.27 | 0.12 |
| 12-10 | 6588ae37c | 48643880717 | 3.31 | 0.57 | 0.34 | 0.13 | 0.25 | 0.28 | 0.12 |
| 12-10 | 6588ae37c | 48643924467 | 2.51 | 0.43 | 0.25 | 0.09 | 0.20 | 0.21 | 0.09 |
| 12-12 | e05a87e1e | 49041010520 | 4.15 | 0.71 | 0.43 | 0.17 | 0.31 | 0.28 | 0.14 |
| 12-22 | dab131182 | 51027786457 | 4.03 | 0.96 | 0.44 | 0.23 | 0.30 | 0.84 | 0.16 |
| 12-22 | db62ada40 | 51027859931 | 3.83 | 0.86 | 0.45 | 0.21 | 0.30 | 0.70 | 0.17 |
| 12-22 | c684058d8 | 51067343947 | 2.65 | 0.50 | 0.29 | 0.16 | 0.23 | 0.26 | 0.11 |
| 12-22 | 0857754a4 | 51096128346 | 3.64 | 0.63 | 0.45 | 0.22 | 0.29 | 0.38 | 0.17 |

No measure.yml run between 11-17 and 12-09 ran the timing step. Several of the commits are branch heads, not master. 18's share of the furniture tick went from 3.4–4.4 % (11-05 to 12-12) to 5.5–6.0 % (12-22). Runners of the same speed show it too: 0.17 ms at 4.15 ms a tick on 12-12, 0.23 at 4.03 on 12-22. T-1259 accounts for part of this (above).

## Work files

One per system worth fixing, and one for the gate that let 10 through:

- [`T-1433-perf-11-jobs-counts-every-tick.md`](../../docs/archive/tasks/T-1433-perf-11-jobs-counts-every-tick.md): 11 at 2.3–3.6x on every fortress with workshops: T-1323's barrel count, `problem()`'s item walks, blocked jobs' input searches, `openProblem`.
- [`T-1434-perf-10-dwarves-over-on-every-80-dwarf-fortress.md`](../../docs/archive/tasks/T-1434-perf-10-dwarves-over-on-every-80-dwarf-fortress.md): 10 over on the furniture fixture (1.2–1.4x), in year 3 (up to 3.6x) and in a siege (10.6x).
- [`T-1437-perf-18-threats-loot-search-and-snapshot.md`](../../docs/archive/tasks/T-1437-perf-18-threats-loot-search-and-snapshot.md): 18 at its allocation on the furniture fixture, 12.7x in a siege.
- [`T-1436-perf-16-combat-threat-scan-and-squads.md`](../../docs/archive/tasks/T-1436-perf-16-combat-threat-scan-and-squads.md): 16 1.5x on the reference fortress, 2–3x in fights, 10x in a siege.
- [`T-1438-perf-19-fire-line-per-shooter.md`](../../docs/archive/tasks/T-1438-perf-19-fire-line-per-shooter.md): 19 4.3x in a siege.
- [`T-1435-perf-14-reader-scans-every-building.md`](../../docs/archive/tasks/T-1435-perf-14-reader-scans-every-building.md): 14's `byType`, `hearthHallTiles` and `zonesAt` read every building, room or zone per call, 0.3–1.2 ms a tick charged to 08, 10, 11 and 15 (08's main cause).
- [`T-1439-perf-core-is-mostly-event-handlers.md`](../../docs/archive/tasks/T-1439-perf-core-is-mostly-event-handlers.md): the suite's core is mostly systems' handlers. Count them to their systems, and cut 15's and 10's movement handlers.
- [`T-1440-perf-allocations-gated-on-runner-speed.md`](../../docs/archive/tasks/T-1440-perf-allocations-gated-on-runner-speed.md): the allocations are gated on the played fortress only, at raw milliseconds that move 1.4–1.9x with the runner. Normalise to the run, and run suite=timing on a schedule.

## Not filed

- **06 weather** on the played fortress, 50–85 % of 0.02 ms: `rain` and `exposedColumns`, 0.015 ms in all. Too small for a task. If it is ever over, it is the allocation that is small.
- **13 items** on the reference fortress and the siege, 1.03–1.13x: hauling's tick, its cost spread over `takeTurns`/`findSlot` (0.22 locally in the siege), `bestFor`, `scanContainers`, `settle`, `sweepForeign` and `dropStaleReservations`, none above 0.08 locally on the reference fortress. It is near rather than over, and has no single cause. Worth a look after 11's and 14's fixes, which take some of the same item reads.
- **04, 22**: 31 % and 37 % headroom on the furniture fixture; both are smaller than in October.

## Files

- Probe: `test/perf/t_perf_alloc_probe.test.ts` on branch `t-perf-alloc-probe` (not for master). `PROBE_CASE=fixtures|years|profile`, see its header.
- Runs: 51096128346 (suite=timing), 51097649227 (suite=perf, the probe: `out/perf-alloc/results.fixtures-years.txt` and the year-3 saves, artifact `perf`, kept until 2027-01-05).
