# T-868 — A haul into a container still walks to where the container lay after it moved

**Source:** [T-864](../archive/tasks/T-864-haul-unreachable-anchor.md)'s trace (`three-years-p2-5` shift 0) · **Size:** S · **Needs:** — · **Status:** open

## Why

A haul into an item container (a bin, a barrel) keeps, as its work tile, the tile the container lay on when the haul chose its slot. On `three-years-p2-5` at shift 0 the test player took the bin's tile out of its stockpile at t202,800. 13 then hauled the bin to another stockpile, but four hauls bound for it (4786, 4947, 4967, 5116) kept their reservations `c<bin>:<item>` and their work tile. On delivery, 13 leaves an item whose container has moved on the ground where it arrives (T-132, `deliver`), and the item is hauled again. Since T-864 a wall on that tile cancels such a haul. Without one, though, each haul is a wasted trip, and while it lasts it holds a reservation against a container that is somewhere else.

## What to do

- When a container leaves its stockpile, or moves (`placed` on 13's change listener), cancel the unclaimed hauls bound for it with `target_invalid` so their items find a slot again, or point them at the container's new tile if it is still on the same stockpile. Decide what happens to a claimed haul.
- Spec it in 13 § Stockpiles, and add a unit test.
- It may change timelines: run a paired sweep.
