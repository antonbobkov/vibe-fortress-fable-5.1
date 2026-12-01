# T-858 — A walker steps diagonally past a raised drawbridge or a closed floodgate

**Source:** T-854 (the rule for doors beside a diagonal) · **Size:** S (a rule call, the corner test, the paired sweep) · **Needs:** — · **Status:** open

## Why

Since T-854 a diagonal step is refused beside a `wall`, `tree`, `boulder`, `fortification` or a built door that blocks the mover (22 § Edges). A raised drawbridge, a closed floodgate and an `impassable` building (a statue, a cage, an occupied coffin) block every mover on their own tiles through `blocksMovementAt` (14), but a diagonal beside them is still allowed. Where such a building closes a way and a corner beside it is dug, a walker steps round it, as it stepped between two locked doors before T-854: a raised bridge set in a doorway, or a floodgate shutting a drowning chamber, leaks at a dug corner.

Two smaller places reason about corners on their own: the designation reach of 24 (`batchReach`, `src/ui/panels/designate.ts`, `blocksCorner`) counts only the four solid kinds, so a locked door at a corner is not seen there; `src/ui/seal-check.ts` reads 22's edges and is already right.

## What to do

- Decide whether a building that blocks every mover on its tile counts as a corner for a diagonal: likely yes for a raised drawbridge and a closed floodgate (they are walls while shut); a statue or a cage is a matter of taste.
- If so, widen `TileGraph.cornerBlocksFor` (`src/core/pathfinding.ts`) and 22 § Edges, and the corner reach of `batchReach`; check 19's gate and drowning chamber, and run the sweep paired with its base.
