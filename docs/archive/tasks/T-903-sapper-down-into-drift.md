# T-903 — A sapper cuts down from the soil into a drift's floor, past the lining

**Closed:** 2026-12-06, in bc14ee1a.

**Source:** [T-893's work file](T-893-old-tunnel-shaft-reused.md), the six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47484612703, master `3fbed622` with T-893's first two commits) · **Size:** M · **Needs:** — · **Status:** open

## Why

The soil lining (`keepSoilLined` in `test/scenarios/three_years_fortress.ts`) digs and walls the soil beside each dug tile in front of the second line on its levels, and paves the open ground over a dug tile one level down, or two with soil between. It does not stop a tunnel that digs level through the soil on one level and then cuts a stair down into the floor of a drift on the level below (a stair is cut into a natural floor; 18 § Siege breakers, diggers). On `three-years-p4-1` the tunnel of day 371 went so: from the open ground a level down north of the gate, one tile into the soil at (3, −5, −1), down through the soil at (3, −5, −2), and down into an ore drift's floor at (3, −5, −3), three levels under the gate. The base's tunnels of days 466 and 532 (run 47484630371) came down into drifts the same way, from the foot of an old tunnel's stairs. On T-893's final probe (run 47592130724) the tunnel of day 569 came down two levels from the hollow's open ground at (2, −6, −1) into an ore drift's floor at (2, −6, −3), which the lining's paving of the ground over a drift two levels down with soil between should have stopped: find whether the paving was placed and built, or the drift dug after.

## What to do

- Have the script answer as a player would: pave the floor of a dug tile in front of the line whose tile above is soil (a paved floor stops a stair cut down into it), or dig and wall the soil above it, on the lining's levels; say which and why, with the cost in blocks and work.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## What the trace found

- **The paving was never placed, and could not have been: the tile was not open ground.** T-893's final probe (run 47592130724, `T890_ECHO` and `T890_BREAKDUMP`) already holds the answer. Its tunnel of day 485 went from the hollow's ramp at (3, −6, −1) west and south through the soil, digging (2, −6, −1) and (2, −5, −1), into the old stairs at (2, −4, −1); `keepTunnelsWalled` walled it on day 488 at (2, −5, −1), its floor nearest the fortress. (2, −6, −1) stayed a dug floor of the outside's walker region, with the ground's floor over it at (2, −6, 0): not under the sky, so not the "open ground" that the paving over a drift two levels down looks at (the gate's level, or `Outdoor` lower down). Day 569's sapper cut its stair down from there, through the soil at (2, −6, −2), into the ore drift's floor at (2, −6, −3). The drift was already dug: the dump of day 485 shows it a natural floor, with soil above it and the natural floor of (2, −6, −1) over that.
- **The same way in without an old tunnel.** Day 349's tunnel in that run (and day 371's in run 47484612703) dug one soil tile level from the hollow, (3, −5, −1), and cut down from it into a drift two levels below. A stair goes down from a dug tile whatever lies under it and into a natural floor only (18 § Siege breakers, diggers; `planTunnel`), so paving the open ground can never stop this: the sapper's start in the soil is a tile it digs itself.
- **No rule did other than it says.** The gap is the script's.
- **A second gap, in the first measurement.** With drift floors paved (run 47615296438), p4-1's sappers of days 394, 560 and 571 broke into the old stairs of days 247 and 325 instead. Those stairs were joined to the cave farm through the lining tile (2, −3, −1), whose wall had come down (in the base too, by day 403) and was never walled again: its only dug neighbour on its level was the farm tile (2, −2, −1) that day 247's tunnel broke into. The lining's search of dug tiles stops at every tile of a tunnel's route, that one included, so the lining tile was beside nothing it found. That is not T-904's cause (a blast opening the gate ground), so T-904 stays open.

## Decisions made in the work

