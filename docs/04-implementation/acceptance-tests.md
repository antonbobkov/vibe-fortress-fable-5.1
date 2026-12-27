# Acceptance Tests

**Owner:** implementation (`test/scenarios/*`) · **Depends on:** [`../01-architecture/simulation-core.md`](../01-architecture/simulation-core.md) (headless runner), every system document

Every test is a headless scenario: `{ seed, region | 'flat-test', embark | 'default', commands[], ticks, assertions[] }`. `flat-test` is a generated local map with a flat granite surface at z=32, a 3-level soil layer, no river, no caverns above z=20, a `serene_vale`-like region (peril 0, wealth 2, temper 0) unless the test says otherwise. `default` embark is the Balanced preset. Scenario files live next to the tests; the ids below are the file names.

## Core

| id | Scenario | Expected |
|---|---|---|
| `core_determinism` | run 10,000 ticks twice from the same seed and command log | identical world hashes at ticks 1,000, 5,000, 10,000 |
| `core_save_roundtrip` | run 5,000 ticks, save, load, run 5,000 more; compare to an uninterrupted 10,000 | identical hash |
| `core_save_plays_on` | a busy `flat-test` fortress (default embark, a squad of three at drill, a tunnel being dug, water let into a dug room), saved with the water spreading, with a dug tile's chunk waiting for 04's next tick, in the middle of a sparring session and on a `DayPassed` tick; each load run beside the unbroken game for a day | equal hashes every tick for 20 ticks, then every 100 |
| `core_command_rejection` | submit `Designate` out of bounds | `CommandRejected { out_of_bounds }`, no state change |
| `core_event_order` | two systems emit in the same tick | dispatched in emission order; handlers run in system order |
| `core_calendar` | run `TICKS_PER_YEAR` ticks | `YearPassed { 2 }` once; 4 `SeasonChanged`; 112 `DayPassed` |

Malformed commands for an unknown huntable species, null work order or patch, and a fractional stair coordinate reject with their catalogued reason. A rename queued behind each still applies and the tick advances. An unforeseen handler throw also records `precondition_failed` and preserves the remaining command queue.

## 01 World generation

| id | Scenario | Expected |
|---|---|---|
| `wg_shape` | generate standard world, 20 seeds | land fraction ≥ 35%; ≥ 1 mountain 3×3 cluster; 4 civ homes placed with separation ≥ 8 |
| `wg_rivers` | any seed | every river ends in ocean, a lake or a confluence; class monotone along the path |
| `wg_ratings` | any seed | all ratings in 0–4; `serene_vale` regions have peril 0; no traits on ocean or glacier |
| `wg_determinism` | same seed twice | identical `WorldMap` |

## 03 Terrain

| id | Scenario | Expected |
|---|---|---|
| `tr_ramp_and_stairs` | miner with a pick and builder with blocks; designated ramp and placed ramp, three stair types, floor and paving | real `carve_ramp` completion and `BuildingCompleted` for each construction; correct terrain kinds |
| `tr_dig_room` | designate a 3×3 dig into the rock face; 1 miner | all 9 tiles `Floor` within 2,500 ticks; stone items dropped ≈ 30% (over 100 runs, 20–40%) |
| `tr_channel_ramp` | channel a floor tile above a wall | tile `Open`, tile below `Ramp`; a dwarf can walk down and up |
| `tr_stairwell` | `DesignateStairwell` 3 levels | up/down stairs carved; connectivity label equal across levels |
| `tr_support` | build a floor over open space, remove its only supporting wall | floor collapses; block item appears below; `ConstructionCollapsed` |
| `tr_discovery` | dig toward an undiscovered cavern | `CavernBreached` on the first open cavern tile; the connected cavern region is discovered |
| `tr_deepsilver_gate` | designate a deepsilver tile before confirmation | rejected `deepsilver_unconfirmed`; after `ConfirmDeepsilver`, accepted; `DeepsilverMined` on completion |

## 04 Fluids

| id | Scenario | Expected |
|---|---|---|
| `fl_conservation` | a closed basin with 700 units, no sources, 5,000 ticks | Σ levels = 700 at every sampled tick |
| `fl_spread` | 7 units in one tile of a 5×5 sealed floor | after 200 steps all 25 tiles at level 0–1 with Σ = 7; every tile settled |
| `fl_pressure` | a U-tube: source column 5 high, connected at the bottom to an empty column | the empty column fills to the source's level − 1 within 2,000 ticks; never above |
| `fl_tunnel_pressure` | a source over a shaft seven deep onto a 1-wide level tunnel 40 tiles long, ending under a second shaft twelve high | every tunnel tile full and the second shaft full to the source's level − 1 within 2,000 ticks; never above; settled |
| `fl_waterfall_mist` | a channel dropping 3 levels onto a floor, source-fed | `MistProduced`; `isMisty` true on the 3×3 landing area; mud set on the landing floor |
| `fl_obsidian` | a magma tile at level 7 with water poured on | tile becomes `Wall` `obsidian`; `ObsidianFormed` |
| `fl_freeze` | outdoor pond, temper 4 region, winter | pond tiles frozen (`ice`) within a day of `surfaceTempC < FREEZE_C`; thawed in spring |
| `fl_drown` | a dwarf in a 1×1 pit flooded to level 7 | `CreatureSubmerged` each health tick; death by `drowned` within 400 ticks |
| `fl_perf` | reference fortress with a 40-tile waterfall channel, 2,000 ticks | average fluids tick ≤ 2.5 ms on CI (2× budget) |

## 05 Materials

| id | Scenario | Expected |
|---|---|---|
| `ma_fire_spread` | ignite a grass tile in a 10×10 dry grass field, clear weather | ≥ 60 tiles burn within 3,000 ticks; all end `Ash`; no spread onto stone |
| `ma_fire_rain` | same under `rain` | ≤ 10 tiles burn |
| `ma_magma_melt` | a copper bar and a granite block pushed into magma | copper `ItemMelted`; granite survives |
| `ma_temperature` | sample tiles at surface, depth 10, z=5 next to magma | values match the formula ±1 |

## 06 Weather

| id | Scenario | Expected |
|---|---|---|
| `we_transitions` | 10 years at temper 0 and temper 4 | temper 0 never `storm`, `heatwave`, `cold_snap`; temper 4 has ≥ 1 of each per year on average |
| `we_snow` | winter snowfall at temper 2 | all outdoor chunks covered within 6 hours; melt after `MELT_C` for 5 hours |

