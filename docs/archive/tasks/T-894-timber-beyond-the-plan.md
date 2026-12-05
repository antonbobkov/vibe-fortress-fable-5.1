# T-894 — the three-year script fells no tree beyond its timber plan

**Closed:** 2026-12-05, in c087eb6d.

**Source:** [T-890's work file](T-890-p4-4-seven-bedrooms.md), its probe · **Size:** M · **Needs:** — · **Status:** open

## Why

The three-year script's timber plan is fixed at the opening: the trees of a 38 × 30 box south of the wagon (`timberTiles`, `three_years_fortress.ts`), less those north of it. Its chops come only from there (`three_years_economy.ts`, the batch of `TIMBER_BATCH` whenever logs run under `TIMBER_RESERVE`). On `three-years-p4-4` at shift 50 fires burnt more than half the plan's 171 trees in Year 1, the axe took the rest by day 153, and the fortress had no log for the rest of the run, while some 80 trees still stood elsewhere on the map on day 117 (366 at the opening; 21 by day 165, after more fires). With no log the carpenter makes no barrel, and the base timeline ended Year 3 with no drink in stock and its stills idle (`brewable` 385, `barrels` 0); its wood furnace burns no charcoal either. T-890 answered the beds (stone beds from the mason once the wood is gone); the barrels, the charcoal and the wooden goods still wait on a log.

## What to do

- Measure, over a sweep, how many fortress-timelines run their timber plan out and when, and how many trees stand elsewhere on the map then (T-890's probe, `test/perf/t890_bedrooms_probe.test.ts`, prints the plan's trees, the map's trees and the saplings).
- If it matters, have the script fell as a player would once its plan runs low: the nearest standing trees a dwarf can reach on the wagon's side, in batches as now. Mind the ambushes at perils 2 and 4 (the woods stay where they are, T-580) and the road trees the plan leaves.
- Judge it by a paired sweep.

## Decisions

- **Beyond the plan once it cannot fill a batch** (script, `three_years_economy.ts` `keepTimber`, the timber batch moved into its own function; `three_years_fortress.ts` `treesBeyondPlan`). The batch rule is unchanged (8 trees whenever logs are under 40 and fewer than 4 stand marked); when the plan's standing, unmarked trees are fewer than 8, the rest of the batch is the standing trees beyond it nearest the gate stair (Chebyshev). So a timeline whose plan never runs that low plays as before, tick for tick. The trees marked beyond the plan are kept (`economy.timberBeyond`) and count with the plan's toward the four marked.
- **Which trees**: every surface tree of the map (`surfaceTree`, the plan's own reading of a column) not of the plan, that the dwarves at the wagon can reach on a tile beside it (`treeInReach`, the wagon's side of the brook), at the fortress's level as on any other. Nearest the gate rather than the plan's own centre (the stockpile, 4 tiles off): the gate is where the woodcutter comes out and where the logs go back in, and where the watch and its dogs stand.
- **Ambushes** (from peril 1, 18; `ambushFromDay` not null): the axe goes no farther from the gate than the plan sent it, the Chebyshev distance of the plan's farthest tree. The plan's woods were felled under ambushes already; this keeps the woodcutter's exposure where it was rather than adding a new one at the map's edges, where parties arrive. At peril 0 any reachable tree. No other ambush rule: under an alert the civilians go in (16), and the woodcutter with them.
- **Road trees**: the caravan road (every tree north of the wagon's row + 3) is cleared outright at the opening and is not of the plan; a tree that stands there later (regrown, or still marked) is an ordinary tree beyond the plan, and its felling only helps the caravans. Trees already marked (the road's, the depot's ring) are not marked twice.
- **The wood is gone** (T-890's stone beds) only when there is no log and fewer than four trees stand of the plan and beyond it together; before, the plan's alone. Once beyond-plan felling keeps logs coming, the carpenter's beds go on.
- **Measured by the change's own sweep** (no separate instrumented base sweep): until the day its plan first runs low a timeline is the base's tick for tick, so the change's sweep records when and how often each base timeline runs its plan low and what stands then. The sweep's seed now records the timber's run (`test/perf/timber_watch.ts`, read only, in the seed's JSON as `result.timber`): the day the plan first stood under 8 trees and the day none stood, the map's trees and the trees beyond the plan then, the days with no log, the trees felled on and off the plan, the barrels and the charcoal made, by year, and the day of the stone beds.
- Spec: no rule changed.

## Measurements

All at `11014881` (the code; later commits change only `docs/`), base `t894-base` = master `4f191d17`.

**How often the plan runs out** (the change's sweep, `result.timber` of each seed; a timeline is the base's tick for tick until its plan first stands under 8 trees, so these are the base's figures up to that day):

- 19 of 80 timelines see their plan stand under 8 trees, 12 see it gone. 17 of them only on days 234 to 330, in the last third of Year 3, nearly all at peril 0 and p2-4; there 63 to 186 trees beyond the plan stood within reach, the logs never ran out afterwards (0 days with no log after the plan ran low) and the change only felled their next batches beyond it: 14 timelines moved with no death and no dwarf alive changed.
- Two run it out early, both after fires burnt the woods: `p2-3` at shift 150 (under 8 on day 21, gone on day 30; 104 trees on the map, 44 within reach beyond the plan) and `p4-4` at shift 50 (under 8 on day 93; 89 on the map, 4 within reach and range). In both, the trees still standing afterwards were mostly across the brook, on the side the dwarves cannot reach (65 of `p4-4`'s 442 trees at the opening, and about 60 of `p2-3`'s, stand there), and the rest of `p4-4`'s beyond the gate's range.
- Probe of `p2-3` at shift 150 on the change (run 47543296225, `t890_bedrooms_probe` with `PROBE_SEED=three-years-p2-3 THREE_YEARS_SHIFT=150`): the axe took the reachable trees beyond the plan from day 21 to day 69 (the map's trees 83 on day 33, 51 on day 69, then none marked for the rest of the run); the 51 left were across the brook. The fortress then lived on the caravans' logs (the script already buys logs first when under 40) and went to stone beds on day 116. Probe of `p4-4` at shift 50 (run 47505409230): the map's trees stood at 77 from day 133 to the end, none within reach.
- What the change bought in the two early timelines (base → change, from the seeds' `[three_years_economy]` recipes): `p2-3` at 150, barrels 37 → 42, charcoal 116 → 129, wooden beds 0 → 15, brews 340 → 338; `p4-4` at 50, barrels 19 → 29, charcoal 125 → 143, brews 90 → 135.

So the plan rarely runs out early (2 of 80), and when it does the fire that ate the plan left little the dwarves can reach: the change helps where trees remain on the wagon's side, but the big remaining stock is across the brook ([T-900](../../work/T-900-timber-across-the-brook.md)).

| Gate | Run | Verdict |
|---|---|---|
| Base sweep (`t894-base`) | 47504841191 | pass |
| Change sweep, paired with the base | 47505401435 | **pass**; 20 alive, 7 grown, 0 with need deaths, 1081.75 living, 129.25 deaths |
| Defence seeds | 47505403346 | pass (mean 6.88 / 6.63 of 8) |
| Instrument | 47505405225 | pass, pooled median 13, worst 8.5, second-worst 9.63, sum 151.25, wildlife-free 9.13; no bound exceeded |
| CI | 47505407216 | green |
| Probes (`t890_bedrooms_probe`) | 47505409230 (p4-4 at 50), 47543296225 (p2-3 at 150) | diagnosis |

Paired (`npm run -s sweep:compare -- 47504841191 47505401435`): 16 of 80 timelines moved (9 at peril 0, 5 at peril 2, 2 at peril 4); deaths 127.5 → 129.25, **+1.75** (± 1.24, +1.41 noises); living 1078.5 → 1081.75, **+3.25** (± 4.08, +0.8 noises); deaths rose in 2 seed-shifts and fell in 0 (+1.41 noises). Nothing at 1.5 noises: pass. Movers with a death or the living changed: `p4-4` at 50 (deaths 32 → 36, living 0 → 16: the base was wiped out on day 304; both timelines lost some 20 to the same day-191 assault, after which they part) and `p2-3` at 150 (deaths 6 → 9, living 70 → 67; its timeline parts on day 21 and the deaths are fights, bled out or killed, on days 168 to 296, none for want of wood). The other 14 movers moved neither.

Local: typecheck, lint, strings:check, content:check, interface:check, docs:check; vitest `t894-timber-beyond-plan` (fails without the change: no tree is marked once the plan is gone), `t890-stone-beds`, `world-hash-script`, `t176-seed-hashes`, `docs-links-check`: pass.

Fun features: none new (the fire that burns a valley's woods is 05's ordinary fire, noted under T-890).
