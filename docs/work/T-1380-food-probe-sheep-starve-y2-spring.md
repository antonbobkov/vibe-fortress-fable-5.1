# T-1380 — The food probe loses its two sheep in Year 2's spring again, on master

**Source:** T-1371's food-probe check (branch `t-sand-herd`): `t1336_food_probe` on `three-years-p0-3`, master 3b25c35af (run 50423801658) and the branch (run 50413560259), byte-identical · **Size:** S to M · **Needs:** — · **Status:** open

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