## 07 Plants

| id | Scenario | Expected |
|---|---|---|
| `pl_cave_cycle` | 4×4 dimcap plot, 10 seeds, 1 farmer | first harvest at 16 ± 1 days; yield 3–5 per tile; seeds ≥ 10 after harvest |
| `pl_light_rule` | dimcap on a lit tile; barley on a dark tile | neither grows; UI refuses mixed plots (`light_mismatch`) |
| `pl_frost` | winter barley crop, temp forced to −5 | `CropDied { frost }` |
| `pl_greenhouse` | temperate winter, clear: soil plots one level under glass floors (cabbage, barley), one in the hearth's square (barley), a mud plot three levels under glass (strawberry), and an outdoor cabbage; the rest of winter | the plots are skylit surface plots; cabbage ripens and barley grows under half the hours and does not; the hearth's barley grows over half the hours; the strawberry grows every hour; the outdoor cabbage does not grow |
| `pl_regrowth` | clear a 20×20 grass area of trees; count saplings at 2 years and trees 30 days later | ≥ 5 saplings at the second anniversary, ≥ 2 trees after the additional 30 days |

## 08 Animals

| id | Scenario | Expected |
|---|---|---|
| `an_pasture` | 2 cows, pasture of 20 grass tiles | condition stays < 60 over a season; grass regrows |
| `an_starve` | cow with no grass | `AnimalStarving` by day 3; death `ANIMAL_STARVE_DAYS` later |
| `an_breed` | cow and bull in a pasture, one year (112 days) | ≥ 1 `AnimalBorn` (conception by day 52 is needed: 96% at `BREED_PERMILLE` 60) |
| `an_flee` | deer 8 tiles from a dwarf | deer enters `flee` within 10 ticks; distance increases |
| `an_predator` | wolf pack near unarmed dwarves, `beastwood` | ≥ 1 attack within a day; wolves flee below their species `flee` percent (45; `FLEE_BLOOD_PERCENT` is only the default) |
| `an_tame` | caged boar, kennel, trainer skill 10 | `AnimalTamed` within 5 attempts |
| `homestead_year` | 40-day homestead playthrough, then up to two dog gestations and ten days more for the first birth on temperate grassland stream: livestock, crafting, farming | jobs (`slaughter`, `butcher`, `milk_animal`, `shear_animal`, `collect_egg`, `train_animal`, `gather`, `haul_to_dump`); recipes (`make_cheese`, `spin_thread`, `weave_cloth`, `make_tunic`, `make_leather_boots`, `make_quiver`, `make_bow`, `make_bolts_bone`, `brew_hopped`, `mill_flour`, `process_flax`); events (`AnimalBorn`, `AnimalTrained`, `ButcheryDone`); no dwarf death, no starvation |

## 09 Foraging

| id | Scenario | Expected |
|---|---|---|
| `fo_hunt_abandoned` | hunter loses its bolts after `HuntStarted` | `HuntAbandoned { no_ammo }`; hunt unclaimed |
| `fo_pool_depleted` | four fishers above a contained six-tile lake | at least 12 real catches; `FishPoolDepleted`; pool below one |
| `fo_hunt` | hunter with crossbow + 20 bolts, one deer | `HuntKill` within a day; corpse hauled to the butcher; meat 3, hide 1, bones 1 |
| `fo_no_ammo` | hunter with crossbow and no bolts | no `hunt` job; jobs panel reason `no_tool` |
| `fo_fish` | fishing zone on a river, fisher skill 5, 7 days | ≥ 2 `FishCaught`; pool regenerates |
| `fo_butcher_rot` | corpse left 21 days | `skeleton`; butchering yields bones only |

## 10 Dwarves

| id | Scenario | Expected |
|---|---|---|
| `dw_legendary` | level-19 miner one XP below level 20 completes a real dig | `LegendaryReached` exactly once for mining |
| `dw_near_spring` | squad station walk crosses into a configured warm-spring neighbourhood | one `DwarfNearSpring`; staying there does not repeat it |
| `dw_felt_mist` | station walk into mist above a source-fed waterfall | `DwarfFeltMist` for the walking dwarf |
| `dw_needs` | 7 dwarves, food and drink stocked, 6 days | each eats 1–2 times and drinks 2–3 times; no need reaches 100 |
| `dw_starve` | no food | `Starving` at hunger 100; `Starvation` damage daily after `STARVE_DAYS`; death on the 13th day of damage |
| `dw_sleep` | beds assigned | each dwarf sleeps once per day in their own bed; `Slept { ownBed: true }` |
| `dw_critical_interrupt` | miner mid-dig with thirst forced to 90 | job returns to open with progress kept; miner drinks; job resumes |
| `dw_stair_flee` | civilian on a narrow cavern stair, hostile nearby, hearth and ale reachable upstairs | paths through the stair to safety and drinks within 350 ticks; survives with thirst below want |
| `dw_stair_threat_return` | hall below an entrance stair, noncritical hunger, food upstairs, stationary hostile five tiles from the stair head | at most two level changes in 500 ticks; hunger made critical permits returning to eat; no dwarf death |
| `dw_child` | immigrant child | only hauling jobs; adult on the 12th birthday |
| `dw_title` | assign Thane; give the Thane a grand bedroom | everyone gets `thane_hall_grand` |
| `year_one` | 48×48 flat-test, one spring, Balanced embark; opening orders below, then the whole first year | bootstrap bounds below; two guaranteed waves and caravans in their windows; no winter surface sowing, winter cave sowing, no peril-0 raid; no dwarf dies of hunger or thirst; population grows past seven; over 16 shifted timelines, at most 0.5 dwarf deaths a timeline on average and at most 0.25 of any one cause |


### Year-one opening orders and checks

Use seed `year-one`, a 48×48 flat-test map and default (Balanced) embark. Coordinates below are relative to the wagon centre `(cx, cy)`; `Z = FLAT_TEST_SURFACE_Z`. Zones contain only qualifying tiles with no existing zone, and every building placement must pass its ghost check.

At day zero, in this order:

