# 07 Plants & Farming

**Owner:** `systems/plants` · **Depends on:** [03-terrain-and-mining.md](03-terrain-and-mining.md), [05-materials-and-temperature.md](05-materials-and-temperature.md), [06-weather-and-seasons.md](06-weather-and-seasons.md), [11-jobs-and-labor.md](11-jobs-and-labor.md), [13-items-and-storage.md](13-items-and-storage.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md)

## Purpose

Grow things. Trees for wood, shrubs for gathering, grass for grazing, crops on farm plots for food, drink, thread and medicine, and cave flora in the dark. Give the player a farming loop that is simple to run and rewards planning around seasons and light.

## Concepts

- **Plant kind**: `tree`, `fungus_tree` (cavern wood), `shrub` (wild gatherable), `crop` (surface farm plant), `cave_crop` (underground farm plant), `grass`.
- **Wild plant**: a tile of kind `tree`, `sapling` or `shrub` whose `material` is the material-table index of the plant species. Terrain plant facts are indexed by this material index, rather than by the plants table's index. Grass is a flag.
- **Crop**: an entity on a farm plot tile with a species, a stage and growth progress.
- **Stage**: crops have four stages `0 sprout, 1 growing, 2 ripening, 3 mature`; saplings have one long stage; shrubs are `mature` or `regrowing`.
- **Farm plot**: a zone whose tiles are farmable; each tile holds at most one crop; the plot has a crop choice per season.
- **Light rule**: surface species need `lit` tiles; cave species need dark tiles. This is the whole reason underground farming works in winter and surface farming does not. Glowcap also needs a glowstone lamp over its dark tile.

## Rules

### Species table (content) and the properties used here

