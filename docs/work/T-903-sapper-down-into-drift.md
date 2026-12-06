# T-903 — A sapper cuts down from the soil into a drift's floor, past the lining

**Source:** [T-893's work file](../archive/tasks/T-893-old-tunnel-shaft-reused.md), the six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47484612703, master `3fbed622` with T-893's first two commits) · **Size:** M · **Needs:** — · **Status:** open

## Why

The soil lining (`keepSoilLined` in `test/scenarios/three_years_fortress.ts`) digs and walls the soil beside each dug tile in front of the second line on its levels, and paves the open ground over a dug tile one level down, or two with soil between. It does not stop a tunnel that digs level through the soil on one level and then cuts a stair down into the floor of a drift on the level below (a stair is cut into a natural floor; 18 § Siege breakers, diggers). On `three-years-p4-1` the tunnel of day 371 went so: from the open ground a level down north of the gate, one tile into the soil at (3, −5, −1), down through the soil at (3, −5, −2), and down into an ore drift's floor at (3, −5, −3), three levels under the gate. The base's tunnels of days 466 and 532 (run 47484630371) came down into drifts the same way, from the foot of an old tunnel's stairs. On T-893's final probe (run 47592130724) the tunnel of day 569 came down two levels from the hollow's open ground at (2, −6, −1) into an ore drift's floor at (2, −6, −3), which the lining's paving of the ground over a drift two levels down with soil between should have stopped: find whether the paving was placed and built, or the drift dug after.

## What to do

- Have the script answer as a player would: pave the floor of a dug tile in front of the line whose tile above is soil (a paved floor stops a stair cut down into it), or dig and wall the soil above it, on the lining's levels; say which and why, with the cost in blocks and work.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