1. Make a level-7 water source at `(cx+8, cy+3, Z)`, with granite walls on its four cardinal neighbours, through the terrain and fluids APIs.
2. Create a 6×4 stockpile starting at `(cx−3, cy+4, Z)` and set its filter to Everything with the refuse and rot too (the script keeps no Refuse stockpile).
3. Designate the stairwell at `(cx+6, cy+6)` from `Z` to `Z−3`, and a priority-4 5×5 dig starting at `(cx+7, cy+4, Z−3)`.
4. Place orientation-0, material-choice-0 buildings on `Z`: carpenter at `(cx−8, cy+10)`, mason at `(cx−4, cy+10)`, still at `(cx, cy+10)`, kitchen at `(cx+4, cy+10)` and hearth at `(cx−1, cy+15)`.
5. Create a 5×3 meeting area starting at `(cx−3, cy+16, Z)`.
6. Run five ticks, then create a 4×4 farm starting at `(cx−8, cy+16, Z)` and select barley for spring and summer.

Step in batches of 100 ticks until day 20. As each workshop completes, order once: mason `make_stone_block` ×2; still maintain `brew` at 20; kitchen maintain `cook_easy_meal` at 10.

| Checkpoint | Latest day |
|---|---|
| Carpenter built | 2 |
| Mason built | 6 |
| Still built | 16 |
| Kitchen built | 5 |
| Hearth built and lit | 8 |
| All 25 room tiles dug | 8 |
| First brew crafted; first crop planted | 20 |
| `ling_unburied` | a dwarf with a friend dies beside a mason's workshop and is left four days; then a coffin | `Lingered` at the first sunset past `UNBURIED_DAYS`; it stands at the workshop from sunset to sunrise; the friend who sees it has `saw_my_friend_again`, another `saw_a_lingerer`; everyone holds `the_dead_linger`; at the sunrise after its burial `LaidToRest { by: grave }` and it is gone |
| `ling_lost_body` | an adult's and a child's bodies are burned; an empty coffin; a slab | the adult lingers at the next sunset, the child never; the coffin does nothing; the slab lets it go |
| `ling_cap` | six dead at once | four linger, the oldest deaths first; a fifth at the sunset after one goes |
| `ling_harmless` | a weapon trap on its haunt and a raider beside it; then a wall over its haunt | nothing is sprung and nothing strikes it; the next night it stands beside the wall |
| `ling_once` | a dwarf laid to rest; its coffin taken apart | it does not linger, or not again |
| `ling_save` | saved in the night, run beside the unbroken game for a day | equal hashes |
| `ling_grave_always` | one lingerer of each wish; `Buried` | each goes at the next sunrise, `by: 'grave'` |
| `ling_wish` | a lingerer that wishes for its killer; a wolf starves, then a soldier kills one | nothing for the first; for the second `LaidToRest { by: 'wish', what: 'wolf' }` at the next sunrise, and no `Lingered` again |
| `ling_habit_ends` | a `tidy` lingerer among loose statues, with a stockpile, for thirty nights | one statue is put away each night for `LINGER_HABIT_DAYS` nights, then none; the log says it once |
| `ling_raised` | a dwarf unburied four days is raised before sunset, and falls; later the skeleton of the lingerer is raised too | no `Lingered` while it walks, then at the next sunset; the lingerer is not seen while its body walks, and is again the sunset after it falls |

The bootstrap has at most 200 `missing_input` blocks and at least ten `Talked` events. Checkpoint days count from the opening orders. Checkpoint bounds are calibrated on `year-one` and suffixes `-b`, `-c`, `-d`, `-e`: `ceil(latest day × 1.25)`, never later than day 20. They are functional bounds, separate from the balance targets.

After day 20, place a trade depot at the first valid surface origin among `(cx−9, cy+4)`, `(cx−9, cy+8)`, `(cx+8, cy+14)` and `(cx−9, cy+20)`, and request an anvil from the Mountainhome at priority 1. Dig a priority-4 4×4 cave plot starting at `(cx+7, cy+4, Z−1)`; when dug, zone its qualifying unzoned tiles and plant dimcap for every season. Step in batches of at most 600 ticks through `DAYS_PER_YEAR`.

Check the Hillfolk and Wildwood caravan windows of 20, no winter caravan or year-one Mountainhome caravan, the scheduled Mountainhome spring window in year two, and 21's two guaranteed year-one waves with their size bounds. Surface sowing stops in winter while cave sowing continues; freezing occurs only in cold seasons; peril zero has no raid. No dwarf dies of hunger or thirst and population exceeds seven. Print the measured population, wealth, harvests, stocks, event days and dwarf deaths as balance observations.

Every check above holds on each timeline. The dwarf deaths are judged over shifted timelines, not one: the same script started 0 to 750 ticks after the embark, 50 apart (16 timelines), before its opening orders. Pooled, the timelines average at most 0.5 dwarf deaths each, and at most 0.25 of any one cause (`infection`, `killed`, `bled_out` …). A badger's bites or a fox's decide whether a dwarf dies in a year with no hospital, and which dwarf they reach turns on the timeline, so one timeline's deaths move with any change to content or jobs and are no evidence; a rule that lets a cause kill again (as a wound left uncleaned did) shows in its share over the pool.

An eater or drinker killed before arriving releases the reserved unit once. Unconsciousness, fleeing and food rotting during travel do the same; cancellation cannot release a reservation now belonging to another holder.

## 11 Jobs

| id | Scenario | Expected |
|---|---|---|
| `jb_priority` | two dig jobs at priority 1 and 9 equidistant | priority 1 claimed first |
| `jb_labor_priority` | mining labor priority 3, hauling 5 | mining jobs chosen over equidistant haul jobs by every dwarf |
| `jb_unreachable` | dig target behind a locked door | `JobBlocked { unreachable }`; unlock → `JobUnblocked` within `BLOCKED_RETRY_TICKS` |
| `jb_reservation` | two craft jobs needing the same single log | one claims, the other blocks `missing_input`; on completion the second proceeds |
| `jb_tool` | miner without a pick, pick in a stockpile | fetches the pick first; keeps it after the job |
| `jb_hauling` | 50 stones on the ground, a stone stockpile of 20 tiles | 20 hauled; `StockpileFull` once; 30 remain |

A two-input build interrupted after its first delivery and resumed 2,000 ticks later by another dwarf fetches only the remaining input. Delivered workshop inputs also survive that wait, cannot be hauled away, round-trip through save/load and release on order removal; stale foreign-held inputs still cannot be consumed. In the opening of the three-year fortress at default player-set job, order and labor priorities, the carpenter must finish within ten days of placement.

