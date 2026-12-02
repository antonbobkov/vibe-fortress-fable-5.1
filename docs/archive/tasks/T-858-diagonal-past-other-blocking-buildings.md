# T-858 — A walker steps diagonally past a raised drawbridge or a closed floodgate

**Closed:** 2026-12-02, in 7ab61302, d9b451f7, 47c84c02.

**Source:** T-854 (the rule for doors beside a diagonal) · **Size:** S (a rule call, the corner test, the paired sweep) · **Needs:** — · **Status:** open

## Why

Since T-854 a diagonal step is refused beside a `wall`, `tree`, `boulder`, `fortification` or a built door that blocks the mover (22 § Edges). A raised drawbridge, a closed floodgate and an `impassable` building (a statue, a cage, an occupied coffin) block every mover on their own tiles through `blocksMovementAt` (14), but a diagonal beside them is still allowed. Where such a building closes a way and a corner beside it is dug, a walker steps round it, as it stepped between two locked doors before T-854: a raised bridge set in a doorway, or a floodgate shutting a drowning chamber, leaks at a dug corner.

Two smaller places reason about corners on their own: the designation reach of 24 (`batchReach`, `src/ui/panels/designate.ts`, `blocksCorner`) counts only the four solid kinds, so a locked door at a corner is not seen there; `src/ui/seal-check.ts` reads 22's edges and is already right.

## What to do

- Decide whether a building that blocks every mover on its tile counts as a corner for a diagonal: likely yes for a raised drawbridge and a closed floodgate (they are walls while shut); a statue or a cage is a matter of taste.
- If so, widen `TileGraph.cornerBlocksFor` (`src/core/pathfinding.ts`) and 22 § Edges, and the corner reach of `batchReach`; check 19's gate and drowning chamber, and run the sweep paired with its base.

## Decisions made in the work

- **Every building that blocks the mover on its own tile counts as a corner** (the orchestrator's leaning, adopted): `TileGraph.cornerBlocksFor(i, cls, mover)` is a solid kind or `blocksMovementAt(i, cls, mover)`. So a raised drawbridge, a closed floodgate, an impassable building (a statue, a cage, a cabinet, a chest, a lantern, a coffin) and a workshop's impassable tile (a forge's corners) stop a diagonal beside them for everyone, and a door for the movers it stops, as before. One rule: what a mover may not stand on, it may not cut past. 24's seal check already took a placed blocker as a corner. A lowered bridge and an open floodgate are floor.
- **Statues and furniture were not left out.** A statue or a cage set in a doorway is a wall to a walker; drawing the line at "walls while shut" would leave a second, less obvious exception. The cost is a diagonal beside furniture lengthened to two steps, and a tile reachable only diagonally between two pieces of furniture is shut; a tomb fills side to side (14 § Tombs), so it never shuts one, and the seal check warns of a placement that would.
- **The labels need no new code:** raising, closing, building and removing each dirty the building's chunks (14), and the relabel recomputes the diagonals within one tile of them.
- **The designation reach of 24 reads 22's rule**: `batchReach` takes `cornerBlocks` from its probe, `pathing.cornerBlocks(i, 'walker')` (a new reader method, 22 § Interfaces), for every tile its batch does not change, so a box behind locked doors at a dug corner is out of reach. A worked tile's corner is its new kind's.
