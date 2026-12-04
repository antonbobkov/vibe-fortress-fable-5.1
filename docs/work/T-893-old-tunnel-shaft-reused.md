# T-893 — A walled tunnel's open shaft lets the next sapper start two levels down

**Source:** the peril-4 death trace of master `2292de52` (branch `t-p4-death-trace`, the six-year probe with `T890_ECHO`; runs 47409983706 and 47415336171) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` at peril 4, breakers on, the raid of day 324 (24 Gloam, picklock, sapper and powder) killed five dwarves in the gate's stair shaft, at (0, 0, −3), (0, 0, −4), (0, 0, −5) twice and the stair's foot. A three-year-script gap; no rule did other than it says.

- The tunnel did not start on the open ground. Its route was (2, −4, −2) → (2, −5, −2) → (2, −5, −3), relative to the gate's stair: it started at the foot of an earlier tunnel's stair column (2, −4) from the surface down two levels, which the dump of that day shows still open and in the outside's walker region, dug one tile of soil and cut a stair down into (2, −5, −3), a dug ore drift off the shaft three levels below the surface. The line locked at the break (T-884), but the shaft above the hall is in front of it and dwarves were on it.
- `keepTunnelsWalled` walls a tunnel at its floor tile nearest the fortress, or beside its mouth when it is all stairs (T-884), and leaves its shaft from the surface open. `keepSoilLined` lines the dug tiles on "the two levels below the surface (a tunnel keeps within two levels of where it starts)" and paves the ground over a dug tile two levels down. A tunnel that starts from an old shaft two levels down reaches the third and fourth levels, where the drifts off the shaft are not lined and nothing is paved over them.
- Day 399 the next raid's sapper started from the same old foot (2, −4, −2) again, toward (1, −4, −3); it was heard close and the dig ended before it broke through (its 17 deaths at the gate are a separate cause).

## What to do

- When the script walls a tunnel, close its shaft too, as a player would fill it: wall or pave the old stair column's top (its surface tile) and the stair tiles in the soil, so no later sapper stands two levels down without digging.
- Have the lining reach the level a tunnel can reach from any standing open tile outside, not a fixed two levels: the soil beside every dug tile in front of the line on a level within two of the deepest open outside tile (or simply every level down to the first level with no soil).
- Re-run the six-year probe `three-years-p4-1:4:1` and a paired sweep.
