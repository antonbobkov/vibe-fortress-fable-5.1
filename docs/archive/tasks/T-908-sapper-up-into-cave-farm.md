# T-908 — A sapper cuts a stair up into a cave farm's floor from the soil below

**Closed:** 2026-12-07, in 2bacadc2.

**Source:** [T-903's work file](T-903-sapper-down-into-drift.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47652568306 at `e1bece39`) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-903 paves the floor of every dug tile in front of the second line whose tile above is natural soil, so a sapper can no longer cut down into a drift. It skips tiles with a building or a zone, and farm plots are zones. On the change's probe the sappers of days 394 and 560 cut a stair up into cave-farm floors from the soil below instead. The rockgnaw also digs through ore, which the soil lining does not cover.

## What to do

- Trace the two tunnels on the probe (the six-year probe's `T893_WATCH` and `T827_TRACE` flags), and find where they started and which farm tiles they broke into.
- Have the three-year script answer as a player would: line or pave below the cave farm (a farm plot needs soil or a muddied floor, so paving it is not the answer), or place the cave farm behind the second line. Say which and why, with its cost.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## Decision

The script lines below the cave farm rather than moving it behind the second line: a plot needs a soil floor, so paving is out, and moving the farm would rebuild the whole food chain's layout for one seed. Once the lining's own walls stand, the miners dig the soil a level under the farm's plots from beside the shaft, and every dug tile is walled, from the far end back, each as soon as the farther ones beside it are built (`farmUnderside`, `keepFarmUnderside`, `wallFarmUnderside` in `test/scenarios/three_years_fortress.ts`). Tiles inside the edge over rock stay soil: a sapper cannot reach them. The cost is about 28 tiles dug and walled on `three-years-p4-1`, from day 203. No rule changed.

Two earlier tries were measured and dropped. Walling only the edge left dug holes open, and two dwarves starved in them under the farm's west row. Digging under the farm before the lining's walls stood held those walls back, and day 231's sapper came in through one still unbuilt (run 47752960508). That run also starved a dwarf in a sealed tunnel's stair: [T-922](../../work/T-922-dwarf-shut-in-sealed-tunnel.md).

## Measurements

On `e0819d35` (rebased onto master `15636ac4`, base branch `t908-base3`):

- **Six-year probe `three-years-p4-1:4:1`** (breakers on), base run 47852971325 and change run 47852980555:
  - Base: five tunnels broke in, on days 231, 277, 322, 382 and 456, all through the soil a level under the farm. Two came up by a stair into the farm's level at (2, −2, −1) and (4, −2, −1). Two dwarves starved in the tunnels' stairs a level lower, at (2, −4, −2) and (1, −5, −2) (days 298 and 341). Over six years there were 44 dwarf deaths and 76 living at the end.
  - Change: no tunnel broke in over six years, though nine sappers came. The underside was dug from day 203, and only the outdoor starvation on day 448 remains, which the base also has on day 430. There were 36 dwarf deaths and 77 living.
- **Paired sweep** 47852945732 against 47852891919: pass. 18 of 80 timelines moved. Deaths −1.75 (−0.51 noises), living +9.75 (+2.1 noises, a gain), and deaths went up in 4 and down in 8 (−1.15 noises). The largest mover is p4-1 at shift 100, deaths 11 → 19 and living 47 → 50. It is not a cost, since nothing stood at 1.5 noises or over on the cost side.
- **defence_seeds**: 7.00 of 8 on both base (47852953473) and change (47852959782), with identical tables.
- **Instrument** 47852964541: pass, median 13, worst 9, living 152.13.
- **CI** 47852987901: pass, e2e: 47 passed.
- **Unit test** `test/unit/t908-farm-underside.test.ts` fails on master's script ("held for the lining's walls") and passes with the change.
