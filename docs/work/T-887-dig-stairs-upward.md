# T-887 — A miner cannot carve stairs upward through rock

**Source:** [T-885's work file](../archive/tasks/T-885-blasted-stair.md), its cause · **Size:** M · **Needs:** — · **Status:** open

## Why

03 § Digging as a job lets a miner carve a stair standing beside it on its level, or, for up and up/down stairs, on the down or up/down stair directly above it (D-058). Nothing lets a miner stand on the stair *below* and carve upward. So a fortress whose way up is cut, with rock all round and above it, cannot dig a new way up: an up stair cut into the floor leads into rock that no stand tile reaches, and a ramp needs open air above it. T-885 gave the blasted stair shaft a way back (a stair on an open tile over a stair is built from the stair under it), but a cut anywhere else, or a fortress that wants a second way up from its halls, still has none from below.

## What to do

- Decide whether an up/down or down stair designated on a natural `wall` directly over an up or up/down stair may be carved by a miner standing on that stair (the terrain producer's `extraStandTiles`), so a stairwell can be dug from the bottom up as it is from the top down.
- Weigh its reach: a stairwell dug top-down never has a stair below the tile being carved, so its miners should not move; check with a paired sweep.
- Record the decision in 03 § Digging as a job and `jobs.md`, with a unit test.
