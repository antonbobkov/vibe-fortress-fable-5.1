# T-NEW — A plant job stands blocked beside its farm plot on three-years-p4-4 (master)

**Source:** [T-876](T-876-shelter-fight-monsters.md) § Measurements (base sweep on master `1b113b34`, Measure run 47110983410, job `sweep (p4-4, 100)`; the change's run 47110988606 fails the same way) · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `1b113b34`, `three-years-p4-4` at shift 100 fails the T-176 invariants:

```
job.unreachable-anchor-beside (plant) from tick 354000: t354000: job 9369 plant blocked unreachable for 1900 ticks (failedWalk false, workTile at), target tile 71595
anchor 27,3,31 Open z=farm_plot pass=00 L0/k0; near 26,3,31 StairsUp pass=11 L138; near 28,3,31 Floor z=farm_plot pass=11 L138; near 27,2,31 Wall/C built
workers 9 (L138/k0x9), with a reachable stand 0
```

A `plant` job's anchor (27,3,31) is an `Open` tile of the farm plot with no passability (`pass=00`, label 0), so its `at` work tile is unreachable, though its neighbours are floor in the workers' region. The plot keeps a tile that is no longer floor, and a plant job is still made for it.

## What to do

- Replay `three-years-p4-4` at shift 100 on GitHub to tick 350061 (the job's creation) and log what the tile 27,3,31 was and how it became `Open` inside the zone.
- Fix the cause (a plot tile that is no longer floor should drop out of the zone or get no plant job), with a unit test; edit 07 or 11 if the rule changes.
