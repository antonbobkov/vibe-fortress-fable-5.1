# T-982 — Two peril-4 fortresses lose a dozen or more dwarves to need deaths at the end of Year 3

**Closed:** 2026-12-10, in 0421f412.

**Source:** [T-910's work file](T-910-items-shut-in-under-furniture.md), its paired sweep (change 47991490325 at `33418bb1` against base 47955861662 at `15636ac4`) and its probe of `three-years-p4-1` at shift 0 (run 48020961671) · **Size:** M · **Needs:** — · **Status:** open

## Why

On T-910's second change sweep two peril-4 timelines had need deaths in a cluster, 38 of the sweep's 46:

- **`three-years-p4-3` at shift 0: the drink ran out.** On day 308 there were 38 dwarves with 118 drinks and no meals in stock. By day 320 there was no drink left: 30 died, logged as `starvation` (thirst 100, drink 0), from day 320 to day 335, with an ambush of 10 on day 320 in between. One dwarf was left. On the base timeline the fortress had died out on day 305.
- **`three-years-p4-1` at shift 0: eight dwarves died together with drink in stock.**
  - On days 312 and 313 eight died of `starvation`, five on the same tick, at thirst 100. Alert calm, 239 drinks in stock.
  - All eight were on level 26 at x 37 to 40, y 3 to 14, which suggests they were shut in.
  - The soil lining had built 30 walls on days 286 and 287, 25 days before.
  - T-910's probe of this timeline shows nothing the site-clearing rule moved near them: stones and a coffin in a tomb row at x 34 to 36 on day 172, an ore on day 316.

On the base timelines this is rare. Over the 13 sweeps of 2026-12-02 to 12-08 that are still downloadable (T-902 to T-912 and T-910's base), need deaths came to 3 to 12 per sweep. Only one seed-shift had five or more: `p2-3` at shift 100, with 7, in 47614814441.

## What to do

- Probe `three-years-p4-1` at shift 0 on the code of `33418bb1` from day 280. Find where the eight dwarves on level 26 were from day 285 and whether they could reach drink and food. If they were shut in, find what walled them in (the soil lining's walls of days 286 and 287, a door, a construction).
- Probe `three-years-p4-3` at shift 0 from day 280. Find why the drink fell from 266 to none at 38 dwarves: the brewer, the plants and the barrels.
- Fix whatever the script or a rule does that a player would not.

## More evidence (T-926's probes, 2026-12-10)

T-926's six-year probes of `three-years-p4-1:4:1` (change 48484445783, base 48484452651 at `a538fbc1`; logs were kept locally only) died mostly of thirst on both sides: 28 of 37 death notes on the change and 26 of 35 on the base. So thirst is the main killer on this seed at peril 4 whatever the trade rule, not a one-off of T-910's timelines.

## What the probes found

`test/perf/t982_need_probe.test.ts` (added here; GitHub only) plays a three-year seed at a shift as the sweep plays it and logs each dwarf's death with its last sample at hunger or thirst 60 or more and the drink and food in its walker region; in a window, a daily line of the stock, the day's brews, meals and drinks, the walker regions holding dwarves with the drink and food in each, and the stills and kitchens; and tile dumps of a box. Run on `t982-probe-old` (`33418bb1`, T-910's swept code, with the probe), it replays both timelines to the tick.

- **T-926's "more evidence" was a misreading.** `[three_years_thirst_death]` is noted at every fortress dwarf's death, whatever its cause (it carries the dwarf's thirst then). In the six-year probes 48484445783 and 48484452651 the year rows give 1 death of `starvation` of 28 dwarf deaths on the change and 1 of 26 on the base; the rest bled out or were killed. The 37 and 35 "notes" are `[three_years_death]`, every fortress creature's death, pets included. Thirst is not the main killer on `three-years-p4-1:4:1`.
- **`three-years-p4-1` at shift 0 (run 48529332150, dumps 48531961767): a coffin shut a dormitory off.** The tomb (x 33–36, y 2–4, z 26, zoned by day 173) was the dormitory's only way to the halls: the dormitory (x 37–40, y 3–7) was dug off the tomb's east side, its one opening at (37, 3) onto the tomb's middle row. On day 288 the script placed coffins at (33, 3) and (33, 4), the two tiles of that row next to the corridor; `tombSite` checked only that every open tomb tile still touched some entry, and the dormitory's tile counted as one. The coffin at (33, 3) was finished on day 294 (t352737); from day 295 eight dwarves (asleep in the dormitory's beds) stood in a walker region of their own with no drink and no food, at thirst and hunger 100 from day 299, and died on days 312 and 313 (`starvation`, 8% of the torso a day). 239 drinks lay in the halls.
- **`three-years-p4-3` at shift 0 (run 48529345626, dumps 48532427081): a tunnel's wall shut the cave farm off.** A raid's sapper came down by stairs into the cave farm (z 31) at (24, 6), beside (24, 7), the farm's tile the gate's stair (23, 7) opens onto, its only way to the halls. After the raid (day 302) `keepTunnelsWalled` walled the floors beside the mouth, (24, 7) among them. From day 303 the farm, its harvester and every plant in stock lay in a region of their own: both stills `out_of_reach plant_food` from day 304 with 226 to 549 brewable plants in stock and up to 57 empty barrels, the kitchens idle, no meal eaten. The drink fell from 259 to 0 by day 315; 30 died of thirst and hunger from day 320 (with an ambush of 10 on day 320), the harvester shut in the farm among them. Not a brewing rule: the brewer, the barrels and the plants were all there; the plants were cut off.
- **No game rule is at fault.** In both cases the script built a blocking thing (a coffin, a wall) on a tile that was the only way between two parts of the fortress, as a player could and would not. Both sit in the script's code unchanged on master (`tombSite`; the walls beside an all-stairs tunnel's mouth, which T-922 now also forbids as the tunnel's inside).

## Decisions made in the work

- **Script only, two fixes in `three_years_fortress.ts`.** `tombSite` no longer takes a tile whose coffin would part the tomb's entries that the tomb joined (a room dug off its far side keeps its way through; a new tomb is dug when the rest is full). The walls beside a tunnel's mouth go on the most sides whose walling leaves the walkable tiles round the mouth and the walls joined on that level within `BESIDE_LOOK` (8, *unmeasured*) tiles (`besideWalls`, every choice of the at most four sides tried, so a drift's dead end beside the mouth is walled with it as T-884 wants); none, and the mouth not forbidden, when no choice keeps them joined. The tunnel's top is still sealed (`keepShaftsFilled`), so a side left open leads only into the cut-off stairs.
- **Not done:** keeping new rooms from opening onto a tomb (`hallBlockSite` takes an unzoned dug tile for corridor); the coffin rule makes the topology harmless, which is enough here.
- **No fun feature.** Dwarves shut in and starving in a dormitory or a farm with the stocks a step away is a script fault, not a trade-off.

## Measurements

- **Replays with the fixes on T-910's code** (`t982-probe-oldfix`, the two fixes on `33418bb1`): `three-years-p4-1` shift 0 (run 48535093368) to day 336: no need death (8 before), 51 living on day 336 against 43; `three-years-p4-3` shift 0 (run 48535107794) to day 340: no need death (30 before), 36 living on day 337 against 1, the drink 218 to 296 all along. Again with the final `besideWalls` (the most sides walled; runs 48540121086 and 48540134172): no need death in either; p4-1 47 living on day 337 (drink 10, the stills dry as in the T-NEW file), p4-3 47 living on day 341 (drink 241).
- In the `p4-1` replay the eight saved dwarves bring the fortress to 51, and the brewable plants run out at the end of Year 3 (drink 0 on days 333 and 334, the dwarves drink at the well, no death by day 336): filed as a follow-up.
- **Unit tests** `test/unit/t982-tomb-way-through.test.ts` and `test/unit/t982-tunnel-beside-farm-door.test.ts`, each failing without its fix.