`kind`, `growSeasons` (surface species; cave species have no growing season, but still need `minC ≤ temperatureAt(tile)`), `stageDays` (days per stage at 100% growth), `minC`, `maxC`, `light: sun | dark | any | glow`, `yieldItem`, `yieldCount: [min, max]`, `seedItem` (always the `seed` item type with the species as material), `secondaryYield` (for example `flax` → `flax_fiber` plus a seed-cake food unit), `straw` (crops: straw items each harvest drops), `tags` (`ash`: sown only on ash; `stings`: 09; `fireproof`: the tile never burns, 05 § Fire), `graze` (shrubs a tame grazer eats), `logs` (trees), `regrowDays` (shrubs), `wildSeedPermille` (chance a gathered wild shrub gives a seed), `biomes` with weights, `caverns` with weights, `convert` (the plants placed by 03's conversions, stage 10, `plants.md` § Conversions), `glyph`, `fg`.

The species fixed by this design (properties in `plants.md`):

- Trees: `oak`, `pine`, `birch`, `willow`, `yew`, `ash`, `maple`, `ironwood` (converted, never regrown); fungus trees: `tower_shroom`, `stalk_fern`.
- A rare cavern shrub: `glowcap_patch`.
- Shrubs: `bramble` (berries), `brightleaf` (medicine herb), `nutbush` (nuts), `wild_barley`, `wild_strawberry`, `wild_flax`, `sunfruit` (savanna), `frostberry` (tundra and taiga); converted shrubs: `reed_bed`, `barrel_cactus`, `wild_nettle`, `wild_rye`, `rock_lichen`, `wild_wyrmtongue`, `salt_crust` (a crust of salt, a shrub that is not a plant: it is gathered, regrows and is grazed as a shrub is, and never burns); cavern shrubs: `dimcap_patch`, `pale_bell_patch`, `sweetroot_patch`, `cavewheat_patch`, `sporecloth_patch`.
- Surface crops: `barley` (ale, flour, straw), `turnip`, `cabbage`, `strawberry` (food and wine), `flax` (fiber and seed oil), `pumpkin` (autumn), `hops` (improves ale), `rye` (the cold region's grain: it grows from −2 °C in spring, summer and autumn, where barley's 4 °C fails; black ale, flour, straw), `nettle` (a fiber crop: its harvest is `fiber` of `nettle_fiber`), `wyrmtongue` (sown only on ash; a seasoning; emberwine).
- Converted plants: the shrubs and the tree above marked converted are placed at generation only, by 03's conversion passes (03 § Local map generation, the conversions at the end of stage 10), never by the biome weights of stage 9 or by regrowth, so a map without them and its regrowth draw the same numbers. No ironwood sapling ever grows by itself: an ironwood felled is gone.
- Cave crops: `dimcap` (food and dimcap ale), `cavewheat` (flour, cavewheat beer and straw), `pale_bell` (bellwine), `sweetroot` (food and rootwine), `sporecloth` (thread), `glowcap` (rune, by way of the laboratory).

### Growth

Growth is accumulated once per game hour (this system's cadence) for every crop and sapling:

```
growthPerHour(plant, tile) =
  if not seasonAllows(plant, season) or not lightOk(plant, tile) or not tempOk(plant, tile): 0
  else BASE_GROWTH × weather.growthModifier() / 100        // growthModifier includes season and weather; 100 = normal
```

A stage is `stageDays × HOURS_PER_DAY × BASE_GROWTH` units long; when the accumulator crosses it the stage advances and the accumulator keeps the remainder. Stage 3 begins after three stage lengths, but its accumulator continues through the fourth. A crop is ready only once the mature stage has completed, after four stage lengths at normal growth; `plants.cropReady(tile)` is the readiness query used by harvest jobs, harvest designation and the mature-crop blink. Cave crops use a growth modifier of 100 in every season and ignore weather, but not temperature: a cave plot one or two levels below the surface in a cold region falls under a crop's `minC` in winter, and its crops stand still (dormant, not dead) until it warms, while a plot `NEAR_SURFACE_DEPTH` or more levels below the surface stays at `UNDERGROUND_BASE_C` all year (05 § Temperature model). A dimcap or cavewheat plot (`minC` 2) one level down in a taiga winter, with the surface at −12 °C, is −5 °C and does not grow; two levels down it is 2 °C at that surface temperature and below 2 °C on colder nights.

- `seasonAllows`: surface crops grow only in their `growSeasons`; outside them they are dormant (not dead). Outside their growing seasons, `temperatureAt(tile) < FROST_KILL_C` kills surface crops (`CropDied { reason: frost }`), which clears the tile for spring.
- `lightOk`: `sun` needs crop light; `dark` needs it clear; `glow` needs it clear and the tile under a lamp (`buildings.lampCoveredAt`) or in the 3×3 of a creature that wears a piece with a `light` effect (25 § Enchantments in combat: the `glowing` stone), on the same level; `any` ignores both. A worn light is read only here, at the hour's growth of a `glow` crop on a dark tile with no lamp: it moves with its wearer, so a glowcap under a glowing dwarf standing still grows and stops when the dwarf walks on; it does not make a plot a glow plot (§ Farm plots), set the `lit` flag or touch the lamp coverage of 14. Last, the beetle jar: a `glow` crop on a dark tile with no lamp and no worn light is lit when the tile is beetle-lit, one of its four cardinal neighbours on its level holding a built cage building whose occupant's species has the flag `glows` (the `glow_beetle`; `buildings.beetleLitAt`), and a beetle-lit tile grows at `BEETLE_GROWTH_PERCENT` of the rate (`growthPerHour` × `BEETLE_GROWTH_PERCENT` / 100, rounded down). Beetle light is crop light only: it sets no `lit` flag and gives no comfort. `buildings.cropLitAt` reads the original light bit recorded under lamp coverage, otherwise the `lit` flag; lamp comfort light does not alter crop eligibility. A crop whose light is wrong, such as a glowcap that loses its lamp, stops growing and does not die.
- `tempOk`: `minC ≤ temperatureAt(tile) ≤ maxC`.
- Heatwave wilting (06): each heatwave hour a surface crop at stage ≥ 1 loses one stage with `WILT_PERMILLE`.

### Under a skylight

- A surface (`sun`) crop on a `skylit` tile (03 § Outdoor and lit: under glass floors) ignores `seasonAllows`, uses a growth modifier of 100 and ignores weather, as a cave crop does; it still needs `minC ≤ temperatureAt ≤ maxC`. Outside its seasons it is not killed by frost, and heatwave wilting passes it by. The plot of such tiles is a surface plot (its tiles are `lit`), and `Shift+A` on it fills every season.
- The greenhouse is these rules with 05's. One level under a skylight in a temperate winter a plot is 3 °C on the day's mean and −1 to 7 °C over the day: cabbage (`minC` 0) grows nearly every hour and ripens before spring; barley and flax (`minC` 4) grow only in the warm afternoons, under half the hours, and do not ripen in the winter. Inside the hearth's square it is 2 °C warmer and barley grows most hours. Beside a magma channel anything grows. Three levels down every surface crop grows every hour of the year at `UNDERGROUND_BASE_C` (strawberries in winter). The scenario `pl_greenhouse` holds these.

### Farm plots

- A `farm_plot` zone can be drawn over tiles that are `floor` with material class `soil`, or with the `mud` flag, or cavern `cave_loam`. Tiles that do not qualify are excluded from the zone and shown in red during placement.
- `SetPlotCrop` accepts 0 for none, or a known farmed plant id or nonnegative integer index; malformed or unknown choices reject as `not_found`, a mismatched light requirement rejects as `light_mismatch`, and a crop sown only on ash (wyrmtongue) rejects as `not_on_ash` unless every tile of the plot is an ash tile (§ Ash). The four-slot zone setting uses this same validation for every slot before storing the normalized indices.
- Settings: one crop per season (four plant indices under `Zone.settings.crop_per_season`, 0 = none), each `none` or a species whose light requirement matches the plot (the UI filters: a plot with any tile in crop light (`buildings.cropLitAt`) is a surface plot; a plot with none is a cave plot, and a glow plot when every one of its tiles is under a lamp or beetle-lit (`buildings.beetleLitAt`, § Growth); mixed plots are refused). `dark` species grow on cave and glow plots, `glow` species only on glow plots, `any` species on all three. One lamp in the middle of a 3×3 plot gives eight planted tiles, since the lamp stands on the ninth.
- A plot tile that a built building covers, that has stopped qualifying (its floor opened by a channel, so that nobody can stand on it, or a blast or a construction taken down over stone, which leaves a floor of the stone beneath: 03 § Tile transitions), or that is flooded to level ≥ 4 (where a crop dies, below), is not plantable: the producer creates no `plant` job for it and cancels one it made. The tile stays in the plot, and is planted again once it qualifies. A `plant` job that nobody has taken up is cancelled (`crop_changed`) when its crop is no longer the plot's this season (the season has turned, or the player has chosen another), and made again for the new crop. The plot's panel counts such tiles apart from its empty ones, with why (`panels.md` § Zones).
- Each hour, for each plantable plot tile without a crop, if the season's species is set and a seed exists in a stockpile or on the ground (13 `findItem(seedItem)`), and, for a surface crop on a tile that is not skylit, the crop sown today still ripens before its seasons end (`ripeningOutlook`, as the plot panel's note reckons it, at the region's own growth for each season (06's `weather.seasonGrowth`: under a `frostmarrow` spring and autumn grow nothing): a crop too late is not sown and its seed is kept for a season it can ripen in), the plants job producer creates `plant { tile, species }` (labor `farming`, skill `farming`). The seed counted for each tile is one not reserved (`items.countAvailable`) and not promised to another `plant` job: a job whose seed a farmer has already reserved is not taken off the count again, only one that has not reserved its seed yet, and the rest of a stack a job holds (below) is counted for the plot's other tiles (T-1252). If no seed is left for a tile, the plot is marked `needsSeeds` with a note, once a season, or once a year while some of its tiles hold a crop or a `plant` job (a plot that is growing what seeds it had is told once, not each season), `PlotNeedsSeeds`, which counts the plot's tiles that have a `plant` job (`planting`) and those left without a seed (`waiting`).
- `plant` job: fetch the seed (the job reserves the whole stack it finds and carries it, sowing from the bag: one seed is consumed and the rest of the stack is left on the tile, free, for the next tile's job), walk to the tile, work `PLANT_TICKS` (skill-scaled), consume the seed, create the `Crop` entity at stage 0.
- Fertilizer: a plot's `fertilize` setting (§ Fertilizer).
- `harvest` job: created for crops with their fourth stage complete when `autoHarvest` (11 standing order) is on, or when the player designates harvest. A harvest the player cancels takes its mark off with it, and a mark taken off, or the standing order turned off with no mark, cancels the harvest nobody has taken up. Work `HARVEST_TICKS`; spawn `yieldCount` of `yieldItem` (rolled, +1 per 5 farming skill levels, capped at `yieldMax + 2`) and `SEEDS_PER_HARVEST` seeds, one more with `SEED_EXTRA_PERMILLE` (the plants rng), plus the secondary yield only when no registry recipe produces that item (workshop conversions such as flour are not free harvest drops), and, for a crop row with a `straw` count (barley, rye, cavewheat: 1), that many `straw` of the crop's own material beside the seed, whatever recipes exist; destroy the crop. Straw is a `stuffing` and pallet material. Harvest by a skilled farmer gives the produce a quality tier used only for meal quality (13).
- A crop on a tile that stops qualifying (construction placed, tile dug, flooded to level ≥ 4), or that a built building nobody can step on covers (a statue; not a chair), dies, and its harvest with it.
- Removing the zone kills its crops and returns nothing.

### Fertilizer

- Farm plot setting `fertilize` (boolean under `Zone.settings.fertilize`, absent or false: off; set by `SetZoneSetting` and the plot panel). While it is on, each `plant` job takes one item tagged `fertilizer` (`dung`, `compost`, `bone_ash`, and any later item with the tag) as a second input when one is available, and plants without one when none is: the job does not wait. The hourly scan counts the fertilizer to be had (not forbidden, reserved, owned or carried, and lying where whoever plants the tile can walk: 13 `countReachable`, so the bats' dung of a cavern nobody has opened is none, T-1790). It goes first to the plot's `plant` jobs that have the second input and hold none yet, in their order, and what is left to new ones. A job with the second input that gets none this way, has no worker and is blocked for want of an input is cancelled (`no_fertilizer`) and made again without it in the same scan. A job made while the setting was on keeps its input when it is turned off.
- The crop records that it was planted with fertilizer (`Crop.fertilized`), and its harvest yields `FERTILIZER_YIELD_BONUS` more of its `yieldItem`, beyond the skill cap too. A fertilizer also tagged `strong_fertilizer` (`nitre`, from a nitre bed, 14 § The nitre bed) counts twice: the crop records it (`Crop.fertilizedTwice`) and yields twice `FERTILIZER_YIELD_BONUS` more. A bed's 3 nitre dress 3 plants, a boost and not a farm; the plant job takes whichever fertilizer the search finds first, so a fortress that wants its nitre for powder keeps the plot's setting off. Fertilizer adds to the yield, not to growth: a fertilized plot of ten by ten takes a hundred fertilizer a cycle and gives about a hundred more plants.
- A crop of a kind whose best was put by at the last harvest evening (`dwarves.goodSeed(material)`, 10 § The harvest evening) yields `HARVEST_SEED_BONUS` more, beyond the skill cap too.

### Seeds

Seeds come from: harvest (`SEEDS_PER_HARVEST`, and one more half the time, `SEED_EXTRA_PERMILLE`), gathering wild shrubs of crop species (`wildSeedPermille`), the embark catalog, caravans. Brewing, cooking and eating do not return seeds. A plot grows its seed stock slowly: twenty harvests give about thirty seeds, so a plot sown from ten seeds fills twenty tiles in a few cycles. The plot panel says where seeds come from.

### Trees

- A `tree` tile is one tile; it blocks movement and fluids; `chop` (03) takes `CHOP_BASE_TICKS × max(100, hardness) / 100` of the tree's wood (every wood at the base, ironwood's 200 at twice the time), turns it into `floor` and drops `logs` logs of the species (material `wood` with the species as the material row: each tree species is also a wood material with its own value and color).
- A `sapling` tile grows into a `tree` after `saplingYears` (from `saplings: Map<tile, plantedTick>`), checked daily. While any creature occupies the tile, or a building is planned on it, keep the mature sapling and its planted tick; retry growth on the next daily pass after the tile clears. It waits in the same way where a tree would shut a way: with its tile shut, the tiles a walker steps to from it would no longer all meet within `WAY_ROUND_TILES` of it (22 § Connectivity labels, *A way round*). So no tree grows up before the only side of a door, on the landing of a bridge or a stair, or in a gap between rocks, and none ever cuts ground in two; nor does a sapling old root has sown. A tree that stands in a way in an older save is named by the log (24 § Announcements and the log, Cut off). A sapling is walkable. A building may be placed on it (14 § Placement): the builder uproots it, and it leaves nothing. The chop tool also takes a sapling (03).
- A building other than a construction may be placed over a grown tree (14 § Placement): the placement marks the tree for `chop` at the build's priority, and the build waits until the woodcutter has felled it. Cancelling the building takes back that mark while the tree stands.
- Regrowth: each `DayPassed`, for `REGROWTH_TRIES_PER_DAY` random outdoor soil floor tiles with `grass` and no tree or sapling within 2 tiles, plant a sapling of a species drawn from the biome's tree weights with probability `biome.treeDensity × REGROWTH_PERMILLE`. A stockpile tile is no exception: the tree that grows there takes the tile's slot (13 § Stockpiles). Cavern floors do the same for fungus trees within the cavern band.
- Trees never spread onto farm plots, roads or constructed floors.

### Shrubs

- Wild shrubs are gatherable when `mature`. `gather` (03) yields `yieldCount` of `yieldItem` and, with `wildSeedPermille`, one seed; the shrub enters `regrowing` for `regrowDays` (tracked in `shrubTimers`), then returns to `mature`. Regrowing shrubs are drawn dimmer.
- A shrub row with `graze` (`rock_lichen`, `barrel_cactus`, `salt_crust`) is grazing for tame grazers when mature (08 § Pastures and feeding): eaten, it enters `regrowing` for its `regrowDays` as gathering does (56 days for lichen, against grass's daily chance). 08 emits `ShrubGrazed { tile }`; this system sets the timer. Wild grazers do not eat shrubs.
- Shrubs on burning tiles are destroyed (05). A `fireproof` shrub (`salt_crust`) never catches.
- A building may be placed on a shrub (14 § Placement): the builder uproots it, and the shrub leaves what `gather` would leave if it is `mature`, and nothing if it is `regrowing`.
- A `gather` zone (09) auto-designates mature shrubs inside it.

### Grass

- Outdoor soil floors start with `grass`, but for a soil that `drains` (sand: a desert, a beach; `materials.md` § Soil), which starts and stays bare. Cavern `cave_loam` floors start with `grass` (cave moss, drawn in a different color but the same flag).
- Grazing (08) clears the flag; one tile feeds one grazer, and 08 holds the tile as claimed until the flag is gone, so the tile cannot be eaten twice. Regrowth: each `DayPassed`, every tile in `bareSoil` (a sorted set of the floors grass may grow on, an outdoor soil floor not of a soil that `drains` or a cave-loam floor below ground, maintained from grazing events and construction removal) with at least one cardinal `grass` neighbor regrows with `GRASS_REGROW_PERMILLE`, except outdoors in winter and on `ash` or `snow` tiles.
- Constructions, roads and farm plots clear `grass` permanently while they exist.

### Flowers

`plants.flowerAt(i)`: the tile is an outdoor floor with grass, not constructed, engraved or smoothed, and with no snow or ash, whose position the biome's `flowers` share picks (`regions-biomes-and-traits.md` § Biome surface): a hash of the tile against the share. 23's compositor draws a flower with the same test, a pure helper in `core/` (`core/flowers.ts`) that both call, so the simulation never reads the renderer. A grazed tile has no flower while it lacks grass, a snowed one while it carries snow. Mud does not hide one: the first rain leaves mud on every outdoor soil floor for good (04 § Mud), and the flowers stand in it. A biome with no `flowers` share (desert, tundra, alpine and the other bare ones) has none. Beehives count flowers (08 § Hives).

### Ash

05 sets `ash`; this system clears it after `ASH_DURATION_DAYS` (checked daily on the `ashTiles` set) and restores nothing else; grass regrows afterwards by the normal rule.

- **Wyrmtongue grows on ash.** A crop row tagged `ash` (wyrmtongue) is sown only on an *ash tile*: a tile with the `ash` flag, or a floor of material `ash_soil`. Every other crop is not sown on a tile with the `ash` flag (the producer makes no `plant` job there), and the plot's panel counts such tiles apart from its empty ones ("3 under ash (it clears within 28 days)"). A plot is a wyrmtongue plot when every tile is an ash tile; `SetPlotCrop` (and the plot's crop setting) refuses wyrmtongue elsewhere (`not_on_ash`). A wyrmtongue harvest renews its tile's ash (the tile's `ashTiles` clear tick becomes `ASH_DURATION_DAYS` from now), so a field kept in wyrmtongue stays ash; a tile whose ash cleared before the next sowing gets no wyrmtongue. Ash on `ash_soil` is the material and never clears. Burning a field to farm it is the trick (05's fire).

## State

- `crops`: entities with `Crop`; index `cropAtTile: Map<TileIndex, EntityId>`. `Crop.fertilized` is true for a crop planted with fertilizer (absent: false), and `Crop.fertilizedTwice` for one planted with a strong fertilizer (absent: false).
- `plots`: zone ids indexed here. `SetPlotCrop` is applied by 07 and stores four plant indices (0 = none) in the zone's `crop_per_season` setting; it rejects a light mismatch. This system stores `plotIndex` and `needsSeedsAnnounced`, not a second copy of the zone's choices.
- `saplings: Map<TileIndex, plantedTick>`, `shrubTimers: Map<TileIndex, matureTick>`, `bareSoil: SortedSet<TileIndex>`, `ashTiles: Map<TileIndex, clearTick>`.
- Rng stream.

## Interfaces

### Reader

- `plants.cropAt(i)`, `plants.cropInfo(id)` (species, stage, progress percent)
- `plants.plotAt(i)`, `plants.plotSettings(zoneId)`, `plants.plotKind(zoneId)` (`surface | cave | glow | mixed`)
- `plants.speciesAt(i)` for tree, sapling, shrub tiles; `plants.shrubReady(i)`
- `plants.hasGrass(i)`
- `plants.flowerAt(i)` — the tile carries a flower (§ Flowers)
- `plants.def(speciesId)`
- `plants.plotFertilize(zoneId)` — the plot's `fertilize` setting
- `plants.crops()` — every crop, ascending id; `plants.cropReady(i)` — the crop on the tile is ready to harvest
- `plants.plots()` — the farm plot zones, ascending id
- `plants.unplantableReason(i)` — why a farm plot tile is not plantable (§ Farm plots): `water` (flooded to level 4 or more), `built` (a built building covers it) or `soil` (it no longer qualifies); null when it is
- `plants.saplings()` — the sapling tiles, ascending
- `plants.grassIsDry()` — the region's biome has dry grass (`03-content/plants.md` § Grass)
- `plants.bareSoil()` — the tiles waiting for grass to regrow, ascending; `plants.ashTiles()` — the tiles whose ash has not expired, ascending

### Commands

`SetPlotCrop { zoneId, season, speciesId | none }` (refusals `not_found`, `light_mismatch`, `not_on_ash`), `DesignateHarvest { tiles }` (also reachable through 03's designation menu as `harvest`). The `fertilize` setting is a zone setting of 14's (§ Fertilizer); a value that is not a boolean is `bad_setting`.

### Events consumed

`HourPassed` (growth), `DayPassed` (saplings, regrowth, grass, ash), `SeasonEffectsChanged`, `TilesChanged` (crop validity, bare soil), `ZoneChanged` (plots), `GrassGrazed { tile }` and `ShrubGrazed { tile }` (from 08), `SaplingSown { tile, id }` (18 § Great beasts, old root: a sapling of one of the region's trees, chosen by the tile, where a regrowth try could put one), `CropEaten { tile, id, how? }` (18 § Great beasts: the crop is pulled, `CropDied { reason: eaten }`; with `how: trampled`, a running herd's, 08 § Habits, `reason: trampled`), `JobCompleted` for `plant`, `harvest`, `gather`, `OutdoorWrecked` (18 § Siege breakers, Wrecking: one that was `trampled` kills the crops on its tiles, `CropDied` with reason `trampled`; so does a field set `alight`, § Great beasts, with reason `burnt`).

### Events emitted

`CropPlanted { tile, species }`, `CropHarvested { tile, species, count, farmerId }`, `CropDied { tile, reason }`, `PlotNeedsSeeds { zoneId, species, planting, waiting }`, `SaplingGrew { tile, species }`, `ShrubRegrown { tile }`, `GrassRegrown { tiles[] }` (batched).

### Registrations

Job producer `plants` (`plant`, `harvest`); inspector sections `tile › plant` and `zone › farm plot` (settings, crops by stage, seeds available, tiles too cold for the crop); announcement `PlotNeedsSeeds` as a note: "Farm plot #1 has no flax seeds." while none of the plot's tiles has a `plant` job, and "Farm plot #1 is short of flax seeds: 9 being planted, 12 tiles wait." while some have one, so a plot whose seeds are all on their way to its tiles does not read as having none; announcement `CropDied` with `reason: frost` as a note, one line per plot and crop per frost, its count merged ("Frost killed 12 plants of strawberry on Farm plot #3.": the kills of one crop on one plot within `LOG_DEDUP_TICKS` or the same day count up in one line).

## Player-facing behavior

- Zones menu › Farm plot: drag a rectangle; qualifying tiles highlight green, others red; confirm. The plot panel shows four season slots with species drop-downs filtered by light, a seed count per species, the crops on the plot by stage, when its most-grown crop ripens ("10 barley growing, ripe about Summer 6", the middle crop's growth left counted day by day at the region's growth percents for the seasons, a cave crop or a skylit plot at 100, and nothing in a season whose coldest hour on its tile, 05's `seasonTempRangeAt`, is under the crop's minimum; "…: will not ripen before frost" when it does not; "25 cavewheat growing: the cold holds them back. They go on in spring." for cave crops that such a season has stopped, which get no day, T-1850), `Fertilize: on` or `off` with the fertilizer in stock and what it does ("Fertilize: off (272 in stock)", and under it "+1 yield a plant; uses 1 a sowing (dung, compost, bone ash)", `FERTILIZER_YIELD_BONUS`; `[w]` turns it on or off), and where seeds come from ("Seeds: each harvest gives one (50% of the time two); gathering wild plants and caravans give more."). A crop's row in a drop-down gives, under its name, its days to ripen sown in that season here (four stages of `stageDays` at the season's growth percent, rounded down; a cave crop or a skylit plot at 100) and what it is for: food (raw or cooked), drink (it brews), cloth (fiber), runes (glowcap), as "turnip · 20 days · food"; a cave plot's list starts with "Cave crops: grow in the dark, any season, if warm enough". When tiles of the plot are below the minimum temperature of the crop growing or chosen there for the current season, a note under the crop counts them ("Too cold to grow: 4 of 9 tiles are under 2°C for dimcap.") and, under it, says that `NEAR_SURFACE_DEPTH` levels below the surface it stays warm all year and what a farm wants there: whether the plot's place has soil at that depth, or rock, where a farm needs mud from water let in. Tiles above the crop's maximum are counted the same way, under it ("Too hot to grow: 19 of 19 tiles are over 30°C for barley."), with the note that the crop grows again when the heat breaks and that such rock stays mild all year. Heat stops a crop without killing it, so no event tells it: each game hour the UI reads the temperature of every plot's growing crops (not ripe), and at the turn of each day a plot some of whose crops, read every hour of that day, averaged over their species' `maxC` is an alert once a season, naming the species with most such crops (`announce.crop_heat`: "Farm plot #1: the heat has stopped the barley (19 of 19 crops over 30°C all day on average). …"), its focus the first such crop. A crop over its `maxC` for an hour or two at midday (a temperate summer's turnip) loses those hours and is not told. The crop list warns ahead, on every season's row: a crop whose `maxC` is under the season's mean on the plot (the middle of 05's `seasonTempRangeAt` for that season, on the plot's coolest tile) is `too hot`, and one whose `maxC` is under only the season's midday peak (the plot's warmest tile at the warmest hour) reads "hot at noon" (it grows slowly) and can be sown as any other (`panels.md` § Zones).
- On a surface plot, a red note under those says when a season's crop cannot ripen before its growing seasons end, so that winter's frost would kill it and its seed: the current season's crop sown today, which is not sown (§ Farm plots), and the season its seed is kept for, the next of the plot's seasons with that crop that it ripens in, or else the first of its own ("Too late to sow flax this year: the seed is kept for spring. It needs 24 days to ripen; 9 are left.", "Too late to sow turnip now: the seed is kept for autumn…" when that season comes this year), and each other season's crop sown on that season's first day ("Sown in summer, strawberry cannot ripen before its seasons end: it needs 28 days, 25 are left at most."), which covers a `Shift+A` that gives a crop a season it cannot ripen in. A crop needs four stages of `stageDays`; the days left are its growing seasons' days to winter, the first less `SOWING_MARGIN_DAYS` (3) for the sowing, each counted at the season's growth percent as if overcast (06 § Seasons: spring 100, summer 120, autumn 80, × 90), rounded down. A temperate reckoning: `frostmarrow`'s colder seasons are not counted. The choice stays the player's. The note says nothing for a plot whose tiles are all skylit (§ Under a skylight).
- With fertilizer that nobody can walk to, the plot's line counts it apart: "Fertilize: on (0 in reach, 157 beyond it)".
- An empty plot whose seeds nobody sows (T-1790): with no crop on it, no farmer on his way, and its `plant` jobs `PLOT_WAIT_DAYS` (24) days old, its panel says in the alert colour why, as the Jobs panel says it ("30 tiles have waited 5 days for a farmer. …"), and the log once a season for each plot, a note asked for once a day ("Farm plot #2 has stood empty for 3 days. …", `announce.plot_waits`; the UI state's `onceTold` keeps the season).
- A frost that kills crops is a note in the log, one line per plot and crop ("Frost killed 12 plants of strawberry on Farm plot #3.").
- Crops draw as the species glyph with foreground `grass_green` dimmed by 3, 2, 1, 0 for stages 0–3. Once ready, the foreground is `green` for one 500 ms frame per four-frame (two-second) cycle until harvested.
- Trees `♣`, `♠` and `↑` by species; saplings `τ`; shrubs `"` in species color; grass as a `grass_green` foreground on the floor glyph; cave moss uses `moss_teal`. Grass in `cold_steppe`, `tundra`, `savanna`, `desert` and `badlands` uses `grass_dry` foreground; outdoors its glyph, tint and flowers vary by tile (23 § Compositor step 2).
- Hints: "Farms need soil, mud left by water, or cave loam" (when a plot is refused and the hall has none), "Cave crops grow in the dark, but in a cold region a cave within two levels of the surface freezes in winter", "Harvest returns a seed, half the time two; brewing does not".

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `BASE_GROWTH` | 100 | Growth units per hour at 100% (measured: a dimcap takes 16.04 days from sowing to harvest, [farm yield](../../reports/audits/2026-10-18-farm-yield.md)) |
| `BEETLE_GROWTH_PERCENT` | 50 | A beetle-lit `glow` crop's growth, percent of the rate (§ Growth; *unmeasured*) |
| `PLANT_TICKS` | 40 | Base work time; measured, 41 ticks normalised to skill 0 ([work pace](../../reports/audits/2026-10-18-work-pace.md)) |
| `HARVEST_TICKS` | 40 | Measured: 41 ticks normalised to skill 0 ([work pace](../../reports/audits/2026-10-18-work-pace.md)) |
| `SEEDS_PER_HARVEST` | 1 | Measured: 208 harvests returned 208 seeds ([farm yield](../../reports/audits/2026-10-18-farm-yield.md)) |
| `SEED_EXTRA_PERMILLE` | 500 | A harvest's second seed; twenty harvests give about thirty seeds (*unmeasured* in play) |
| `REGROWTH_TRIES_PER_DAY` | 40 | Candidate tiles per day for saplings (*unmeasured*) |
| `REGROWTH_PERMILLE` | 200 | Multiplied by biome tree density (0–1) (*unmeasured*) |
| `GRASS_REGROW_PERMILLE` | 120 | Per bare tile per day with a grass neighbor |
| `SAPLING_YEARS` | 2 | Default; species may override (*unmeasured*) |
| `CLEAR_PLANT_TICKS` | 20 | Work added to a build job per sapling or shrub on its footprint (*unmeasured*) |
| `FERTILIZER_YIELD_BONUS` | 1 | More of a fertilized crop's yield item at harvest, beyond the skill cap (*unmeasured*) |

Species stage lengths, yields, seasons, temperatures and biome weights are content.

## Extension points

- Multi-tile trees: see 03.
- Crop rotation or soil exhaustion: a per-tile counter in this system's state and a factor in the growth formula.
- Orchards: trees as a crop kind with yearly yields; the harvest job already handles per-tile yields.
