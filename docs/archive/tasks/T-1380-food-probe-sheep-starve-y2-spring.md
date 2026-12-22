# T-1380 — The food probe loses its two sheep in Year 2's spring again, on master

**Closed:** 2026-12-22, in 65926c94e.

**Source:** T-1371's food-probe check (branch `t-sand-herd`): `t1336_food_probe` on `three-years-p0-3`, master 3b25c35af (run 50423801658) and the branch (run 50413560259), byte-identical · **Size:** S to M · **Needs:** — · **Status:** done

## Why

T-1355 closed with the probe's herd held at 4 through three years and no starvation death (run 50266254987). On master at 3b25c35af the same probe loses both sheep to starvation in Year 2's spring; the goats live and breed back to 4.

| Run | Y1 | Y2 | Y3 | Starved |
|---|---|---|---|---|
| T-1355 50266254987 | 4 4 4 4 | 4 4 4 4 | 4 4 4 4 | 0 |
| master 3b25c35af, 50423801658 | 4 4 4 4 | 2 2 2 4 | 4 4 4 4 | 2 (both sheep, Y2 spring) |

The pasture's grass at the season ends is the same as T-1355 recorded (58 in Y1 winter, all of it snowed; 100 in Y2 spring). At Y1 winter's end 2 of the 4 stood in the pasture; the log had 4 "starving: Pasture … feeds" lines in each of Y1 winter and Y2 spring, and one break-out line in each. So the herd went into spring starving and two died before the grass came back. Something merged after T-1355 moved this timeline (T-1361 to T-1366); T-1371 and T-1374 do not (the branch's probe is byte-identical to master's).

## To do

- Trace the probe's Y1 winter and Y2 spring by day: where each sheep stood, its condition, the grass about the wagon and in the pasture, snow.
- Decide whether this is the probe's one timeline (run it at a second shift or seed) or a rule that lets a herd starve after winter, and fix the rule if it is one.

## Progress

- 2026-12-22, master 99ba9d0ca (with T-1383's snow only near freezing): the probe still loses both sheep in Y2 spring, the same way. Run 51019327129 (the probe with a day trace, `PROBE_TRACE=60-140`): herd 4 4 4 4 | 2 2 4 4 | 4 4 4 4, starved 2 (both sheep, day 126). Run 51023495985 (with an hour trace over days 111 to 120, `PROBE_HOURS`) keeps the same timeline; run 51027520128 saved the game at day 114 (`PROBE_SAVE`) and the save was watched locally tick by tick.
- The trace: Y1 winter was fed (the herd broke out of its snowed pasture, grazed about the wagon by day and slept in the hall, condition 20 to 70). On spring's first day (day 112) the snow melted; the pasture had 58 grass of 300 against its rest mark of 128, so it *rested*. From day 113 the male goat and both sheep stood at 21,7 and 21,8 (17 tiles north of the wagon) day and night, condition 100 from day 115, with 60 to 90 grass in the pasture and 50 to 80 about the wagon; the sheep died on day 126 (10 days at 100). The goats got loose on day 127 and lived.
- Why they stood there: a corridor three tiles wide through the forest, where the probe's pasture (grass tiles only, nearest the wagon first) is ragged: 21,7 is pasture, 21,8 is not. On 21,7 a sheep was *in* its resting pasture, so it set off for the pasture's grass (10,19, south-west); one step on, on 21,8, it was *out*, so it was held out and set off for the grass outside (21,4, north); one step on it was in again. Each think replaced the walk (each a new path request), and the walk never got past the edge. The same at night (in: the pasture's grass; out: come in to the hall).

- 2026-12-22: done on `t-1380-sheep`. CI `ci.yml` 51036952723 green on 1022b5bd0 and, after merging master's Vitest 5 (T-1388), 51058638141 green on e84696f2b (e2e: 64 passed). Paired sweep `measure.yml` 51034079481 (b1aea17ab) against base 50994704603: **pass**, 0 of 80 timelines moved (the script's fortresses keep no grazers in a pasture, as at T-1355). Goldens unchanged.

## Decision

- **Not the snow.** T-1383's change did not move this: master with it starves the same two sheep the same days. The snow in Y1 winter is a winter's (−3 °C days), which T-1383 keeps.
- **A rule, not one timeline.** 08 § *Resting* judged in and out by the tile the grazer stood on, so any walk over the pasture's edge whose two ends are on different sides turned back at the edge: a pasture with gaps (non-grass or unwalkable tiles left out, a shape the player draws round trees), or a held-out grazer whose way to grass outside crosses the pasture. No second seed needed: the save shows the livelock, and a unit test builds it on the flat map.
- **The fix**: in and out go by where the grazer is going: its walk's target while it walks, else its tile (`pastureSide` in tame.ts, used by the brain's `outside` and by 08's `leftToRest`). A held-out grazer walking across its resting pasture eats none of the pasture's grass on the way (it passes over it, as the rule meant). Chosen over a saved "held out" flag on `Tame` (a save-format change for the same effect) and over a margin about the pasture (it still turns back at a wider gap).

## Results

Probe (`t1336_food_probe`, three-years-p0-3; herd at each season's end; starved deaths over three years):

| Run | Y1 | Y2 | Y3 | Starved |
|---|---|---|---|---|
| T-1355 50266254987 | 4 4 4 4 | 4 4 4 4 | 4 4 4 4 | 0 |
| master 3b25c35af, 50423801658 | 4 4 4 4 | 2 2 2 4 | 4 4 4 4 | 2 (both sheep, Y2 spring) |
| master 99ba9d0ca (T-1383's snow), 51019327129 | 4 4 4 4 | 2 2 4 4 | 4 4 4 4 | 2 (both sheep, day 126) |
| this change, 51031061140 | 4 4 4 4 | 4 4 4 4 | 4 4 4 4 | 0 |

With the change the herd spends Y2's spring out of its resting pasture (grazing about the wagon by day, in the hall at night, condition 24 to 50) while the pasture grows back from 12 grass on day 110 to 120 on day 128, as *Resting* meant. Both sheep live the three years. The pasture's season-end grass is no longer comparable with T-1355's (the timeline moves from Y1 summer on).

The probe gained three switches for this work (left in, as tooling): `PROBE_TRACE=<from>-<to>` (a line a day: weather, the pasture's and the wagon's grass, each grazer), `PROBE_HOURS=<from>-<to>` (a line an hour: each grazer's tile, walk, and the pasture's rest mark) and `PROBE_SAVE=<day>` (a save to look at locally). The traces read only; the traced timeline equals the untraced one.
