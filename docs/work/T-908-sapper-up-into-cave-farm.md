# T-908 — A sapper cuts a stair up into a cave farm's floor from the soil below

**Source:** [T-903's work file](../archive/tasks/T-903-sapper-down-into-drift.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47652568306 at `e1bece39`) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-903 paves the floor of every dug tile in front of the second line whose tile above is natural soil, so a sapper can no longer cut down into a drift. It skips tiles with a building or a zone, and farm plots are zones. On the change's probe the sappers of days 394 and 560 cut a stair up into cave-farm floors from the soil below instead. The rockgnaw also digs through ore, which the soil lining does not cover.

## What to do

- Trace the two tunnels on the probe (the six-year probe's `T893_WATCH` and `T827_TRACE` flags), and find where they started and which farm tiles they broke into.
- Have the three-year script answer as a player would: line or pave below the cave farm (a farm plot needs soil or a muddied floor, so paving it is not the answer), or place the cave farm behind the second line. Say which and why, with its cost.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
