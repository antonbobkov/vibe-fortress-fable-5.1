# T-900 — the three-year script fells no tree across the brook

**Closed:** 2026-12-06, in cc78c5d4.

**Source:** [T-894's work file](T-894-timber-beyond-the-plan.md), its sweep and probes · **Size:** M · **Needs:** — · **Status:** open

## Why

Since T-894 the three-year script fells the trees beyond its timber plan once the plan runs low, but only those the dwarves at the wagon can reach (`treesBeyondPlan`, the wagon's side of the brook). In the two timelines of T-894's sweep whose woods burnt early, `three-years-p2-3` at shift 150 and `three-years-p4-4` at shift 50, the reachable trees were gone by day 69 and day 133, and 51 and 77 trees stood on to the end, nearly all across the brook (65 of `p4-4`'s 442 trees at the opening stand there). Those fortresses lived on the caravans' logs, at stone beds from day 113 to 116, and `p4-4` had no log on 173 days.

## What to do

- Measure what the far side holds over a sweep when the wagon's side is bare (T-894's `result.timber` gives the days and the trees then), and whether a player's answer pays: a bridge or a ford over the brook (the script's own building commands), then felling there as T-894 does, minding the ambushes at perils 2 and 4 (T-580). Or decide it is not worth it: two of 80 timelines, both after fires.
- Judge it by a paired sweep.

## Decisions

- **Not worth it; no change.** A bridge would open little timber to the axe. The brook runs far from the gate (the nearest tree across it stands 17 to 31 tiles from the gate stair, Chebyshev). At perils 2 and 4 the axe goes no farther from the gate than the plan sent it (T-894's ambush rule, 23 to 28 tiles), and only 0 to 15 of the 47 to 67 trees across the brook stand that close (mean 7.4 over the 13 seeds). At peril 0 every tree across is in range (50 to 73), but no peril-0 timeline runs short of wood: their plans run low only on days 233 to 334, with 119 to 186 trees still within reach beyond them, and none of them lacks a log after that. The only timeline left that runs out early, `p2-3` at shift 150, would gain 15 trees, about 15 logs, against its 176 days with no log. Its deaths are fights, not want of wood. Bridging the brook would also give hostiles and wildlife from the far side a way to the gate. Lifting the ambush range is not the answer either: it is T-894's deliberate rule (T-580), and on the wagon's side `p2-3` at 150 had only 3 to 6 reachable trees beyond the range once the fires and the axe were done. So there is no follow-up.
- **The probe** (`test/perf/t900_brook_timber_probe.test.ts`, diagnosis only, `T900_PROBE=1`) plays a sweep seed at a shift as the sweep plays it. At the opening, on the day the plan stands under a batch and every ten days after, it prints the plan's standing trees, the trees the script may fell beyond it (`treesBeyondPlan`), the reachable trees beyond the gate's range, and the trees the dwarves at the wagon cannot reach, by walker region, with those in range and the nearest's distance. Its `p2-3` timeline is the sweep's tick for tick (end hash `593fe6618e1641c3`, as in the base sweep's seed).
- Spec: no rule changed (testing-strategy.md; no rule changed: a probe only).

## Measurements

At master `8643bbcb` (`t900-base`); the branch adds only the probe and this file.

**How often the wood runs out early.** The sweeps since T-894, at six codes from master `78ee8b71` to `5667304e` (runs 47614785864, 47638516850, 47652565348, 47653463540, 47691424663, 47692047512; `result.timber`), all show the same two early timelines, each after Year 1's fires:
- `p2-3` at shift 150: plan low on day 21, gone on day 30, 175 to 205 days with no log, stone beds on days 117 to 130.
- `p4-4` at shift 50: plan low on day 99 or 100, 200 to 215 days with no log, stone beds on days 126 to 130.

Every other timeline whose plan ran low did so after day 233 and never lacked a log. T-906 (merged in `8643bbcb`) moved all 80 timelines:
- `p2-3` at 150 still runs out (`t909-base`'s sweep of `8643bbcb`, run 47710170718: plan low on day 21, 176 days with no log, stone beds on day 130; 69 to 74 living and 2 to 9 deaths across the sweeps, all bled out).
- `p4-4` at 50, on T-900's probe of `8643bbcb` (run 47711449106), never runs its plan low: 51 of its 165 plan trees stand at the end of Year 3, and 62 more are within reach beyond it. The base sweep's seed agrees (run 47710170718: no day with the plan low, 23 days with no log in all, no stone beds; end hash `5c6c2d50943d5564`, equal to the probe's). So on master today one timeline of 80 runs its reachable wood out early.

**What stands across the brook.** The opening census of the twenty seeds at shift 0 (local, `PROBE_DAYS=0`; trees across the brook / of them within the gate's range):
- peril 0: 73/73, 50/50, 61/61, 60/60, 58/58, 50/50, 56/56.
- peril 2: 62/4, 63/1, 48/15, 47/7, 63/5, 57/8, 59/0.
- peril 4: 67/15, 65/10, 64/7, 65/2, 66/13, 55/9.

Nearly all of a seed's trees across stand in one walker region, the far side of the brook. A few stand alone on knolls the dwarves cannot climb.

**`p2-3` at shift 150** (probe run 47711446263):

| Day | Map trees | Fellable beyond the plan | Reachable, out of range | Across | Across, in range | Logs |
|---|---|---|---|---|---|---|
| 21 (plan low) | 104 | 44 | 6 | 48 | 15 | 4 |
| 61 | 61 | 7 | 6 | 48 | 15 | 23 |
| 91 | 51 | 0 | 3 | 48 | 15 | 36 |
| 181 to 271 | 51 to 52 | 0 to 1 | 3 to 6 | 45 to 48 | 15 | 0 |
| 337 (end) | 52 | 1 | 3 | 48 | 15 | 0 |

So the far side holds 15 trees the ambush rule would let the axe reach, and no more ever grew there in range.

| Gate | Run | Verdict |
|---|---|---|
| Probe `p2-3` at 150 | 47711446263 | diagnosis; the sweep's timeline (hash equal) |
| Probe `p4-4` at 50 | 47711449106 | diagnosis; plan never low at `8643bbcb` (hash equal to the base sweep's seed) |
| CI (`0118990b`) | 47719483752 | green |

No paired sweep, defence seeds or instrument: the branch changes no behaviour (a perf-tier probe and docs only). Local: typecheck, lint of the probe.

Fun features: none new.
