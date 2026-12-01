# T-857 — The path cache hands one mover's route to another

**Source:** T-854 (read while adding the corner chunks to the cache's chunk set) · **Size:** S (a key or a guard, a test, the paired sweep) · **Needs:** — · **Status:** open

## Why

22 § Path cache keys a route by `(fromChunk, toTile, class)`. The mover is not in the key, and `Pathfinder.cacheStore` and `cacheLookup` (`src/core/pathfinding.ts`) check only the fuse zone. But passability and cost depend on the mover: a door stops a trollkin, a wild beast or a pet at a `no_pets` door and not a dwarf (14 § Doors and hatches); the forbidden set and `restricted` apply to the fortress only; and since T-854 a door beside a diagonal stops only the movers it blocks.

So a route a dwarf found through an unlocked door can be handed to a trollkin asking from the same chunk for the same tile, and a route a wild animal found through a forbidden tile to a dwarf. The movement helper then stops the mover at the door, the forbidden tile or the corner (`blocked`), the brain asks again, and the cache hands it the same route, until `REPATH_LIMIT`. Not yet seen in a trace; found by reading.

## What to do

- Confirm it with a unit test: a fortress mover's cached route through a door, then a request by a mover the door stops, from the same chunk to the same tile.
- Then key the cache by the mover's passability (for example the faction group and the `opensDoors` and `tame` flags), or store and serve only the fortress's routes, which are the repeated ones 22 names (workshop and stockpile, bed and hall). Fold the choice into 22 § Path cache, and run the sweep paired with its base.