- **Pave the drift's floor, not the soil above it.** The lining now paves the floor of every dug tile in front of the line, on its levels, whose tile above is natural soil (a floor with no building or zone on it, not the gallery's). A paved floor stops a stair being cut down into it, or up into it, and a sapper digs soil only. Digging and walling the soil above was the other way, and it is worse. A miner reaches the soil over a drift only from its own level, where there is usually no dug tile, so it would mean stairs up from the drift. Every tile dug there would be a new dug tile on that level, whose soil neighbours the lining must then line in turn. And a wall built over a drift takes a block and more work than a floor. Cost on p4-1 (run 47652568306): 113 floors placed over six years (69 by the end of Year 3, 29 of them the day the lining starts), so 113 blocks and 113 × 60 = 6,780 ticks of construction, about 5.7 builder-days in six years. The older paving of the ground over a drift two levels down is kept, though it is now mostly redundant, so that the change stays small.
- **A tunnel's broken-into tile is the fortress's.** The lining's search treats every tile of a sapper's route as its edge, except the route's last tile, the fortress tile the tunnel broke into. A lining tile beside that tile is then walled again when its wall comes down. Without this, paving the drifts only moved p4-1's sappers onto the old stairs beside such a lining tile.
- **Left for a follow-up: an old tunnel's floor under the soil.** The tile day 569's sapper started from was a walled tunnel's leftover dug floor, still the outside's region, and the top of a stair cut from it is never filled, because `shaftTops` keeps only tops under the sky or routes that start under the sky. That is the tunnel walling and filling, not the lining, so it is filed separately ([T-907](../../work/T-907-old-tunnel-floor-under-soil.md)).

## Measurements

Six-year probe, `three-years-p4-1` at peril 4, breakers on (`T890_ECHO`, `T890_BREAKDUMP`), deaths / living at each year's end:

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Deaths |
|---|---|---|---|---|---|---|---|---|
| 47615294361 | base `t903-base`, master `4cfdad41` | 0 / 14 | 6 / 36 | 14 / 47 | 4 / 77 | 10 / 73 | 7 / 77 | 41 |
| 47615296438 | drift floors paved, `fb88ee8b` | 0 / 14 | 7 / 35 | 7 / 52 | 17 / 73 | 10 / 74 | 14 / 74 | 55 |
| 47652568306 | and the broken-into tile searched, `e1bece39` | 0 / 14 | 7 / 35 | 7 / 52 | 17 / 69 | 4 / 78 | 31 / 56 | 66 |

- On the base, two sappers came down into ore drifts in T-903's way: day 393 (from (3, −5, −1), dug from the hollow) and day 560 (from day 511's leftover floor at (2, −6, −1), as day 569 did in T-893's run). With the change no tunnel enters a drift from above. On `e1bece39` the sappers came in by cutting a stair up into a cave-farm floor from the soil below (days 394 and 560; a farm plot is a zone and is not paved) or into old tunnel stairs (days 448 and 511). A rockgnaw, which digs rock as well as soil, came in through ore on day 571, beyond what the lining does.
- The one seed is worse at the end, but its large losses are not tunnels. Of `e1bece39`'s 66 deaths, 10 are a siege's ambush that sprang in the halls on days 410 and 411, after the siege's ram broke the iron gate door on day 405. Another 20 are an ambush on day 602 that caught 15 dwarves outdoors, with no alert up. Both are T-897's area (the squad and the gate fight). Year 3 (7 against 14) and Year 5 (4 against 10) are better, and the timelines part from Year 2 on, once the paving's jobs start on day 198.
- **Paired sweep** 47652565348 (`e1bece39`) against base 47615292181 (`t903-base`): **pass**. Deaths 132.5 → 128.5, **−4** (± 3.79, −1.06 noises). Living 1055.5 → 1054.75, **−0.75** (± 5.26, −0.14 noises). Deaths rose in 4 seed-shifts and fell in 7 (−0.9 noises). 14 of 80 timelines moved: 13 of 24 at peril 4, 1 at peril 2, none at peril 0. The largest movers are `p4-6` at shift 100 (−12) and `p4-1` at shift 100 (−6); the largest rises are `p4-4` at shifts 150 and 0 and `p4-1` at shift 150 (+3 each). Nothing reaches 1.5 noises, so no trace is owed. The first commit alone (`fb88ee8b`, sweep 47615320804) gave −3.25 deaths (−0.87 noises) and 0 living.
- **Defence**, 8 seeds at 8 cadences (47652570732): pass. 7.13 of 8 raids turned back, and on 6.63 of 8 a soldier killed.
- **Instrument** (47652573151): pass. Median 13, worst 9.63, sum of the living 151.88, wildlife-free 9.38; no bound exceeded.
- **CI** (47652575524): pass, e2e 47 passed.
- **Unit test** `test/unit/t903-drift-floor.test.ts`. Its first case fails without the paving and its second without the broken-into tile being searched (both checked by reverting the line).
