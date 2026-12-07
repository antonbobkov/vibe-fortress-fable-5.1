# T-907 — A walled tunnel's floor under the soil stays the outside's, and a stair cut from it is never filled

**Closed:** 2026-12-06, in 11c931a2.

**Source:** [T-903's work file](T-903-sapper-down-into-drift.md), T-893's final six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47592130724) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` the tunnel of day 485 went from the hollow north of the gate (open ground a level down, at (3, −6, −1) relative to the gate's stair) west and south through the soil, (2, −6, −1), (2, −5, −1), into an old stair at (2, −4, −1). `keepTunnelsWalled` walled it on day 488 at its floor nearest the fortress, (2, −5, −1), so (2, −6, −1) stayed a dug floor of the outside's walker region, under the ground's soil (not under the sky). Two later sappers started there:

- Day 569's cut its stair down from it, through the soil, into an ore drift's floor at (2, −6, −3) (18 dead). T-903 paves the floor of each dug tile in front of the line under soil, which stops that stair.
- Its stair's top (2, −6, −1) was never filled: `shaftTops` keeps a route's top when it is a down stair open to the sky, or the first stair cut on the start's level when the route starts under the sky; this route started on the roofed floor. Day 653's sapper started from that top and dug west and south through the soil into the old stairs at (2, −4, −1), joined to the drift since the lining's walls beside them came down (T-904; 15 dead that day).

So an old tunnel's dug floors under the soil leave a party a start inside the soil, and a stair cut from one leaves its foot (here the drift tile, walled off beside its mouth on day 573) in the outside's region, deeper than the lining's reach is planned from.

## What to do

- When the script walls a tunnel, also wall up its dug floors under the soil in front of the wall (or, as T-893 fills a top, every dug tile of the route that is the outside's and roofed), so no party stands in the soil.
- Have `shaftTops` keep the top of a route's first stair cut down whatever its start lies under, when the start is the outside's region.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## What the trace found

- **No rule did other than it says.** A digger's route starts on the last tile of its party's ground and every tile after it, to the fortress's tile it ends on, is one it digs (`planTunnel`, 18 § Siege breakers, diggers). `keepTunnelsWalled` puts one wall on the route's floor nearest the fortress; the route's other floors stay open, and those under a roof are a start inside the soil, nearer the hearth than any tile on the ground. A tunnel heard and not through left all its dug floors so. The gap is the script's.
- **The same gap on this base.** The base's probe (run 47692076912, master `5667304e`) had two sappers start from such floors: day 568's from (1, −3, −2), a floor in front of day 493's wall, and day 634's from (3, −3, −2), a floor in front of day 324's wall (the raid of days 634 to 638: 13 dead).

## Decisions made in the work

- **Wall the floors, not the tops.** The script now walls every floor a tunnel dug under a roof (not open to the sky): those in front of a walled tunnel's wall, and those of a tunnel heard and not through (`leftoverFloors`, built in `keepShaftsFilled` once the alert is Calm and no party is on the map, and again if one comes down). A floor is the tunnel's when it is a natural floor on its route past its start and before its end, with no building or zone; a heard tunnel's route is its plan, dug in order, so its floors stop at the first tile not yet dug, and a tile the fortress dug later on the rest of the plan is left. A built wall is the soil the floor was dug from, and a sapper digs no built wall. Extending `shaftTops` to a route that starts under a roof was the other way, and is not done: it fills the top only after a second tunnel has started from the floor, and leaves the floor itself; with the floors walled, a route no longer starts on one. A floor open to the sky is ground like the rest and is left.
- **Cost.** On p4-1's six-year probe, 5 walls in six years (2 on day 325, 1 each on days 376, 430 and 479), 5 blocks and 5 builds; the paired sweep moved 1 of 80 timelines.
- **Left: a tunnel's stair beside a hollow.** The change's probe showed the next way in. Day 324's tunnel cut its stair down from the ground at (3, −5, 0) through (3, −5, −1), a tile of the hollow's level beside its ramp at (4, −5, −1). Its top was filled (T-893), but a walker steps onto the stair at (3, −5, −1) from the ramp beside it, so the foot (3, −5, −2) stayed the outside's, and the sappers of days 372, 427 and 478 started there (8 dead on those raids' days). A wall cannot go on a stair, so this wants the stair on the hollow's level filled as a top is; filed as a follow-up ([T-913](../../work/T-913-old-stair-beside-hollow.md)).

## Measurements

Six-year probe, `three-years-p4-1` at peril 4, breakers on (`T890_ECHO`, `T890_BREAKDUMP`, `T827_TRACE`), deaths / living at each year's end:

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Deaths |
|---|---|---|---|---|---|---|---|---|
| 47692076912 | base `t907-base`, master `5667304e` | 0 / 14 | 10 / 36 | 4 / 47 | 5 / 60 | 3 / 79 | 18 / 68 | 40 |
| 47692079500 | change `1fd31f35` | 0 / 14 | 10 / 36 | 4 / 47 | 11 / 54 | 2 / 64 | 1 / 80 | 28 |

- The timelines are equal to day 325, when the change walls day 324's tunnel's two floors in front of its wall. No sapper starts from a tunnel's floor after that; the base's of days 568 and 634 did. Most of the change's Year 4 is the stair beside the hollow (above): 7 of its 11 dead are on the raids of days 372 and 427.
- **Paired sweep** 47692074247 (`1fd31f35`) against base 47692047512 (`t907-base`): **pass**. 1 of 80 timelines moved (`p4-2` at shift 100, no death or living changed). Deaths 116.5 → 116.5, **0**; living 1094.25 → 1094.25, **0**; deaths rose in 0 seed-shifts and fell in 0.
- **Defence**, 8 seeds at 8 cadences (47692082393): pass. 7.13 of 8 raids turned back, and on 6.63 of 8 a soldier killed.
- **Instrument** (47692084890): pass. Median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (47692087706): pass.
- **Unit test** `test/unit/t907-old-tunnel-floor.test.ts`: both cases fail with the walling taken out (checked).
