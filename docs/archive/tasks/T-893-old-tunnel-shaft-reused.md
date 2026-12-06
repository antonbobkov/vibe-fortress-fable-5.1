# T-893 — A walled tunnel's open shaft lets the next sapper start two levels down

**Closed:** 2026-12-05, in 1b7cdb26.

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

## What the trace found

- **Where a tunnel starts.** A digger plans from its party's loiter tile, the nearest tile it can reach to the hearth, over ground of its party's region on the loiter tile's level, and goes within `SAPPER_DEPTH` (2) levels of that level (18 § Siege breakers, diggers; `planTunnel`). A walled tunnel's stairs from the open ground stay in the outside's walker region, so their foot, two levels down and nearer the hearth than any tile on the ground, becomes the loiter tile: day 324's sapper started there, at the foot of day 273's tunnel (all stairs, walled beside its mouth by T-884's rule), and its reach ran to four levels under the surface, where the soil lining (two levels) never looks.
- **No rule did other than it says.** The plan, the loiter tile and the depth are 18's; the gap is the script's.

## Decisions made in the work

- **Fill the stair in.** Once the alert is Calm and no threat party is on the map (as for walling a tunnel), the script channels out the down stair on the ground at the top of each tunnel's stairs and lays a built floor over the hole (a `floor` goes on open ground over a stair, 14 § Constructions). The stairs below are left, cut off from the ground: a pocket a walker cannot reach. The built floor also stops a stair being cut there again (a stair is cut only from a natural floor). A wall cannot go on a stair, and a hatch would need an item and a lever; a channel and a floor are a miner's and a builder's ordinary work.
- **And the lining follows the ground, too.** The first probe of the fill alone (run 47479638073, below) showed the second way down: on `three-years-p4-1` the ground north of the gate lies a level lower (relief 1), and the tunnels of days 479, 603 and 630 started there, on open ground at −1, and came in three levels down, into the drifts off the shaft. So the lining's levels run from the one under the gate down to `SAPPER_DEPTH` below the lowest open ground (under the sky, in the region of the tiles outside the gate's doors) within `SAPPER_START_RADIUS` of the gate's stair, above the halls; on flat ground that is the two levels it was. The paving goes with it: the ground over a dug tile is open ground at the gate's level or lower. The pocket under a filled stair is not open ground (the floor over it is a roof), and a stair under a channelled hole is not in the outside's region, so neither deepens the lining. Left as it is: a stair cut down from a dug soil tile into a drift's floor two levels under the soil (day 630's way in); stopping it would pave every drift under soil, a larger cost the sweep has not been asked to carry.
- **The top is found from the terrain and the route.** A route planned again from inside an old tunnel (as day 324's was, from the old foot) does not hold the old stairs' top, so from each stair on a route (not its end, the fortress's tile) the script climbs the stairs to the topmost and fills it when that is a natural down stair open to the sky. And a route that starts on open ground has its own first stair cut down on that level filled, open to the sky or not: the rebased probe (run 47484612703) showed a tunnel of day 371 dug level from the hollow north of the gate (open ground a level down) one tile into the soil and cut down there, its top under the ground's soil. Left open, that stair joined the outside to the pocket of day 324's filled stairs beside it, and day 486's sapper started from the old foot two levels down again. A filled top is one with no building on it; the gate's own stair column is never one.
- **A top under the soil is walled up, not floored.** The next probe (run 47500576923) showed the floor laid in a channelled top under the soil, on the hollow's level, was walkable from the hollow beside it and stood next to day 324's stairs (filled at the top): it joined them to the outside again, and day 417's sapper started from their foot two levels down. A top open to the sky is floored (a wall on the ground would stand in the way at the gate); one under the soil gets a built wall, solid as the soil it was cut from.
- **A lining wall that comes down is put back.** The probe on `04a781ae` (run 47543043556) and its tile watch (run 47572154803, `T893_WATCH`) showed the filled stairs reached another way. On day 349 a tunnel from the hollow north of the gate cut its stair beside day 293's filled stairs and joined them to the outside for that raid; within the hour after the raid's charge blew the north gate door (tick 419,034), the lining's walls at (1, −3, −1), (2, −3, −1) and (3, −3, −1) came down, as a wall taken down leaves them: floors of what lay under them (soil, and the stone of a built wall) and open air over a floor. That joined the old stairs to the coal drift, and the sappers of days 396 and 485 dug from the hollow one or two tiles into them. The lining asked that a dug tile it walls be a floor of soil, so the open tile and the stone floor were never walled again. Now the lining's own dug tiles are walled whenever they are a floor or open, of any material. The two floors were still not walled in that run, for another reason (the drift beside them lay under the blown-open gate ground, open to the sky, where the lining's search stops): a follow-up ([T-904](../../work/T-904-lining-broken-under-blast.md)).
- **Heard tunnels too.** A tunnel heard and not through (day 399's, which started from the same old foot, was heard close and stopped) leaves its stairs as well, so its route is kept at `TunnelHeard` and `TunnelClose` and its stairs are filled in the same way.

## Measurements

Six-year probe, `three-years-p4-1` at peril 4, breakers on (deaths / living at each year's end; `T890_ECHO`, `T890_BREAKDUMP`):

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
|---|---|---|---|---|---|---|---|
| The trace (47409983706) | master `2292de52` | 0 / 14 | 7 / 38 | 7 / 55 | 27 / 58 | 8 / 68 | 3 / 78 |
| 47479638073 | fill only, on `4be6f6c4` | 0 / 14 | 7 / 38 | 5 / 56 | 12 / 74 | 5 / 78 | 2 / 79 |
| 47484630371 | base `3fbed622` (T-889, T-892 in) | 0 / 14 | 16 / 27 | 14 / 29 | 2 / 67 | 11 / 68 | 19 / 67 |
| 47484612703 | fill and lining depth, on `3fbed622` | 0 / 14 | 14 / 29 | 3 / 36 | 21 / 44 | 19 / 55 | 3 / 77 |
| 47500576923 | and roofed tops, `15bce3c7` on `3fbed622` | 0 / 14 | 14 / 29 | 3 / 36 | 10 / 55 | 0 / 80 | 14 / 72 |
| 47543046482 | base `04a781ae` (T-891, T-895 in) | 0 / 14 | 13 / 28 | 5 / 39 | 18 / 50 | 7 / 73 | 9 / 75 |
| 47543043556 | roofed tops walled, `01db24f1` on `04a781ae` | 0 / 14 | 15 / 26 | 5 / 27 | 7 / 55 | 3 / 78 | 21 / 64 |
| 47592130724 | final, `f8eaee4b` on `04a781ae` (and 47558462458 at `54a9108e`, the same code) | 0 / 14 | 15 / 26 | 5 / 27 | 5 / 57 | 1 / 74 | 39 / 57 |

- On the base `3fbed622` the gap is as the trace found it: the sappers of days 466 and 532 started from the foot of day 250's walled tunnel (all stairs), two levels down, and cut down into ore drifts three levels down.
- With the fill (run 47479638073) every walled tunnel's top was channelled and floored within one to seven days of the walling; no tunnel started from an old foot until the hollow north of the gate opened the roofed way (above).
- The Year-2 difference between the base and the change (16 against 14 dead) is before any sapper: the lining's depth reaches a third level from day 197 (the hollow), which parts the timeline. Run 47484612703's Year 4 is an ambush of day 411 (14 dead, sprung below), not a tunnel.
- Paired sweep at `15bce3c7` (47500567988) against `t893-base` at `3fbed622` (47484542464): **pass**, deaths +5 (± 8.73, 0.57 noises), living −2.75 (± 10.33), 7 seed-shifts rose and 7 fell; 19 of 80 timelines moved (17 of 24 at peril 4). Its largest mover, `p4-2` at shift 50 (+32), failed its T-176 invariants with T-895's walled-off hospital chest (`container.no-work-tile` at 60708), fixed on master by T-895 since. Defence (47500570345), instrument (47500572652) and CI (47500574978) passed at that commit. Master then moved to `04a781ae` (T-891, T-895, both in the same script), so the final measurements below are on that base.

**Final, at `f8eaee4b` on `t893-base` at master `04a781ae`:**

- **Paired sweep** 47592121015 against base 47543040543: **pass**. Deaths 144 → 154.25, **+10.25** (± 10.63, 0.96 noises); living 1077.75 → 1070.5, **−7.25** (± 11.17, −0.65 noises); deaths rose in 8 seed-shifts and fell in 8 (0 noises); 21 of 80 timelines moved (20 of 24 at peril 4, 1 at peril 2 with no death moved, none at peril 0). Largest movers: `p4-6` shift 0 (+31), `p4-3` shift 100 (+22), `p4-5` shift 150 (+9); `p4-1` falls at shifts 50, 0 and 100 (−9, −8, −6). Nothing at 1.5 noises, so no trace is owed.
- **Defence**, 8 seeds (47592123591): pass, 6.88 of 8 raids turned back, 6.63 of 8 with a soldier who killed.
- **Instrument** (47592126018): pass, pooled median 13, worst 8.5, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (47592128260): pass, e2e 47 passed.
- **Six-year probe** (47592130724, above): against the trace's figures (0 / 14, 7 / 38, 7 / 55, 27 / 58, 8 / 68, 3 / 78) and the base's on `04a781ae` (0 / 14, 13 / 28, 5 / 39, 18 / 50, 7 / 73, 9 / 75): 0 / 14, 15 / 26, 5 / 27, 5 / 57, 1 / 74, 39 / 57. No sapper starts from an old tunnel's foot any more (the base's of days 290 and 348 did, into ore drifts three levels down): every top was filled within two days of the tunnel's walling. Most of Year 6's deaths came with two raids whose sappers came in by the ways left, both follow-ups: on day 569 a tunnel came down two levels from the hollow's open ground into an ore drift's floor three levels under the gate (the raid of days 564 to 570: 18 dead), and on day 653 one dug from the hollow into day 250's filled stairs, joined to the drift since the lining's walls beside them came down in Year 4 (15 dead that day). Why the hollow's ground over that drift was not paved is for the first follow-up's trace.
- Master moved on to `2e141b81` (T-894, T-896) after the base was cut; this branch merges into it with conflicts only in `docs/process/testing-strategy.md` (the three-year script's paragraph) and the probe's flag list in `test/perf/t827_six_year_probe.test.ts`; the script merges clean.

## Follow-ups

- [A sapper cuts down from the soil into a drift's floor, past the lining](../../work/T-903-sapper-down-into-drift.md).
- [A blast opens the gate's ground and the lining stops walling under it](../../work/T-904-lining-broken-under-blast.md).
