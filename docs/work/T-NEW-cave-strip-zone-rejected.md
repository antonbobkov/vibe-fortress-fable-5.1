# T-NEW — The script's cave farm strip is rejected as `bad_zone_tiles` on three-years-p4-5 (master)

**Source:** T-868's base sweep on master `2aa750de`, run 46981843841, job `sweep (p4-5, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `2aa750de`, `three-years-p4-5` at shift 150 fails in the script, not in the game:

`tick 392400: CreateZone rejected (bad_zone_tiles): {"type":"CreateZone","zoneType":"farm_plot","tiles":[71551, … 71701]}` (30 tiles), from `checkCaveStrips` (test/scenarios/three_years_economy.ts, about line 2081), called from the fortress script's work orders.

`checkCaveStrips` filters each tile by `buildings.zoneTileQualifies('farm_plot', t)`, a floor and no zone, yet 14 rejects the whole set. So 14's `CreateZone` checks something per set or per tile that the filter does not (connectivity of the tiles, a building or an item on one, a tile's soil or light), or the filter and the command read the map at different moments. The sweep's verdict for that run counts shift 150 as 19 of 20 seeds. T-868's change sweep moved that timeline and ran it clean, so it is master's own timeline that reaches it.

## What to do

- Find which rule of 14's `CreateZone` refuses the set (play the seed-shift on GitHub to tick 392,400, or read the rule against the tiles) and make `checkCaveStrips` ask the same question, as a player sees the rejected tiles in the zone tool and leaves them out. If the script's question is right and 14 refuses a valid strip, fix 14 and its spec section instead.
- A unit test of the case, and a re-run of `three-years-p4-5` at shift 150.
