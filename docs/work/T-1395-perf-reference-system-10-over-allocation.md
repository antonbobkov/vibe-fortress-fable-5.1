# T-1395 — perf_reference: system 10 is over its 0.5 ms allocation on the played fortress

**Source:** T-1388's bench check, 2026-12-22 · **Size:** S · **Needs:** — · **Status:** open

## Why

`measure.yml` suite=timing fails `test/perf/perf_reference.test.ts` › "asserts per-system allocations on the 20-dwarf played fortress" on master as well as on T-1388's branch, so the Vitest upgrade is not the cause:

| Run | Ref | System 10 on the played fortress | Allocation |
|---|---|---|---|
| 51027786457 | master dab131182 (Vitest 2.1.9) | 0.836 ms | 0.50 ms |
| 51027859931 | t-1388-vitest5 db62ada40 (Vitest 5.1.2) | 0.700 ms | 0.50 ms |

Every other check of the timing suite passes in both runs, including the 80-dwarf furniture fixture's (system 10 measures 0.85 to 0.96 ms there, inside the twice-the-budget bound of `per-system.test.ts`). No suite=timing run since 2026-11-01 was found before these two, so when system 10 went over is not known.

## What to do

- Find when system 10 crossed 0.5 ms on the played fortress (suite=timing on older master commits, or `per-system.test.ts`'s history), and what it spends the time on (a CPU profile of the played fixture's ticks).
- Either bring it back under 0.5 ms or, if the cost is the work the system now has to do, give it the allocation it measures (as T-417 did for systems 08 and 18) and say so in [performance-budget.md](../01-architecture/performance-budget.md).
