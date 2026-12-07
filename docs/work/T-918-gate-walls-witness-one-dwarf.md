# T-918 — T-156's gate walls witness fails a fortress fallen to one dwarf

**Source:** [T-909's work file](../archive/tasks/T-909-depot-goods-no-room.md), its change sweep 47715244444, job `sweep (p4-3, 0)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On T-909's change, `three-years-p4-3` at shift 0 lost 19 dwarves (a raid on day 153, an ambush on day 156, two killed on day 317) and ended Year 3 with one dwarf living. Its sweep job failed `fortressWitnesses`' `gate walls built`: a wall of the gate stood unbuilt at the end, longer than `GATE_WALL_REBUILD_TICKS` after it was lost. The witness asks it of every fortress with a living dwarf (`y3Pop > 0`), while the rooms witness asks its rooms only of a fortress of `ROOMS_WITNESS_POPULATION` adults. A fortress of one has no hands to rebuild a wall, so the job fails for a collapse that the sweep's figures already count, and the sweep run shows red.

## What to do

- Decide what the gate witness asks of a fortress too small to work (excuse it below a population, as the rooms witness does, or keep it and accept the red job), and record it in testing-strategy.md § The long scenarios.
