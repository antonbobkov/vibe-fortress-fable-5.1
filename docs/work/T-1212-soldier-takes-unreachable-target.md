# T-1212 — A soldier on duty takes a hostile it cannot reach as its target again and again, and stands where it first saw it

**Source:** [T-1205](../archive/tasks/T-1205-soldier-held-by-hostile-in-sight.md)'s unit test (`test/unit/dwarves/t1205-hostile-out-of-reach.test.ts`) · **Size:** S · **Needs:** the paired sweep (rule change) · **Status:** open

## Why

In T-1205's test a soldier stationed at (20, 20) walks back from a drink toward its post and stops at (14, 21), where a gloam archer on an island cut off by a trench comes within `PERCEPTION_RADIUS`: it takes the archer as its target there and stays, off its post, for as long as the archer lives. 16 § Squads' perception step (`src/systems/combat/squads.ts`) picks the nearest hostile in perception and line of sight with no test of whether the soldier can reach or strike it, and skips squad positioning while one is in perception; § Targeting drops a target that stays unreachable for `TARGET_LOSE_TICKS`, and the next tick's perception step takes it again. So a melee soldier under archers it cannot reach stands wherever it first saw them, not at its station, for a whole siege. T-1205 lets such a soldier leave for its wants past their hold marks and at its watch's end, but does not touch where 16 holds it between.

## What to do

Decide whether 16's perception step passes over a hostile the soldier cannot come at (16 § Threat detection's test with the soldier as the one coming, as 10 § Behavior selection step 5 now uses), so that the squad's positioning takes the soldier to its post, or whether a soldier should keep facing such a hostile. Include a unit test with a stationed melee soldier and an archer across a trench, both ways.
