# T-1395 — perf_reference: system 10 is over its 0.5 ms allocation on the played fortress

**Closed:** 2026-12-22, in c9bc1a040.

**Source:** T-1388's bench check, 2026-12-22 · **Size:** S · **Needs:** — · **Status:** done

## Why

`measure.yml` suite=timing fails `test/perf/perf_reference.test.ts` › "asserts per-system allocations on the 20-dwarf played fortress" on master as well as on T-1388's branch, so the Vitest upgrade is not the cause:

| Run | Ref | System 10 on the played fortress | Allocation |
|---|---|---|---|
| 51027786457 | master dab131182 (Vitest 2.1.9) | 0.836 ms | 0.50 ms |
| 51027859931 | t-1388-vitest5 db62ada40 (Vitest 5.1.2) | 0.700 ms | 0.50 ms |

Every other check of the timing suite passes in both runs, including the 80-dwarf furniture fixture's (system 10 measures 0.85 to 0.96 ms there, inside the twice-the-budget bound of `per-system.test.ts`). No suite=timing run since 2026-11-01 was found before these two, so when system 10 went over is not known.

## What to do

- Find when system 10 crossed 0.5 ms on the played fortress (suite=timing on older master commits, or `per-system.test.ts`'s history), and what it spends the time on (a CPU profile of the played fixture's ticks).
- Either bring it back under 0.5 ms or, if the cost is the work the system now has to do, give it the allocation it measures (as T-417 did for systems 08 and 18) and say so in [performance-budget.md](../../01-architecture/performance-budget.md).

## Findings (2026-12-22, t-1395-perf)

Measured locally (the played fixture loaded, 200 ticks, then 2,000 ticks timed; system 10's mean per tick):

| Ref | System 10 |
|---|---|
| 11602fe7d^1 (before T-1356..T-1361's merge) | 0.51 ms |
| 11602fe7d (T-1357: deep water for the thirsty) | 0.73 ms |
| master b19bb8dc5 | 0.77 ms |
| this branch | 0.34 ms |

So system 10 crossed 0.5 ms with T-1357's wide search for water (2026-12-18), and was already at the allocation's edge before it. A CPU profile of the played fixture's 2,000 ticks put 33 % of the whole tick in `activities.start` → `source`: 18 % in `water` and 11 % in `nearestByPath`, with 6 % more in `fleeTileAvoiding`.

- `water`: on the played fortress the thirsty dwarves' near search (8 levels) finds nothing, and the wide one (all 48 levels) reads a lake and a magma sea none of whose stand tiles they can reach: 62 wide searches in 2,000 ticks, each reading ~6,000 water tiles and ~87,000 stand tiles (each stand of a lake asked up to 16 times). 3.8 to 7 ms a search.
- `nearestByPath`: 205 searches in 2,000 ticks at 1.8 ms each, `pathing.edges` building a fresh array per tile and asking each tile's passability up to eight times.

## Decision: speed-ups, no new allocation

The cost was not real work (the searches choose nothing on the lake they cannot reach), so the allocation stays 0.50 ms and system 10 is brought under it. Each change leaves every choice the same; the played fixture's world hash at every 250 ticks over 2,000 is the same as master's.

1. `water` asks `pathing.chunkReaches(from, chunk)` (new, from the connectivity labels: whether one of the chunk's components carries the dwarf's label) and passes over a level whose stands would all lie in chunks the dwarf reaches nothing of, and over a water tile whose stands do. Each stand is judged once a search (`TileMarks`). The label test comes before passability. The wide search after a near one that found nothing skips the near levels (`searched`). A word of four fluid bytes with no drinkable byte (zero, magma or ice) is passed over at once, not only a zero word.
2. `nearestByPath` and `fleeTileAvoiding` read the graph through `pathing.searchEdges` (new): `TileGraph.forEachEdgeMemo` over a memo of the pathing core's own, the same far tiles in the same order as `edges`, each tile's answers asked once a search. A second search begun inside the first takes the memo and the first begins it again when asked, so neither answers from the other's mover. `nearestByPath`'s seen set is a `TileMarks`.

## Decision: core reader additions

`pathing.searchEdges` and `pathing.chunkReaches` are added to 22's reader (spec § Interfaces) rather than rebuilt inside 10: both read the pathing core's own state (its edge memo, its labels by chunk), which 10 should not copy.

## Progress

- [x] Profile, find the cause (T-1357's wide water search) and the speed-ups; world hashes unchanged locally.
- [x] Tests: test/unit/dwarves/t1395-need-search-cost.test.ts.
- [x] measure.yml suite=timing on the branch (run 51067343947, c684058d8): every check passes. System 10 on the played fortress 0.264 ms (master's runs 51027786457 and 51027859931: 0.836 and 0.700 ms); on the 80-dwarf furniture fixture 0.497–0.499 ms (0.85–0.96 before). The workflow's timing suite measures one ref a run, so the "before" figures are those two runs on master.
- [x] ci.yml on the finished code (see the final commit).
