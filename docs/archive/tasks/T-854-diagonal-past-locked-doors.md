# T-854 — A walker steps diagonally between two locked doors

**Closed:** 2026-12-01, in 0978425e.

**Source:** T-835 (the six-year trace of `playtest-1126-p2` at peril 3, § Trace in [T-835](T-835-siege-wipes-the-script.md)) · **Size:** S (a rule call, then a pathing rule and its test) · **Needs:** — · **Status:** open

## Why

22 § Movement allows a diagonal step "only if both orthogonally adjacent tiles are not `wall`, `tree`, `boulder` or `fortification`". A door is none of these, locked or not. So where two doors stand at right angles, as the three-year script's second line does (a door on each of the four ways out of the stair's foot), a walker on the foot steps diagonally to the dug tile between them, past both locked doors.

In the six-year trace a siege of 32 came down the shaft to the stair's foot in Year 5 and killed 64 dwarves in the halls behind four locked doors of the second line: the foot's south-east corner was floor. At peril 2 the same seed's siege of Year 5 came in by the north-east corner. T-835 teaches the script to wall the four corners, as a player who sees it would. A player who does not see it has an airlock that leaks, and nothing in the game says so.

## What to do

- Decide whether a door counts as solid for a diagonal step beside it: every door, a closed or locked one, or none (the present rule).
- If it changes, it is 22's movement rule and its path labels (a locked door already splits the labels it blocks); check the defence fortress and the airlock patterns of 19, and run the sweep paired with its base.

## Decisions made in the work

- **A door counts as solid beside a diagonal for exactly the movers it blocks** (the orchestrator's call, 2026-11-30, widened by one step). The orchestrator decided that a locked door counts, as a wall or a fortification does, and an unlocked door, open or closed, does not, "since anyone may pass it anyway". The code argues for one step further: an unlocked door does not let anyone pass. 14's `blocksMovementAt` stops `wild` and `large` movers, hostiles without `opensDoors` (trollkin, trolls) and pets at a `no_pets` door at an unlocked door too. Under the locked-only line a trollkin, stopped by both unlocked doors of a second line, still stepped between them. So `TileGraph.cornerBlocksFor(i, cls, mover)` is: a solid kind, or a built door that `blocksMovementAt` the mover. For a dwarf (and every mover that opens doors) this is the orchestrator's line exactly: only a locked door. The connectivity labels ask with no mover, and see a locked door, and every door for `large`, which a door always stops. An A* mover's edges are a subset of the labels' edges, so the labels never split what a mover can walk.
- **Every door, open or closed, was rejected.** A dwarf walks through an unlocked door anyway, so refusing the diagonal beside it only lengthens routes by a step at every doorway corner.
- **The movement helper checks the corner too.** Before, a step was refused only when the tile stepped onto had become impassable. A path found while the doors stood open crossed the corner after they locked, which is the leak the trace found. A diagonal step whose corner now blocks the mover is `blocked`, and the brain asks again.
- **The path cache records the corner chunks of each diagonal.** Where four chunks meet, a diagonal's corner tile lies in a chunk the route does not enter. A door locked there dirtied a chunk the cached route did not list: the route was served again and stopped at the corner each time, until `REPATH_LIMIT`.
- **Labels refresh needs no new code.** Locking a door dirties its chunk (14). The incremental relabel recomputes every edge leaving a tile within one tile of a dirty chunk, and a diagonal's corner lies within one tile of its source. The unit test locks two doors in two chunks around a corner in a third and compares the labels with a full rebuild.
- **The three-year script still walls the foot's corners** (T-835). The walls are harmless, a player who has seen the corner builds them, and taking them out would change the script's timeline for no gain.
