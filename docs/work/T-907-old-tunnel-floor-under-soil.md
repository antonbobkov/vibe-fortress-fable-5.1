# T-907 — A walled tunnel's floor under the soil stays the outside's, and a stair cut from it is never filled

**Source:** [T-903's work file](../archive/tasks/T-903-sapper-down-into-drift.md), T-893's final six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47592130724) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` the tunnel of day 485 went from the hollow north of the gate (open ground a level down, at (3, −6, −1) relative to the gate's stair) west and south through the soil, (2, −6, −1), (2, −5, −1), into an old stair at (2, −4, −1). `keepTunnelsWalled` walled it on day 488 at its floor nearest the fortress, (2, −5, −1), so (2, −6, −1) stayed a dug floor of the outside's walker region, under the ground's soil (not under the sky). Two later sappers started there:

- Day 569's cut its stair down from it, through the soil, into an ore drift's floor at (2, −6, −3) (18 dead). T-903 paves the floor of each dug tile in front of the line under soil, which stops that stair.
- Its stair's top (2, −6, −1) was never filled: `shaftTops` keeps a route's top when it is a down stair open to the sky, or the first stair cut on the start's level when the route starts under the sky; this route started on the roofed floor. Day 653's sapper started from that top and dug west and south through the soil into the old stairs at (2, −4, −1), joined to the drift since the lining's walls beside them came down (T-904; 15 dead that day).

So an old tunnel's dug floors under the soil leave a party a start inside the soil, and a stair cut from one leaves its foot (here the drift tile, walled off beside its mouth on day 573) in the outside's region, deeper than the lining's reach is planned from.

## What to do

- When the script walls a tunnel, also wall up its dug floors under the soil in front of the wall (or, as T-893 fills a top, every dug tile of the route that is the outside's and roofed), so no party stands in the soil.
- Have `shaftTops` keep the top of a route's first stair cut down whatever its start lies under, when the start is the outside's region.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
