# T-1439 — "core" is at its 0.30 ms on the furniture fixture, and most of it is systems' event handlers

**Closed:** 2026-12-22, in t-perf-1222.

**Source:** the system-allocation audit (`reports/audits/2026-12-22-system-allocations.md`, t-perf-alloc) · **Size:** S · **Needs:** — · **Status:** open

## Why

The timing suite (`test/perf/measure-reference.ts`) works out `core` as the average tick, less 22's connectivity pass, less every system's `tick`. The scheduler times only `tick` (`Scheduler.runTick`). So every system's `handle` (its event handlers, run in `World.step`'s dispatch) is counted as core. On the furniture fixture core measures 0.29–0.34 ms on GitHub against its 0.30 ms (runs 51096128346, 51027786457, 51027859931; 0.23 on the fast runner of 51067343947). Of the 18 timing runs since 2026-11-05, it measured 0.25–0.35 ms on every run whose runner was not one of the fast ones (0.18–0.23 ms on those).

The audit's probe times each system's `tick` and `handle` apart. On the furniture fixture (local, the same 2,000 ticks):

| Part | ms a tick |
|---|---|
| core as the suite computes it | 0.42 |
| of which event handlers, all systems | 0.36 |
| 15 morale's handlers (`movementThoughts`) | 0.17–0.20 |
| 10 dwarves' handlers (`moved`) | 0.08–0.10 |
| 05 materials' handlers (`magmaSignature`) | 0.04–0.05 |

So the core itself (events, commands, calendar, spatial index) is well within 0.30. The handlers of 15 and 10 push the figure to the limit, and 15's handler has no allocation of its own.

CPU profile of the same ticks: `handle` 0.47 ms a tick in all.

- **15 `movementThoughts` (0.16).** On every movement batch (every tick) it builds `buildings.byType('statue')`, which filters all 600 buildings (`byType` 0.08). It reads each statue's view and item quality (0.06). Then it tests every moved dwarf against every statue.
- **10 `moved` (0.09).** For each move, `buildings.zonesAt(tile)` (0.074) walks every zone of the fortress to find meeting areas that overlap the tile (`ZoneStore.zonesAt`: `for (const id of this.all())`).
- **05 `magmaSignature` (0.04).** Run per fluid change on chunks with magma.

## What to do

1. Count each system's handlers into its own figure: time `handle` in the scheduler, or in `measure-reference.ts`, as the probe does. Then `core` means what the budget table says it means, and 15's and 10's handlers are held to their own allocations. Say so in `performance-budget.md` § Measurement.
2. 15: keep the list of admired statues (built, quality ≥ 2) and rebuild it only when a building or its item changes (14's revision). Test a move only against statues on its z-level within one tile. A tile-keyed set of "beside a statue" tiles would make it O(moves).
3. 14 `zonesAt`: index the meeting areas by tile, or at least keep the meeting-area ids in their own list, so a move reads only those.
4. The world hash must not change (thought order and keys stay as they are).

## Evidence

- Probe: branch `t-perf-alloc-probe` (not for master), `test/perf/t_perf_alloc_probe.test.ts`, `PROBE_CASE=fixtures` prints `tick` and `on` (handlers) per system, and `PROBE_CASE=profile` gives the profile. The local machine is a shared i5-9400F, about 1.3–1.7x a GitHub runner's times, so read shares rather than absolutes.
- The GitHub probe run of the audit gives the same split on a runner (see the report).

## Spec

- `docs/01-architecture/performance-budget.md` (core row; § Measurement), `docs/02-systems/15-happiness-and-morale.md` (admired statue), `docs/02-systems/14-buildings-and-rooms.md` (meeting areas over halls).

## Tests

- A unit test that a movement batch of N dwarves calls `byType` at most once, or none when no building changed.
- Hash equality on the played fixture and the furniture fixture over 2,000 ticks.

## Decision

Done in t-perf-1222 (2026-12-22); world hashes identical on six saves (see T-1434).

- Step 1: `measure-reference.ts` times each system's `handle` into its own figure, and `core` is the rest (performance-budget.md § Measurement). The furniture fixture's core now reads 0.035 ms (0.024 normalised) where it read 0.15–0.21 (timing run 51200935646).
- Step 2: 15's `movementThoughts` keeps the built statues by tile, rebuilt on 14's revision, and reads only the 3x3 on the move's level. Quality is still read live, and statues are taken in `byType` order. 15's handlers fell 0.064 → 0.036 ms on the furniture fixture (7763).
- Step 3 (`zonesAt`) was done by T-1435. 05's magma handler (0.01 ms) was left.