A miner killed while holding the only pick outside its weapon slot leaves the pick at the recorded death tile, unowned, unreserved and unforbidden; another miner fetches it and completes a channel job. A hauler killed after pickup leaves its carried item on the death tile and another hauler completes the delivery. Held items also in Equipment remain on the corpse. Killing a builder holding one input releases that input, retains the job's other reserved inputs, and lets another builder finish. The later death notification neither repeats the drop nor emits a second ToolDropped.

A bleeding hospital patient's death cancels all jobs targeting it and frees every held reservation in that tick. Deconstructing a workshop cancels its interrupted craft job and releases delivered inputs while the deconstruction itself completes. Entity, building and zone targets all use this rule, including after save/load; tile targets and unrelated jobs survive. An active hunt transitions to its quarry's death tile, waits for its own corpse and continues after save/load; an unclaimed hunt is cancelled.

The hauling hint is checked on a delivered `DayPassed`: a backlog above its warning threshold and fewer than its minimum enabled haulers shows one lamp note; threshold equality and enough haulers show none. The hint respects disabled hints and survives the UI save without repeating; an hourly check alone does not show it.

## 12 Workshops

| id | Scenario | Expected |
|---|---|---|
| `ws_bed` | carpenter level 6, 1 log and 12 cloth (2 beyond the 10 a fortress with no hospital keeps for dressings), order bed ×1 | bed item in 90–110 ticks of work; quality distribution over 200 runs matches the roll table ±3% |
| `ws_maintain` | maintain ≥ 10 meals, cook, ingredients | meals rise to ≥ 10 and the order stays; no job when ≥ 10 |
| `ws_idle` | carpenter, bed order without logs; remove the blocked order | one delivered `WorkshopBlocked`, then one `WorkshopIdle`; further idle ticks repeat neither and create no job |
| `ws_fuel` | smelter, ore, no fuel | `WorkshopBlocked { missing_input }`; charcoal arrives → smelts |
| `ws_magma` | magma smelter over a channel to magma level 7 | smelts without fuel; drain the magma → `no_magma` |
| `ws_steel` | iron bar + limestone + 2 fuel | 1 steel bar |
| `ws_out_of_reach` | smelter, orders steel then a lignite smelt; iron bar and limestone at hand, the charcoal behind a locked door | the lignite is smelted and the steel skipped ("charcoal out of reach", `WorkshopBlocked { out_of_reach }`), still skipped after `OUT_OF_REACH_RETRY_TICKS`; the door opens → the steel starts in the next tick and is made |
| `ws_masterwork` | legendary carpenter, 100 beds | 5 to 30 masterworks, no bed under fine; `MasterworkCreated`; crafter gets `made_masterwork` |

### Studies (Four Benches)

These scenarios set `studies: true`: the world begins with the empty study state of [`12`](../02-systems/12-workshops-and-professions.md) § Studies. Every other scenario knows every workshop and recipe.

