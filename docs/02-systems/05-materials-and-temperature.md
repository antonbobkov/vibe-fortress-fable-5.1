# 05 Materials & Temperature

**Owner:** `systems/materials` · **Depends on:** [`../01-architecture/content-pipeline.md`](../01-architecture/content-pipeline.md), [04-fluids.md](04-fluids.md), [06-weather-and-seasons.md](06-weather-and-seasons.md), [03-terrain-and-mining.md](03-terrain-and-mining.md)

## Purpose

Be the one place that knows what matter is and how hot it is. Provide material properties to every system, compute the temperature of any tile on demand, keep the small set of hot and cold sources, run fire, and trigger freezing, thawing and melting.

## Concepts

- **Material**: a row of the materials table with a class and properties. Classes: `stone`, `soil`, `ore`, `gem`, `metal`, `wood`, `plant`, `leather`, `cloth`, `bone`, `shell`, `glass`, `ice`, `meat`, `liquid`, `obsidian` (stone but magma-safe and sharp), `ward` (wardstone, the sealed vaults' shell: a natural stone nothing that draws on stone draws, [03](03-terrain-and-mining.md) § Sealed vaults).
- **Property**: `value` (marks per unit), `density`, `hardness` (dig time and weapon quality), `sharpness` (edge damage), `meltsAtC`, `burnable`, `burnTicks`, `magmaSafe` (derived: `meltsAtC > MAGMA_C`), `color`, `glyph`.
- **Temperature**: an integer in °C computed for a tile from its environment. Not stored per tile except for overrides.
- **Source**: a tile with a `tempOverride` contribution: magma (+), warm springs (+), fire (+), snow (−, weak).
- **Fire**: a state on burnable tiles with a timer.

## Rules

### Material properties

Loaded into typed arrays at `init` for hot use: `hardnessOf[idx]`, `meltsAtOf[idx]`, `burnableOf[idx]`, `valueOf[idx]`. Everything else is read from the registry row when needed. Derived tables: `materialsByClass`, `oreYields` (ore index → list of `{ metal, count }`), `alloyInputs`.

Quality interactions used elsewhere: weapon damage multiplier by metal tier (16), armor value by metal tier (16), item value (13), room value from smoothed stone by material value (14), dig time by hardness (03).

### Temperature model

`temperatureAt(i)`:

```
(x, y, z) = unpack(i)
if outdoor(i) or (lit(i) and not skylit(i) and not by a lamp alone):  base = surface                    // cached 06 temperature, or fallback
else:
  depthBelowSurface = surfaceZ(x, y) − z
  if depthBelowSurface ≤ NEAR_SURFACE_DEPTH:
      base = surface + trunc((UNDERGROUND_BASE_C - surface) * depthBelowSurface / NEAR_SURFACE_DEPTH)
  else:
      base = UNDERGROUND_BASE_C + max(0, (DEEP_HEAT_START_Z − z)) × DEEP_HEAT_PER_Z
return base + tempOverride(i) × 5 + buildings.warmthAt(i) (14: HEARTH_WARMTH_C inside the built hearth's HEARTH_HALL_SIDE square, PYRE_WARMTH_C by a pyre on fire)
```

`surface` is 06's cached surface temperature, or `SURFACE_FALLBACK_C = UNDERGROUND_BASE_C` when 06 is absent. A covered tile one or two levels below its column's surface follows the surface: in a −12 °C winter it is −5 °C one level down and 2 °C two levels down, and on a −18 °C night −9 °C and 0 °C. From `NEAR_SURFACE_DEPTH` levels down a tile is `UNDERGROUND_BASE_C` in every climate and every season, which is the depth a cave crop needs to grow through a cold winter (07 § Growth). A `skylit` tile (03 § Outdoor and lit: daylight through glass floors) is lit but covered: it follows the near-surface blend and the deep base like any covered tile, its depth counted from the glass floor, the column's highest solid tile. So a greenhouse one level under a skylight in a −12 °C winter is −5 °C, two levels down 2 °C, and from `NEAR_SURFACE_DEPTH` down `UNDERGROUND_BASE_C`; the day's swing of the surface reaches it in the same proportion; the hearth's square adds `HEARTH_WARMTH_C` and a magma channel its override, as anywhere. A tile that only a glowstone lamp lights (14 § Special buildings: no crop light of its own, `buildings.cropLitAt`) is no such tile: it is as warm as a dark one, so glowcap under its lamps grows all winter from `NEAR_SURFACE_DEPTH` levels down. Every other `lit` tile (a cave mouth, a hall lit through an opening) takes the surface temperature. A forced tile temperature, set by the test/debug `forceTemperature(tile, c)`, takes precedence over the model and is saved; `null` releases it.

`tempOverride` is an `Int8` per tile written only by this system: the sum of source contributions in units of 5 °C, clamped to ±120 °C. Sources:

- Magma tile: +`MAGMA_OVERRIDE` at the tile, +`MAGMA_OVERRIDE / 2` at distance 1, +`MAGMA_OVERRIDE / 4` at distance 2 (Chebyshev distance on the same level and the level above).
- Burning tile: +`FIRE_OVERRIDE` at the tile, half at distance 1, on its own level and the level above; no distance-2 fire contribution.
- Warm spring (`gemsprings`): +`SPRING_OVERRIDE` on its tiles.
- Snow-covered tile: −`SNOW_OVERRIDE` at the tile.
- A rime wyrm (18 § Great beasts, `ColdMoved { id, tile, radius }`): −`COLD_OVERRIDE` on every outdoor tile within `radius` of its tile, on its level and the ones beside it. Its reach is queued each time it moves, and once more when it is gone; `colds` in the state holds it, omitted when there is none.
- Ice construction (a constructed `wall` or `floor` of material `ice`, § Ice constructions): −`ICE_OVERRIDE` at the tile and at Chebyshev distance 1, on its own level only. Two ice walls beside a tile make it `ICE_OVERRIDE × 2 × 5` °C colder.

On the first materials tick, compute the reach of all magma and warm spring source chunks and save `started`. On `FluidsChanged`, compare the named chunks' magma index signatures; only a changed magma signature queues recomputation of that chunk, its eight same-level neighbours and the nine above. Water alone queues nothing. Fire changes queue their reach; an ice construction built or removed (`TilesChanged`) queues its reach the same way; `SnowCoverChanged` queues its named chunks. At the next materials tick, clear and rebuild each queued chunk's summed contributions, clamped to ±24 override units (±120 °C).

### Uses of temperature

| Consumer | Reads | Effect |
|---|---|---|
| 04 fluids | outdoor water tiles vs `FREEZE_C`/`THAW_C` | Ice |
| 07 plants | tile temperature vs crop range | Growth or dormancy; frost kills surface crops below `FROST_KILL_C` outside their growing seasons |
| 10 dwarves | tile temperature of the dwarf's position; the wagon's tile | Comfort need and outdoor thoughts (15); idling and floor sleep go under cover while the wagon is colder than `COLD_SHELTER_C` (10 § Behavior selection) |
| 17 health | tile temperature | Heat stroke above `HEAT_INJURY_C`, frostbite below `COLD_INJURY_C` (a cold-biome animal's own `coldC`), burn damage on burning tiles |
| 03 / 13 powder | tile temperature vs `POWDER_IGNITE_C` | Powder, a keg or a packed charge goes off (03 § Blasting, the hazards) |
| 12 workshops | `fluids.isMagmaAdjacent` | Magma-powered furnaces (not temperature; listed for completeness) |
| 13 items | `MagmaContact` | Melting |

### Fire

State: `burning: Map<TileIndex, { remainingTicks, spreadCooldown, set? }>`; the `burning` flag mirrors membership.

- **Ignition.** Event handlers queue magma, lightning or a dwarf's ignition for the next materials tick, ignoring wet/snow for those sources. A changed magma chunk queues its burnable cardinal neighbours and the tile above each magma tile. A burnable tile ignites when: it is adjacent (cardinal or below) to a magma tile with level ≥ 1; a `LightningStrike` names it (06); a `TileIgnited` names it (03's `ignite` job, § Fire on purpose); a `Mishap` names it (25: a sanctum's `fire` beside its rune circle, or the tile of a creature struck by a `blaze` weapon; queued like lightning); a burning neighbor spreads to it; a creature carrying a burning status enters it (not in version 1); or a magma-adjacent wooden construction is built (14 warns and refuses unless the player confirms).
- **Burnable tiles.** Natural `tree`, `sapling`, `shrub`, grass floors and peat burn only outdoors; a tree, sapling or shrub whose `plants` row is tagged `fireproof` (`salt_crust`, a crust of salt) never burns. Constructed wood burns anywhere. Rock and ore never burn: a coal seam is not burnable, though its mineral is tagged `fuel`. Items on a burning tile burn individually but do not make the tile burnable; cave flora is not burnable. Tiles with `wet` or `snow` flags are not ignitable by spread, only by magma or lightning.
- **Burning.** All burning-flag changes happen in the materials tick and mark connectivity dirty. A tile that is no longer burnable goes out without ash. A plant tile whose material has no burn duration uses `PLANT_BURN_TICKS = 300`; wood keeps its own material duration. Each materials tick (every 10 ticks): `remainingTicks −= 10`. When it reaches 0: a tree becomes `floor` with `ash` (grass cleared); a sapling or shrub becomes `floor` with `ash`; a grass floor loses `grass` and gains `ash`; a wooden construction is removed through `terrain.setKind` as if deconstructed with no item returned: it leaves a `floor` of the wall beneath it, natural or built, else the floor it was built on, else `open` (03 § Tile transitions), and a floor so left goes out with `ash` (support re-check follows). `ash` blocks grass regrowth and planting for `ASH_DURATION_DAYS` (07 clears it).
- **Spread.** Each materials tick, each burning tile with `spreadCooldown == 0` tries each cardinal neighbor and the tile above: if burnable and not burning, ignite with `FIRE_SPREAD_PERMILLE` (`FIRE_SPREAD_WET_PERMILLE` under rain). A tile whose material carries the tag `fire_resistant` (`ironwood`) is ignited with that chance divided by `FIRE_RESIST_DIVISOR` (rounded down); it burns for its material's `burnTicks` (1200), so once alight it burns long. After trying, `spreadCooldown = FIRE_SPREAD_COOLDOWN`.
- **Items.** Items on a burning tile whose material is burnable are destroyed after `ITEM_BURN_TICKS`; non-burnable items survive (a coal ore item survives; a `coal` or `charcoal` bar burns). Items *in containers* on a burning tile: the container burns if burnable, and then its contents follow the rule.
- **Creatures.** A creature on a burning tile receives `BurnDamage { id, amount }` every materials tick (17 applies it as burn wounds to random parts). Creatures avoid burning tiles in pathfinding (22 reads the flag). Dwarves leave a burning tile, and burnable ground beside one, for ground that cannot burn (10 § Behavior selection); other creatures do not.
- **A set fire** (T-1563). `TileIgnited` with `set: true` (18 § Siege breakers, Wrecking: raiders put a torch to a building or a pile of goods; 18 § Great beasts: a hoard drake breathes on one, or on whoever fights it, 16 § Ranged resolution) lights the floor tile at the next materials tick whatever lies under it, unless water stands on it: it is the thing that burns, not the ground (`BurningState.set`). It burns `SET_FIRE_TICKS`, spreads to nothing, and does to the items and creatures on its tile what any fire does; rain and water put it out, with no ash. Burnt down, it clears the tile's grass and leaves `ash`; the tile itself stays. It starts with `FireSpread` and ends with a `FireOut` marked `set`, and neither is announced: 18 says what burns.
- **Extinguish.** Rain (06 weather is `rain` or `storm`) gives each outdoor burning tile a `RAIN_EXTINGUISH_PERMILLE × MATERIALS_CADENCE` draw per materials tick to go out early with no ash. Water at level ≥ 1 on a burning tile puts it out immediately. Fire never burns underground except on wooden constructions and items, which spread only along other wooden constructions.

Fire is a hazard of magma, lightning and carelessness, and since Making Do a tool: a dwarf with a firebrand can set one on purpose (§ Fire on purpose). It is not a weapon system: the fire is not choosy.

### Fire on purpose

- `TileIgnited { tile, dwarfId }` (03's `ignite` job, or a blast's burnable ground with `dwarfId` 0, 03 § Blasting) queues the tile for ignition at the next materials tick, as a `LightningStrike` does, and it burns by every rule of § Fire: spread, rain, ash, dwarves stepping off burning ground. A tile that stopped being burnable before the tick does not ignite.
- The announcement is the ordinary `FireStarted` alert.
- With `set` it is a raider's torch or a drake's breath and follows § Fire, A set fire, instead.

### Ice constructions

- A constructed `wall` or `floor` of material `ice` (built of a `stone_block` of `ice`, 03 § Ice harvesting) is a cold source (§ Temperature model). This system keeps `iceBuilt: Map<TileIndex, builtTick>`: on `TilesChanged`, a tile that is now an ice construction and not in it joins it with the current tick, and a tile in it that no longer is one leaves it; either way its reach is queued for override work, as a fire's is.
- Underground (not `outdoor`) an ice construction melts `ICE_CONSTRUCTION_DAYS` days after it was built: a `DayPassed` marks the day due, and the next materials tick removes every underground ice construction whose days are up. Outdoors it melts on the first materials tick its tile is above `THAW_C`, measured without the cold of the ice constructions (the weather melts a wall of ice; its own cold does not keep it). It is removed through `terrain.setKind` as a burned wooden construction is: a wall or floor of ice leaves a `floor` of the wall beneath it, natural or built, else the floor it was built on, else `open` (03 § Tile transitions), with no item and no water. 14 drops the construction with its tile.
- Rot stops below `FREEZE_C` (13), so a larder walled in ice keeps its meat until the walls melt, and a gate walled shut with winter ice holds a raid until spring opens it.
- When ice melts, `IceMelted { tiles[] }` names the tiles of that materials tick, at most once a day (the day of the last one is saved as `iceMeltedDay`): the note "The ice walls of {place} have melted.", `{place}` the zone on or beside the first tile, else "the surface" or "the halls". 13 re-reads its rot speeds on it.

### Melting

On `MagmaContact { entities }`, for each item: if `meltsAtOf[material] ≤ MAGMA_C` the item is destroyed with `ItemMelted { id }` (13 handles the destruction); otherwise it is unharmed and can sit in magma (magma-safe stone, obsidian, metals with a high melting point per the metals table). The same check governs buildings: 14 refuses to complete a construction or mechanism in a magma-exposed position unless every material is magma-safe, and destroys non-magma-safe buildings on contact.

### Warm springs

`gemsprings` places 2×2 water tiles flagged as springs in terrain generation; this system keeps them in `warmSprings: TileIndex[]` and applies `SPRING_OVERRIDE`. They never freeze and give a mild comfort bonus to dwarves standing adjacent (15 thought `warm_spring` on the `DwarfNearSpring` event emitted by 10).

### Smoke

A craft job that burns a fuel tagged `smoky` (`peat_brick`, `dung_cake`: 12 § Fuel) makes its workshop smoky for `SMOKE_TICKS`: 12 emits `SmokyFuelBurned { workshopId, tile }` when the job completes, `tile` the workshop's centre, and this system records `smoke: Map<TileIndex, untilTick>` keyed by that tile (a later job renews it). Every fortress dwarf within `SMOKE_RADIUS` (Chebyshev, same level) of the centre when the job completes gets `smoky_hall` (15). `materials.isSmoky(i)` holds for the tiles within `SMOKE_RADIUS` of a smoky workshop on its level while the smoke lasts, and 23 draws them with the `smoke_bg` tint, as it draws mist. The record is per workshop, not a per-chunk counter; an expired entry is dropped on the next materials tick. A `SmokyFuelBurned` with a `dwarfId` is a candle's tallow smoke (10, 14 § Candle stands and lanterns): it is that dwarf's thought alone, and this system records nothing for it.

## State

- `tempOverride` grid (owned here, stored in `Map3D`).
- `burning` map; `warmSprings`; `magmaSourceChunks` (chunks containing magma, maintained from `FluidsChanged`).
- `magmaSignatures` per source chunk; `pendingChunks` for override work; `started` for initial source computation; `forced` tile temperatures; `pendingIgnite` tiles and `itemBurn` timers.
- `smoke`: each smoky workshop's centre tile and the tick its smoke clears (§ Smoke); omitted from the save when empty.
- `iceBuilt`: each ice construction and the tick it was built, ascending pairs; `iceDayDue` (a `DayPassed` came and the next materials tick checks the underground ice); `iceMeltedDay` (§ Ice constructions). Each omitted when empty, false or unset.
- Property typed arrays (rebuilt from the registry on load; not saved).

## Interfaces

### Reader

- `materials.temperatureAt(i)`
- `materials.seasonTempRangeAt(i, season?)` — the tile's temperature at the coldest and at the warmest hour of a clear day of a season (the current one when none is given): `temperatureAt(i)` with 06's season day range (the least and the most of a clear day of the season, from 06's reader) in place of the hour's surface temperature (the hour's, with no 06), the same however the hour stands; a pinned tile's both ends are its pin
- `materials.surfaceTempC()` — the surface temperature this system is using (06's, or its own fallback when 06 is absent)
- `materials.isWarmSpring(i)` — the tile is a warm spring
- `materials.isSmoky(i)` — the tile is within `SMOKE_RADIUS` of a smoky workshop on its level (§ Smoke); `materials.smokyTiles()` — every tile `isSmoky` holds for
- `materials.isBurning(i)`, `materials.burningTiles()`, `materials.burnableTile(i)` — the tile can catch fire (§ Fire, burnable tiles)
- `materials.propertyOf(materialIdx, property)` and the typed accessors `hardness(idx)`, `meltsAt(idx)`, `burnable(idx)`, `value(idx)`, `classOf(idx)`, `isMagmaSafe(idx)`
- `materials.yieldsOf(oreIdx)`, `materials.alloyInputs(metalIdx)`

### Commands

None.

### Events consumed

`FluidsChanged` (override recompute, ignition by magma), `LightningStrike`, `MagmaContact`, `Mishap` (one with a `tile`: 25's `fire` and `blaze`), `SmokyFuelBurned` (§ Smoke), `SnowCoverChanged`, `TilesChanged` (a burning tile that stops being burnable stops burning; ice constructions built and gone), `TileIgnited` (§ Fire on purpose), `DayPassed` (the underground ice's days), `WeatherChanged` (rain state for spread and extinguish).

### Events emitted

`TemperatureTick { }` (each materials tick; 04 processes freeze and thaw on it), `FireStarted { tile }`, `FireSpread { tiles[], set? }`, `FireOut { tiles[], set? }` (`set`: § A set fire), `BurnDamage { id, amount }`, `ItemMelted { id }`, `IceMelted { tiles[] }` (§ Ice constructions).

### Registrations

Overlay `temperature` (a color ramp per tile, computed lazily for visible tiles only); inspector section `tile › temperature`; announcements for `FireStarted` (alert, "A fire has started."; a fire a `LightningStrike` started is told once it spreads, § Player-facing behavior), `FireOut` (note, once a fire) and `IceMelted` (note, `announce.ice_melted`).

## Player-facing behavior

- Fire renders as `^` or `‼` in yellow-red alternating each half second on burning tiles; ash as a dark gray floor.
- The temperature overlay uses blue to red; the look cursor shows "−4 °C, freezing" in words.
- **A fire is told as one fire, not tile by tile.** A fire is the burning tiles that touch, from its first to its last; two that meet are one, and a fire that starts within `FIRE_JOIN_TILES` of a burning tile is part of that one. What raiders set fire to is no such fire: their own lines tell it (18 § Siege breakers, Wrecking).
  - **How it starts.** A `FireStarted` is an alert ("A fire has started."), unless lightning lit it: a strike's fire (a `FireStarted` within `LIGHTNING_FIRE_TICKS` of a `LightningStrike` on its tile) has no line while it is small, and a strike that lights nothing has none. A storm that harms nothing makes the storm's own line and no other.
  - **When it spreads.** At `FIRE_TOLD_TILES` tiles an alert says so, and the view goes there unless the player is in the middle of something: "The forest is burning near Bedroom #1: 40 tiles, and it goes east." (`announce.wildfire.forest`; `.grass` while fewer than `FIRE_FOREST_TREES` trees have caught). It names the zone or building nearest its first tile within `LIGHTNING_PLACE_RADIUS`, else "out in the wilds", and the side it goes to once its burning tiles lie `FIRE_HEADING_TILES` from its first on the average. The count and the side keep up with the fire where the line stands, with no flash and no pause. A fire that was told as it started keeps its one line, which takes these words.
  - **When it reaches the hall.** The first time it burns on or beside a building, a stockpile or a farm plot, one alert more: "The fire has reached Stockpile #1 (Food)." For a fire nobody was told of yet: "A fire burns at Mason's workshop #1."
  - **When it is out.** One note, when no tile of it burns, with what it took: the trees, the `FIRE_TOOK_KINDS` kinds of goods it took the most of, the rest counted, and the dwarves of the hall it burned: "The fire has burned out. It took 31 trees and 26 logs, and burned Asa, Magnar and Vidar." One that nobody was told of has this line only when it took goods or burned somebody, and says where it was. The fires that burn are saved with the interface (`UiState.fires`).

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `UNDERGROUND_BASE_C` | 10 | Constant temperature at depth (*unmeasured*) |
| `NEAR_SURFACE_DEPTH` | 3 | z-levels over which surface temperature blends into the base (*unmeasured*) |
| `DEEP_HEAT_START_Z` | 12 | Below this z, temperature rises toward the magma sea (*unmeasured*) |
| `DEEP_HEAT_PER_Z` | 3 | °C per level below `DEEP_HEAT_START_Z` (*unmeasured*) |
| `MAGMA_OVERRIDE` | 16 | ×5 °C = +80 at the magma tile (*unmeasured*) |
| `FIRE_OVERRIDE` | 12 | +60 at the burning tile (*unmeasured*) |
| `SPRING_OVERRIDE` | 5 | +25 (*unmeasured*) |
| `COLD_OVERRIDE` | 7 | −35 round a rime wyrm (*unmeasured*) |
| `SNOW_OVERRIDE` | 1 | −5 (*unmeasured*) |
| `ICE_OVERRIDE` | 2 | −10 at an ice construction and at Chebyshev distance 1 on its level (*unmeasured*) |
| `ICE_CONSTRUCTION_DAYS` | 84 | Days an ice construction stands underground before it melts (*unmeasured*) |
| `FIRE_SPREAD_PERMILLE` | 150 | Per neighbor per attempt (*unmeasured*) |
| `FIRE_SPREAD_WET_PERMILLE` | 20 | Under rain (*unmeasured*) |
| `FIRE_RESIST_DIVISOR` | 4 | A `fire_resistant` material catches spread fire at this fraction of the chance (*unmeasured*) |
| `FIRE_SPREAD_COOLDOWN` | 30 | Ticks between spread attempts (*unmeasured*) |
| `SET_FIRE_TICKS` | 150 | What raiders put a torch to burns three hours (§ Fire, A set fire; *unmeasured*) |
| `ITEM_BURN_TICKS` | 100 | *unmeasured* |
| `BURN_TICK_DAMAGE` | 6 | Damage units per materials tick to a creature on a burning tile (*unmeasured*) |
| `RAIN_EXTINGUISH_PERMILLE` | 30 | Per simulation tick, accumulated at materials cadence (*unmeasured*) |
| `ASH_DURATION_DAYS` | 28 | *unmeasured* |
| `FROST_KILL_C` | −2 | Surface crops die below this (*unmeasured*) |
| `HEAT_INJURY_C` | 55 | Heat stroke (*unmeasured*) |
| `COLD_INJURY_C` | −25 | Frostbite (*unmeasured*) |
| `SMOKE_TICKS` | 600 | How long a workshop that burned a smoky fuel stays smoky: 12 hours (*unmeasured*) |
| `SMOKE_RADIUS` | 3 | The reach of a smoky workshop's smoke and of `smoky_hall`, Chebyshev, on its level (*unmeasured*) |

Burn durations per material (`burnTicks`) and all property values are content.

## Extension points

- Stored temperature grid: if a future feature needs heat diffusion (a heated hall), replace `temperatureAt` with a grid updated by diffusion at this system's cadence; consumers do not change.
