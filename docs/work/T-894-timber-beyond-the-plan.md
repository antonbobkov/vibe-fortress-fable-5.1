# T-894 — the three-year script fells no tree beyond its timber plan

**Source:** [T-890's work file](../archive/tasks/T-890-p4-4-seven-bedrooms.md), its probe · **Size:** M · **Needs:** — · **Status:** open

## Why

The three-year script's timber plan is fixed at the opening: the trees of a 38 × 30 box south of the wagon (`timberTiles`, `three_years_fortress.ts`), less those north of it. Its chops come only from there (`three_years_economy.ts`, the batch of `TIMBER_BATCH` whenever logs run under `TIMBER_RESERVE`). On `three-years-p4-4` at shift 50 fires burnt more than half the plan's 171 trees in Year 1, the axe took the rest by day 153, and the fortress had no log for the rest of the run, while some 80 trees still stood elsewhere on the map on day 117 (366 at the opening; 21 by day 165, after more fires). With no log the carpenter makes no barrel, and the base timeline ended Year 3 with no drink in stock and its stills idle (`brewable` 385, `barrels` 0); its wood furnace burns no charcoal either. T-890 answered the beds (stone beds from the mason once the wood is gone); the barrels, the charcoal and the wooden goods still wait on a log.

## What to do

- Measure, over a sweep, how many fortress-timelines run their timber plan out and when, and how many trees stand elsewhere on the map then (T-890's probe, `test/perf/t890_bedrooms_probe.test.ts`, prints the plan's trees, the map's trees and the saplings).
- If it matters, have the script fell as a player would once its plan runs low: the nearest standing trees a dwarf can reach on the wagon's side, in batches as now. Mind the ambushes at perils 2 and 4 (the woods stay where they are, T-580) and the road trees the plan leaves.
- Judge it by a paired sweep.