| id | Scenario | Expected |
|---|---|---|
| `st_four_benches` | Balanced embark, studies on; place each workshop type | the carpenter's, mason's, kitchen and still are placed; the other 18 workshop types are refused (`not_known`) and each has its study at its host; the party brings none |
| `st_work_out_workshop` | a mason's, a dwarf with no crafting, 5 stone; order the craftsdwarf's study | three trials by that dwarf, one `StudyCompleted`; the order is gone, 2 stone are left, and a craftsdwarf's workshop may be placed |
| `st_skill_counts` | a mason's, a dwarf at mechanics 3, a novice off the mechanics labor; order the mechanic's study | the reader gives 4 trials for the mechanic and 6 for the novice; the first trial adds 16; 3–4 trials, all by the mechanic, make it known |
| `st_brought_at_embark` | each embark preset, arriving as a new game with `STUDIES_AT_EMBARK` on | Balanced and Farmstead bring nothing; Miner's Guild brings the wood furnace, the smelter and the mechanic's; Warband brings the forge; one `WorkshopBrought` each |
| `st_brought_by_migrant` | a carpenter one trial into the loom's study; a weaver at 6 arrives | the loom is known; one `WorkshopBrought` for the weaver; the order goes, the study is done and no trial follows |
| `st_recipe_study` | a known mason's, a mason at 5, 10 stone | `make_statue` is refused; the statuary's study adds 20 a trial and opens the statue, the bone statue and the mounted skull in at most 8 trials; `make_statue` is then accepted |
| `st_sites` | a generated local map of every embark biome and of the Glasslands, no river, the Balanced party arriving as a new game with studies | from what lies on the site at the arrival and what its map gives (dug stone, ore, gems, soil loads and fossils, felled logs, wild plants, crops of the seeds it brought, its wildlife's kills, fish with water and a rod), and what the known workshops' recipes make of it, every one of the 18 workshop studies has a trial the hall can feed at a host it knows |
| `rev_no_totem` | `make_totem` ordered at a craftsdwarf's workshop, the only skull one that carries a name; later a nameless skull | no job while the named skull is alone; the nameless one becomes the totem |

Local and global work orders added or edited with a material id hold its index at once and retain the same hash through the first load, a second load and subsequent ticks. Classes, valid indices and null survive unchanged; malformed filters reject before changing an order or its job. A filtered brewing maintain order counts its plant's drink output.

## 13 Items

| id | Scenario | Expected |
|---|---|---|
| `it_rot` | raw meat on the floor vs in a barrel in a food stockpile | floor: rotting at 6 days; barrel: at 24 days |
| `it_miasma` | rotting corpse indoors | `MiasmaSpread`; dwarves passing get `in_miasma` |
| `it_value` | masterwork steel breastplate | value 4,000 |
| `it_wealth` | craft 10 common granite tables | wealth rises by 80 (2 × 4 × 10) |
| `it_forbid` | forbid a log | no job takes it; claim → hauled |
| `it_containers` | drink stockpile with 0 barrels wanted | barrels of ale still accepted (they are containers); seeds go into a bag the stockpile has or wants, else lie loose; loose drink needs a barrel |

## 14 Buildings

| id | Scenario | Expected |
|---|---|---|
| `bd_racks` | builder installs a weapon rack and armor stand in a barracks; squad trains there | linked furniture contributes its item value to the room; actual `TrainingSession` in that assigned barracks |
| `bd_room_tiers` | the bedroom and hearth hall examples in buildings-and-furniture.md | tiers bare → decent → fine; grand for the hall |
| `bd_door_lock` | locked door between a dwarf and a stockpile | job `unreachable`; unlock resolves |
| `bd_bridge` | drawbridge over a channel, lever inside, raise with a goblin on it | goblin crushed or displaced; raid loiters; lower → path exists |
| `bd_floodgate` | channel from a river through a floodgate to a pit | closed: pit dry; open: pit fills to level 7 |
| `bd_hearth` | build the hearth | `HearthLit`; everyone `hearth_lit` +12; second hearth rejected `hearth_exists` |
| `bd_burial` | dead dwarf, coffin in a tomb | `Buried`; `unburied_dead` cleared |
| `rev_waits_for_coffin` | a named skull ordered buried with no coffin; a coffin built, then a dwarf dies before anyone begins; later a second coffin | the order waits; the dwarf is `Buried` in the first coffin; the skull in the second, `RemainsBuried` |
| `bd_support` | construct a wall on open space with no neighbor | rejected `bad_placement` |

Burial destroys the dead dwarf's worn clothing exactly once as `buried`, decreases its type counts and wealth by those items' values, and leaves no item carried by the destroyed corpse, including twenty days later. A soldier's weapon, shield, armor and quiver drop unowned on the coffin's tile; another soldier can claim the sword. Direct corpse destruction also consumes worn clothing and drops gear. A saved corpse with `wornItems` alone has the same destruction and subsequent world hash after loading.

A dead owner's bedroom becomes unowned in its death tick, offers its bed as free, and goes to another dwarf at the next daily assignment. A coffin reserved for the dead dwarf keeps its assignment. The dead owner's cat is unclaimed immediately and can adopt another living dwarf.

Invalid hospital supplies and zone values, including non-finite numbers, reject as `bad_setting` without changing the world. Valid supplies, squad ids, bedroom ownership and seasonal crop settings survive save/load. After 1,000 deterministic random setting commands, every sampled save round trip and the final round trip have the same world hash.

## 15 Morale

| id | Scenario | Expected |
|---|---|---|
| `mo_floor` | every need met; every negative event thought applied at once; three dwarves: sensitive + timid, stoic + brave, neither | mood ≥ 20 for each; exactly 20 for the sensitive + timid dwarf |
| `mo_misery_needs` | 7 dwarves, no food, loose ale only, no beds or furniture, 14 days | mood < 20 for some dwarf by day 7; each dwarf sulks exactly on the days the sulk rule gives for its daily tiers (never twice within `SULK_DAYS`); ≥ 1 sulk; no dwarf dies |
| `mo_caps` | 20 positive thoughts | positives contribute ≤ 40 |
| `mo_hall_spirit` | good fortress (decent rooms, meals, ale, hearth hall decent) | hall spirit ≥ 65 within 7 days |
| `mem_tomb_tier` | a friend's `Buried` with no tomb, and in a tomb of each tier | `buried_friend` +8, then +8, +8, +9, +10, +11, +12 |
| `mem_epitaph` | a mason of 84 dies of a blow and is buried in a tomb; its coffin is then taken apart and a slab names it | the coffin's line, the tomb's "Who lies here", the legend's list and the slab's line say the same; between the two nothing does; a save keeps it; every cause and trait has words |
| `mem_wake` | a burial by day of a dwarf with two friends, one critically thirsty; one `gregarious` dwarf and one not | at sunset `WakeHeld { came: 2 }`; the two finish a sit with `kept_the_wake`; the others do not |
| `mem_visit` | a friend with no work, and `friend_died` with 300 hours left | an hour beside the coffin, `SatWithTheDead`, 150 hours left, another death's grief unchanged; no second visit |
| `mem_ancestors` | a tomb with five occupied coffins, bare, then scored grand | no `ancestors_near`; then +2 for everyone |
| `mem_names` | four remembered dwarves on the last evening of autumn; the same with none | `NamesRead { count: 4 }` and `night_of_names`; no event |
| `mem_names_hall` | two remembered dwarves and one that lingers on the last evening of autumn, under a calm alert; the same under a watchful one | the Thane and the others stand round the hearth, each on a tile of its own, when the names are read within the hour, and `unread` has the lingerer; read at the sunset, and nobody walks |
| `mo_grief` | a friend dies; buried within a day | `friend_died` −15 halving every ~4.7 days; `buried_friend` +8 |

## 16 Combat

| id | Scenario | Expected |
|---|---|---|
| `cb_hit_table` | 10,000 attacks, skill 5 vs dodge 5, equal agility, defender without weapon or shield | hit rate 50% ± 2% |
| `cb_armor` | a common iron axe (attacker Strength 50) vs a common iron mail shirt and tunic (defender Toughness 50), 1,000 torso hits | damage 7 on every hit; every wound light |
| `cb_worked_examples` | the four examples in weapons-and-armor.md | numbers match ±1 |
| `cb_ranged` | crossbow, skill 6, range 8, at a deer (a fresh deer replaces a dead one) | hit 33% ± 3% over 2,000 shots; 17–23% of the bolts break, the rest drop |
| `cb_squad_station` | squad active at a station, raid arrives | members engage within perception; civilians flee |
| `cb_training` | squad in barracks with training axes, 10 days | weapon skill rises; no wounds |
| `cb_alert_hearth` | `SetAlert hearth` | civilians reach the hearth hall; `lock_on_alert` doors lock within grace, once the doorway is clear |

A squad member holding its own copper sword keeps it when a visiting caravan at the depot offers a better steel sword; merchant, depot, foreign and forbidden flags each prevent claiming. Destroying an equipped item clears all slots naming it in the same tick, preserves other gear, and behaves identically after loading.

A soldier's death clears ownership of its worn gear, clothing and contained possessions without moving them. Once its corpse rots, another miner can fetch the pick and complete a channel. A squad leaves picks and axes for enabled workers lacking that kind; a matching held tool in Equipment also satisfies the need, and disabling the labor permits normal weapon selection.

Squad claims from the ground or a container, replacement drops and archery practice preserve every stock dimension and container inverse. Deterministic random squad commands check accounting after each operation; the played three-year fortress ends with exact stock counts and container contents. Loading an older save repairs stale stock counts once, while a valid save keeps its world hash.

A loaded ranged soldier on duty steps to a legal adjacent tile at its keep distance from a nearby melee threat, preserving line of sight and its held target. The nearest threat is considered even when another creature is targeted. No legal step, blocked sight, a distant or ranged opponent, or off duty keeps ordinary behavior.

## 17 Health

| id | Scenario | Expected |
|---|---|---|
| `he_conscious` | slightly wounded unconscious dwarf with sufficient blood and low pain | health tick delivers `CreatureConscious` and restores consciousness |
| `he_crutch` | severed-leg casualty, medical worker, cloth, thread and crutch | actual `give_crutch` treatment; crutch carried by the living amputee |
| `he_carry_patient` | unconscious casualty away from a hospital bed | the carrier walks to it and brings it to the bed: at `carry_patient`'s completion the patient lies there, alive and still unconscious |
| `he_bleed` | a dwarf with Toughness 50 and a serious cut on the torso, no treatment | unconscious at 600 ± 10 ticks; dead at 800 ± 10 ticks |
| `he_bandage` | same, with a hospital, cloth (no thread), the cut kept clean (infection is `he_infection`'s) and a medic of medicine skill 20 | `stop_bleeding` within 300 ticks of admission; survives; `PatientHealed` at day 15 ± 1 |
| `he_fracture` | fracture untreated vs splinted | untreated: `badly_healed_*` permanent; splinted: none |
| `he_infection` | a serious untreated cut, the dwarf sleeping in a bed, no miasma, 10 days | 49–74% infected over 100 runs (model 1 − 0.9⁹ = 61%); brightleaf cures in 3 days |
| `he_limb` | 60 damage to an arm (maxHp 36) | `LimbLost`; cannot wield two-handed |
| `he_fall` | a dwarf falls 3 levels | 54 damage to the torso, or damage capped at the leg's hp − 1 to a leg; a fracture either way; never `LimbLost` |
| `hospital_run` | 30-day playthrough with hospital, well, coffins and hostile raid; treatment labor belongs only to its designated medicine-20 medic so required care does not depend on treatment-failure rolls | all wounded survivors admitted, diagnosed, treated (`stop_bleeding`, `clean_wound`, `suture`, `set_bone`, `dress_burn`), discharged; dead buried in tomb; fed and watered from well |

## 18 Threats

| id | Scenario | Expected |
|---|---|---|
| `th_ambush` | arriving ambush party approaches an outdoor dwarf | one `AmbushSprung`; every member revealed |
| `th_cavern_spawn` | miner completes the final dig beside a generated cavern | actual `CavernBreached`; distinct `MonsterSpawned` events for awakened tier-one sleepers |
| `th_fled` | living thief-party member below its species blood threshold | one `HostileFled`; member enters fleeing state |
| `th_warning_near_due` | peril-two world starts after the maximum initial year-two raid offset | next day emits a raid warning before its arrival |
| `th_schedule` | peril 1 region, 3 years | no raid before autumn year 2; `size` 5–12 (the captain is added on top) |
| `th_warning` | peril 2, first raid | `ThreatWarning` exactly `WARNING_DAYS` before `RaidArrived`; half under fog |
| `th_loiter` | raid with the gate up | party loiters; `RaidEnded { withdrew }` after 2 days |
| `th_retreat` | raid loses half its members | `RaidEnded { repelled }`; `raid_repelled` thought |
| `th_thief` | snatcher, unattended barrel outdoors, no dogs | `ThiefEscaped` within a day; with a war-trained dog within 10 tiles: `ThiefSpotted` before pickup ≥ 80% of runs |
| `th_troll_door` | trollkin at a locked door | `DoorBroken` after its material's break time without a ram (`DOOR_BREAK_TICKS_STONE` × `RAM_STRIKES` for granite), not at the ram's |
| `th_deep` | mine 5 deepsilver tiles | `DeepStirred { 1 }`; 3 `hollow_crawler` emerge adjacent to the last mined tile |
| `th_restless` | `old_battlefield`, autumn night | `RestlessRose`; all collapse at dawn |
| `rev_named_skull` | `old_battlefield` generated twice from one seed | one of its six skulls has a name, the same each time, picked by the first draw of `terrain.revenant`; no named thing without the trait |
| `rev_rises` | `old_battlefield` with its named skull, summer day 27 through two autumn nights | `RevenantKnown`; `RevenantStirs` at summer's last sunrise; `RevenantRose` at dusk of autumn 1 on the skull's tile, `RevenantFell { dawn }` at sunrise with nothing left; none on autumn 2; the restless dead on the tiles they have without him |
| `rev_slain` | the revenant struck down in the night | `RevenantFell { slain, times: 1 }` naming the killer; no corpse, nothing dropped |
| `rev_buried` | the skull buried on summer day 28 | `RemainsBuried`; no `RevenantRose` on autumn 1; `RevenantRested`, a fine iron axe with his name on his tile, `the_captain_rests` for everyone, `m_captain_rested` with his name; nothing more the next night |
| `rev_gone` | the skull given to a caravan | he still stands to rise while it waits; at `CaravanDeparted`, `RevenantGone { sold }` and he is `gone` |
| `th_restless_columns` | `old_battlefield`, peril 2, summer day 27 through two autumn nights at renown 72; a squad of three, a cage trap, a weapon trap and a door in the open | eight rise each night; one is caged, the weapon trap strikes, some are slain, the rest fall to dust; none is left by day |
| `mere_warned` | `black_mere`, to the first mist night | `MistGathering` one day before the rising, with the count that then rises |
| `mere_rises` | the mist night, a count of 3 | 3 `drowned_dead` on three shore tiles, one party; none after sunrise, no `RaidEnded`; one bog body on its bank tile with its find |
| `mere_pocket` | a mist night with a bank tile shut off by walls, the wagon in the open, behind a locked door, or walled in | the drowned on every shore tile with a way to the wagon, or to the ground before its door, and none in the pocket; that bank tile's body comes up where the wagon can be walked to; with the wagon walled in, all of the shore |
| `mere_frozen`, `mere_walled` | the mere frozen since the warning; no shore tile free | `MistPassed` with `frozen`, with `no_way`; no creature; a frozen mere is not announced |
| `mere_body_walks` | a bog body carried elsewhere and left | the next warning names its tile; on the night one stands there, the item is gone, and it is back in the mere without its find |
| `mere_sold` | a bog body sold; then the caravan lost with it in the depot | while the merchants hold it: not in the warning, not raised; after: both |
| `mere_quiet` | the last of the mere's dead buried, or gone with a caravan, a night announced | `MereQuiet`; no mist night after |
| `mere_no_draw` | a map without the mere | no `mist` in 18's state; its stream not drawn |
| `descent` | standard-size igneous map, descend to Cavern 1, Cavern 2, deepsilver, magma sea | CavernBreached 1 and 2; shaft sealed by doors; squad on duty; DeepsilverMined ≥ 5; DeepStirred 1; MonsterEmerged; surface smelt and forge; channel over magma; magma_smelter, magma_forge, magma_kiln built; magma work orders without fuel; no dwarf burned; magma fluid total unchanged |
| `defence_year` | the three-year economy fortress at peril 2 (seed `defence-year`) for two years, with a defence added by command: a kill corridor before the gate's north door with a cage, a weapon and a stone-fall trap, a drawbridge at its mouth on a lever in the hearth hall, raised behind a raid in the corridor, a barracks and an archery range for the squad | the works built; the lever linked, the bridge raised and lowered; a squad of three kept, a soldier fallen in a fight counting; `TrainingSession` and a soldier's weapon skill risen; a trap triggered, a creature caged or killed by a trap; over eight seeds (`defence_year_seeds`, performance tier, judged on the mean over eight cadences of the script), the announced raid `repelled` or `wiped` on at least five, and a hostile killed by a soldier on at least four; the gate locked under every hearth alert; a trap rearmed, and a jammed trap cleaned; no script command rejected; no dwarf death but in a fight (fight deaths printed) |
| `bar_opened` | a barrow opened at noon, the Hillfolk at 12 | standing 2; the opener has `opened_a_grave`; its goods lie forbidden; its keeper ignores a dwarf 3 tiles off and strikes one at 2 |
| `bar_reach` | a barrow opened at night | a dwarf 12 tiles off is attacked, one at 13 is not; the keeper never stands farther than 12 from its home, and is home after sunrise |
| `bar_door` | a shut door in the chamber's only way out | the keeper stays behind it |
| `bar_put_back` | all three goods carried back by day, one taken out again by dusk, then put back | `BarrowQuieted` at sunrise and +5, its keeper asleep; `BarrowDisturbed` at sunset and −5, its keeper up; the second time quiet with no amends |
| `bar_confirm` | the first order within a tile of a shut barrow's chamber, of each kind | `c_barrow`: No leaves those tiles out, Yes gives the order; the next such order asks nothing and the status row names its cost |

Spawned hostile gear has no ground position while carried and remains foreign. On edge departure no item retains that member as owner or carrier; worn gear and spare weapons/ammunition all leave as `left_map`, while escaped loot is destroyed once as `stolen`. Death transfers all gear to the unowned corpse instead. Departing Wildwood guards take their spare daggers and arrows with them.

A thief spotted by a creature or trap after pickup ends as looted when it escapes; spotting before pickup ends as withdrew. Loot held by a wiped party does not qualify; an empty member cannot report another member's carried loot. Unconscious survivors trigger retreat rather than a wiped ending. An earlier member escape remains looted after save/load even if all remaining members die.

A raid already at the reachable hearth of an empty fortress loiters after its arrived-goal idle interval, loots if it can, and ends within three days. Unrelated terrain changes preserve its loiter deadline. Retreat destinations remain stable across a change in the nearest-edge geometric tie; after a stalled interval members try the nearest reachable exit on any edge, with tile-index ties. A thief enclosed after theft and an unconscious surviving raider both depart by the retreat deadline, emitting one ending with the actual escaped-loot outcome. A save during arrived-goal idle or retreat preserves the clocks, route choice and subsequent world hashes.

A scheduled ambush on a flat-test map gives no edge arrival announcement; its warriors and archers are hidden from the compositor and soldier target acquisition outside spotting range. The first creature or trap spotting emits exactly one `AmbushSprung`, focused on the leader, reveals the whole party and enters engage. Later members arrive revealed. Saving before or after spotting preserves visibility, pending arrivals and world hashes, without a second announcement; ordinary raid arrivals remain announced.

## 19 Defense

| id | Scenario | Expected |
|---|---|---|
| `df_release_cage` | trap captures a trollkin; occupied cage installed as furniture; `ReleaseCage` | creature positioned beside the cage; item, building and creature occupancy cleared |
| `df_trap_upkeep` | real weapon-trap crossings jam it; cleaner works; spent stone trap receives a replacement block | `TrapJammed`, completed `clean_trap`, armed weapon trap; completed `rearm_trap` and `TrapRearmed` for the stone trap |
| `df_stone_fall` | goblin walks over an armed stone-fall trap | `TrapTriggered`; damage to a part; `spent`; rearm job |
| `df_cage` | trollkin over a cage trap | caged (size 150 ≤ cap); wyrm over it: nothing |
| `df_plate_bridge` | plate linked to a bridge, goblin steps on the plate | bridge raises after `LINK_DELAY_TICKS` (+ up to 9) |
| `df_dwarf_safe` | dwarf walks over the fortress's traps in `enemies` mode | nothing triggers |
| `df_retreat_tile` | hearth hall unreachable | civilians retreat behind the nearest door |

## 20 Trade

| id | Scenario | Expected |
|---|---|---|
| `td_schedule` | 2 years | Hillfolk day 5–18 of summer year 1; Wildwood autumn year 1; Mountainhome spring year 2 |
| `td_no_depot` | no depot | `CaravanWaiting`; leaves after 3 days; reputation −2 |
| `td_depot_across_channel` | a depot across a channel two levels deep from the caravan's edge; then a floor span planned across it in one go, and a builder on the depot's bank | `CaravanWaiting { reason: unreachable }` naming the depot and the edge, its focus the channel's edge on the caravan's side across from the depot and its `depotSide` the depot's bank; the span's middle refused out of order, accepted in order; its floors built from the builder's bank, none unheld; the caravan reaches the depot, and its `CaravanAtDepot` note names it |
| `td_offer` | the worked example in `balance.md` (30 fine stone crafts and 42 lavish meals for goods priced 2,000) | accepted; reputation rises; with 41 meals refused, shortfall 12 |
| `td_wood_penalty` | offer 3 oak chairs to the Wildwood | reputation −6; trade still accepted if value suffices |
| `td_attack` | kill a merchant | `CaravanLost`; reputation −60 (−50 for the killing, −10 for the lost caravan); no caravan for 2 years |
| `td_requests` | request iron bars from the Mountainhome | its next caravan carries ≥ 5 iron bars |

Long fortress fixtures select trade quantities against the integer available offer budget before applying the merchant margin. A fractional available valuation cannot pay a larger rounded integer requirement: with 3.9 marks available, an offer requiring 4 marks is unaffordable, so select a smaller quantity. The three-year fortress must complete a trade with every visiting caravan.

## 21 Immigration

| id | Scenario | Expected |
|---|---|---|
| `im_guaranteed` | year 1, hall spirit 30 | waves at summer and autumn regardless |
| `im_threshold` | year 2, spirit 50 vs 60 | 50: `ImmigrationSkipped { spirit }`; 60: a wave with probability ~70% (over 100 seeds: 58–82) |
| `im_cap` | cap 20, population 20 | skipped `cap` |
| `im_composition` | fortress with every profession but the medic | ≥ 1 medic in the next 2 waves (over 20 seeds, ≥ 75%: the uncovered medic weighs 3 of 20 among the 18 professions, about 83%, against about 47% unweighted) |

## 22 Pathfinding

| id | Scenario | Expected |
|---|---|---|
| `pf_ramp` | ramp between two levels | path exists both ways; large creature uses it; stairs refused for `large` |
| `pf_corner` | diagonal past a wall corner | not taken |
| `pf_labels` | wall off a room | labels differ; open a door → equal after the next tick |
| `pf_budget` | 500 simultaneous requests | all served within 30 ticks; no tick exceeds the node budget |
| `pf_water` | corridor with water level 4 | impassable for walkers; level 3 passable at ×2 cost |

## 23 Rendering and 24 UI (manual and snapshot tests)

| id | Scenario | Expected |
|---|---|---|
| `rd_snapshot_surface` | render a fixed seed's surface at z=32 | cell buffer matches the stored golden (glyph, fg, bg) |
| `rd_levels_below` | open shaft 3 deep | cell shows the floor 2 below dimmed twice; 3 below shows abyss |
| `rd_overlay_priority` | designation over a creature | creature glyph wins; bg tinted |
| `ui_keymap_parity` | every UI action | reachable by a key and by a mouse path (checklist in the keymap table) |
| `ui_danger_pause` | `RaidArrived` | speed 0; view centered on the edge |
| `ui_hints_once` | trigger `hint_still` twice | shown once; saved as shown |

## 25 Runecraft

| id | Scenario | Expected |
|---|---|---|
| `bone_raise` | a caller of an engaged raid with a wand of raising, a dead goblin warrior in its cap 4 tiles off, a fortress dwarf far to the east | one `Raised` with `first`; the corpse is gone and the risen wears the cap, holds no weapon, has no party and fades within a day; 3 rune spent; it walks east; struck down it leaves one `bone_pile` and the cap, and no corpse. A party in `loiter` raises too, one in `approach` does not |
| `bone_caps` | six bodies about one caller, its risen killed as they stand | never more than `MAX_SUMMONS_PER_CASTER` at once; four raisings, then its rune is spent |
| `bone_not_raisable` | the bodies of a dog, a troll and a restless dead, a dwarf's child, a warrior in a box, a warrior left to rot | none can be raised; a warrior on the ground can, until it is bones |
| `bone_caller_dies` | the caller dies; is caged; is gone from the map | its risen has faded within the hour each time, and one `RisenReleased` gives the reason; the dead caller's wand carries no spell |
| `bone_dwarf` | a dead dwarf is raised and its caller killed | no slab can name it while it walks; its skeleton bears its name and the tick it died; it is buried in a coffin and its epitaph is of its own death |
| `bone_hall_cannot` | a dwarf with runecraft 10 and rune to spare holds a whole wand of raising | `magic.canCast` is false; no recipe makes one |
| `bone_who_comes` | the makeup of raids and sieges by schedule peril and year; a bone-caller spawned | one bone-caller, the last member, at schedule peril 4 from year 3; none at a lower peril, earlier, or in an ambush, a thief's party or bandits'; it carries a wand of raising, a dagger, a cap and a jerkin and `BONECALLER_RUNE` |
| `bone_no_draw` | the same siege planned in year 2 and in year 3 at schedule peril 4, and in years 3 and 9 at schedule peril 3 | every other member keeps its tile and its tick, and the random streams stand alike; the bone-caller comes `ARRIVAL_TICKS` after the first; at schedule peril 3 the two plans are the same |
| `bone_save` | a save and a load with a risen dwarf walking | the same world hash 200 ticks on |

## Performance

| id | Scenario | Expected |
|---|---|---|
| `perf_reference` | the reference fortress, 2,000 ticks at 4× headless | average tick ≤ 12 ms on CI (2× budget); worst ≤ 40 ms |
| `perf_gen` | standard world + local map | ≤ 4 s combined on CI |
| `three_years` | the three-year economy fortress, 3 years (`test/perf/three_years_main.test.ts`) | runs in the performance tier (`npm run test:perf`); deterministic guarantees (mood floor, no spiral, caps) and balance measurements |

## Traceability

Every bullet of the original brief maps to tests: world map (`wg_*`), 3D map and digging (`tr_*`, `pf_*`), water and lava (`fl_*`, `ma_*`), minerals and smelting (`tr_dig_room`, `ws_fuel`, `ws_steel`, `ws_magma`), animals/plants/hunting/gathering/farming/domestication (`an_*`, `pl_*`, `fo_*`), weather and seasons (`we_*`, `fl_freeze`), fighting (`cb_*`), health and medicine (`he_*`), cave monsters and raids (`th_*`), traps and defense (`df_*`, `bd_bridge`, `bd_floodgate`), storage and buildings (`it_*`, `bd_*`), jobs and priorities (`jb_*`), professions (`ws_*`, `st_*`), rooms and comfort (`bd_room_tiers`, `dw_sleep`), happiness without spirals (`mo_*`), embark loadout (`core_*` default embark, embark UI checklist), immigration (`im_*`), caravans (`td_*`), browser controls and ASCII (`rd_*`, `ui_*`).
