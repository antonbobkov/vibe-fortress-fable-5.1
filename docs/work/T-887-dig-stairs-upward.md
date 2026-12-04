# T-887 — A miner cannot carve stairs upward through rock

**Source:** [T-885's work file](../archive/tasks/T-885-blasted-stair.md), its cause · **Size:** M · **Needs:** — · **Status:** open

## Why

03 § Digging as a job lets a miner carve a stair standing beside it on its level, or, for up and up/down stairs, on the down or up/down stair directly above it (D-058). Nothing lets a miner stand on the stair *below* and carve upward. So a fortress whose way up is cut, with rock all round and above it, cannot dig a new way up: an up stair cut into the floor leads into rock that no stand tile reaches, and a ramp needs open air above it. T-885 gave the blasted stair shaft a way back (a stair on an open tile over a stair is built from the stair under it), but a cut anywhere else, or a fortress that wants a second way up from its halls, still has none from below.

## What to do

- Decide whether an up/down or down stair designated on a natural `wall` directly over an up or up/down stair may be carved by a miner standing on that stair (the terrain producer's `extraStandTiles`), so a stairwell can be dug from the bottom up as it is from the top down.
- Weigh its reach: a stairwell dug top-down never has a stair below the tile being carved, so its miners should not move; check with a paired sweep.
- Record the decision in 03 § Digging as a job and `jobs.md`, with a unit test.

## Decisions (the orchestrator and the agent, 2026-12-04)

- **A stairwell is carved from the bottom up as it is from the top down** (03 § Digging as a job; the terrain producer's `extraStandTiles`; `jobs.md`; 11 § stand tiles). A stair that leads down (`stairs_down` or `stairs_updown`) designated directly over a stair that leads up (`stairs_up` or `stairs_updown`) may also be carved by a miner standing on that stair below, reaching up, as D-058's miner on the stair above reaches down. Kept narrow: only the tile directly above a stair that leads up, and only for stairs that will meet it; up stairs lead nowhere down and are never carved from below.
- **Why down stairs too, and not only up/down stairs cut into a wall.** The orchestrator's decision named "a down or up/down stair on a natural wall", but 03's transitions cut down stairs only into a floor, so on a wall only the up/down half applies. That alone leaves the stairwell one level short: the level it breaks into has a floor there, and the stairs tool puts down stairs on a floor that must lead only down (24 § Input model), worked standing on the floor itself, which nobody below can reach. So down stairs, and up/down stairs cut into a floor or re-carved from a natural stair, take the stair below as well: the rule reads the tile below, not the tile's kind, and 03's precondition still decides what may be carved. A stairwell dug from the top never has a stair below the tile being carved, so its stand tiles are unchanged; one designated between two existing levels may now be worked from both ends.
- **The job board gives an `at` job its producer's extra stand tiles too** (it gave them only to `adjacent` jobs). Only 03's down stairs add any today: 14's extra tile is for a stair built on an open tile (always `adjacent`), and 17's and 25's are for entity-targeted `adjacent` jobs.
- **24's designation reach works the column the same way** (`batchReach`), so a bottom-up stairwell designated with the stairs tool is not reported out of reach.
