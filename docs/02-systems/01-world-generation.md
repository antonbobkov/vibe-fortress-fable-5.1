# 01 World Generation

**Owner:** `systems/worldgen` · **Depends on:** [README.md](README.md), [`../01-architecture/constants.md`](../01-architecture/constants.md), [`../01-architecture/simulation-core.md`](../01-architecture/simulation-core.md)

## Purpose

Produce a world map from a seed: a grid of regions, each with the climate, geology, rivers, civilization proximity, ratings and traits that let the player choose a site and let 03 Terrain build the local map. World generation runs once per game, on demand, and is not part of the tick loop.

## Concepts

- **World**: a square grid of `size × size` regions, `size ∈ {WORLD_SIZE_SMALL, WORLD_SIZE_STANDARD, WORLD_SIZE_LARGE}`. North is row 0. Prevailing wind is from the west.
- **Region**: one grid cell. Everything the game knows about a place before embark.
- **Civilization home**: one region per civilization where its territory is centered. Distance from a home drives caravan travel and raid pressure.
- **Rating**: wealth, peril, temper as integers 0–`RATING_MAX`.
- **Trait**: a named modifier applied to a small share of regions.

## Region record

| Field | Type | Meaning |
|---|---|---|
| `id` | number | `y × size + x` |
| `elevation` | 0–255 | Sea level is `SEA_LEVEL`; mountains ≥ `MOUNTAIN_ELEVATION` |
| `tempC` | integer | Annual mean surface temperature |
| `rain` | 0–255 | Annual rainfall index |
| `biome` | `Id<biomes>` | From the lookup table |
| `geology` | `sedimentary`, `igneous`, `metamorphic`, `mixed` | Rock layer family for local generation |
| `volcano` | boolean | A magma pipe reaches the surface |
| `river` | `{ inflow: Edge[], outflow: Edge | null, class: brook | river | major } | null` | Edges are `n, e, s, w` |
| `lake` | boolean | A lake occupies part of the region |
| `deepness` | 0–255 | Noise controlling cavern size and cave fauna density |
| `wealth`, `peril`, `temper` | 0–4 | Ratings |
| `traits` | `Id<regionTraits>[]` | Zero to two |
| `civDistance` | `Record<Civ, number>` | Travel distance in regions from each civilization's home, over land |
| `nearestEdgeTo` | `Record<Civ, Edge>` | Which local-map edge faces each civilization; used for arrivals |
| `name` | string | Generated place name |
| `fauna?` | `Id<creatures>[]` | The later animals drawn for it (§ The signature set); absent: every one its biome has |

## Rules

### Stage order and rng streams

Generation is a fixed sequence of stages, each with its own rng stream (`worldgen.<stage>`), so that a change in one stage does not change the output of the others:

1. `elevation`
2. `climate` (temperature, rainfall)
3. `biomes`
4. `rivers`
5. `geology` (including volcanoes and deepness)
6. `civilizations`
7. `ratings`
8. `traits`
9. `names`
10. `fauna`

Each stage reports progress to the app. Generation is synchronous; the screen draws the completed preview after the call returns.

### Elevation

- Sum four octaves of value noise (integer lattice, fixed-point interpolation) with periods in cells `size/32, size/16, size/8, size/4` and amplitudes `128, 64, 32, 16`.
- Multiply by a continental mask: `1 − (distance from center / (size × 0.55))²`, clamped to `0..1`, so the edges are ocean.
- Round the masked field half up, then stretch its minimum–maximum linearly onto 0–255, again rounding half up. A constant field becomes zero. `SEA_LEVEL = 96`. Regions below sea level are `ocean`.
- Ensure at least `MIN_LAND_FRACTION` of regions are land and at least one 3×3 cluster of regions has elevation ≥ `MOUNTAIN_ELEVATION`; if not, reseed the stage stream with `seed + attempt` and retry (bounded to 8 attempts, then accept).

### Climate

- `tempC = TEMP_SOUTH − (TEMP_SOUTH − TEMP_NORTH) × y / size − max(0, elevation − SEA_LEVEL) × TEMP_LAPSE_PER_ELEVATION / 100`.
- Rainfall: two octaves of noise scaled 0–255, then a rain shadow: scanning each row west to east, maintain `shadow`; when a region's elevation ≥ `MOUNTAIN_ELEVATION`, set `shadow = RAIN_SHADOW_STRENGTH`; each region's rain is reduced by `shadow`, and `shadow` decays by `RAIN_SHADOW_DECAY` per region. Coastal regions (adjacent to ocean) gain `COAST_RAIN_BONUS`.

### Biomes

A lookup on three bands. Temperature bands: `frozen` (< −5), `cold` (−5..5), `temperate` (5..18), `warm` (18..26), `hot` (> 26). Rain bands: `arid` (< 60), `dry` (60..110), `moderate` (110..170), `wet` (> 170). Elevation bands: `ocean` (< `SEA_LEVEL`), `lowland`, `hills` (≥ `HILLS_ELEVATION`), `mountain` (≥ `MOUNTAIN_ELEVATION`).

The table itself is content (`regions-biomes-and-traits.md`). The biome list, fixed here:

`ocean`, `glacier`, `tundra`, `taiga`, `cold_steppe`, `temperate_grassland`, `temperate_forest`, `wetland`, `temperate_hills`, `mountain`, `alpine`, `savanna`, `desert`, `badlands`, `tropical_forest`, `dark_forest`.

`dark_forest` is not produced by the lookup; it is painted by the civilization stage around the goblin home. `mountain` and `alpine` cover the mountain band by temperature. Local map generation, weather, plants and animals all key off the biome id.

### Rivers

- Sources: choose `RIVER_COUNT = size / 8` regions at random among those with `elevation ≥ RIVER_SOURCE_ELEVATION` and `rain ≥ RIVER_SOURCE_RAIN`, at least 4 regions apart.
- Trace: from a source, repeatedly move to the lowest cardinal neighbor with lower elevation (ties broken by the stream), stopping at ocean or at an existing river (a confluence) or when no lower neighbor exists (a lake is created there and the river ends).
- Class: the first `BROOK_LENGTH` regions of a river are `brook`; then `river`; after a confluence or beyond `MAJOR_LENGTH`, `major`.
- Each region on a river records its inflow edges and outflow edge. A river's first region has no inflow edge: the river rises there, and its local map carves it from a spring (03 stage 2), so every region with a river record has a river on its local map.
- A source already on a river starts no new river. Shared regions retain the higher of their existing class and the new path's class; a confluence and everything downstream become `major`. Read each river record's class from its last region after all rivers have been traced.

### Geology, volcanoes, deepness

- Geology: one octave of noise at frequency `1/12` bucketed into the four classes with weights `sedimentary 40%`, `igneous 25%`, `metamorphic 20%`, `mixed 15%`, biased so that mountains lean igneous and metamorphic and lowlands lean sedimentary.
- Volcano: each `mountain` or `alpine` region has `VOLCANO_CHANCE_PERMILLE`; any region with a volcano gets geology `igneous`.
- Deepness: noise 0–255 at frequency `1/10`.

### Civilizations

Homes are placed in order with a preference score over regions and a minimum separation of `CIV_MIN_SEPARATION` regions:

1. **Mountainhome**: highest score for `mountain` and `alpine` regions near the largest mountain cluster.
2. **Goblins**: `badlands` or `taiga` far from the Mountainhome; the eight regions around the home become `dark_forest` if they are land.
3. **Hillfolk**: `temperate_grassland` or `savanna` with a river.
4. **Wildwood**: the largest connected `temperate_forest` or `tropical_forest` area.

The goblins' distance score uses Chebyshev distance, as does home separation. Placement consumes no draws from `worldgen.civs`: scores and id ties determine it.

Then compute shortest `civDistance` over land with cost 1 per step (2 into mountain or alpine regions). A region with no land route has distance `size² × 2`, beyond every possible route, and contributes zero proximity peril. `nearestEdgeTo[civ]` follows the dominant axis toward the home, with horizontal ties; the home region itself faces `n`. The distance does not decide whether a civilization's caravans, raiders and immigrants arrive: they come in at `nearestEdgeTo[civ]` of the embark region whether or not a land route exists, or, when the sea lies along that edge, at the nearest land edge (02 § Local map specification, `civEdges`), and only the goblins' distance bears on the region's peril.

### Ratings

Each is computed as an integer score then bucketed into 0–4 by fixed thresholds (content).

- **Wealth**: `geologyScore` (sedimentary 1, mixed 2, metamorphic 3, igneous 3) + `volcano ? 2 : 0` + `deepness / 64` + stream noise 0–2.
- **Peril**: `4 − min(4, civDistance.gloam / PERIL_DISTANCE_STEP)` + `deepness / 96` + (biome ∈ {`badlands`, `dark_forest`, `wetland`} ? 1 : 0), clamped.
- **Temper**: (biome ∈ {`glacier`, `tundra`, `desert`, `alpine`} ? 2 : biome ∈ {`taiga`, `badlands`, `savanna`, `mountain`} ? 1 : 0) + (elevation ≥ `MOUNTAIN_ELEVATION` ? 1 : 0) + (rain > 200 ? 1 : 0) + stream noise 0–1, clamped.

`glacier` and `ocean` regions cannot be embarked on. All others can.

### Traits

For each region whose biome is embarkable (neither ocean nor glacier), in id order, roll once for a trait from the trait table filtered by requirements (biome list, rating ranges, river or volcano requirements). Each trait has a permille frequency. A region gets at most two traits; a second roll happens only if the first succeeded and the trait allows a companion. The *late traits*, `starfall`, `barrow_downs` and `black_mere`, are not rolled with the others: after them, for each late trait in that order, each embarkable region that has fewer than `TRAIT_MAX_PER_REGION` traits, all of which allow a companion, and that meets its requirements, rolls once more for it, in id order, with its permille, on a stream of its own (`worldgen.<trait>`). No other stream draws for them, so every other trait of every region is what it would be without them, and a trait added later goes last. About one region in seventy gains a crater, and about one in eighteen of those that may have it a trait of barrows or a mere. The trait list, fixed here with its intent (effects are specified in the systems that implement them and quantified in `03-content/regions-biomes-and-traits.md`):

| Trait | Requirement | Effect summary |
|---|---|---|
| `serene_vale` | peril 0, temperate biomes, river | Rich soil, extra wildlife, peril fixed at 0, gentle weather |
| `wyrm_roost` | wealth ≥ 3, mountain or hills | A magma wyrm sleeps in cavern three near a deepsilver vein |
| `fungal_depths` | deepness ≥ 160 | Larger caverns, more cave crops and cave beasts |
| `glasslands` | volcano | Obsidian surface, shallow magma pools, few trees |
| `frostmarrow` | frozen or cold | Long winters, snow most of the year, yaks and snow leopards, no surface farming in winter and autumn |
| `old_battlefield` | peril ≥ 2 | Scattered weapons, armor and bones on the surface; restless dead rise on autumn nights |
| `sunken_halls` | hills or mountain | A pre-dug abandoned dwarven hall with furniture and a sealed vault |
| `ironheart` | geology igneous or metamorphic | A very large hematite and magnetite deposit |
| `gemsprings` | wealth ≥ 2, river | Gem clusters near the surface and warm springs that never freeze |
| `thunderhead` | temper ≥ 2 | Storms twice as frequent; lightning fires |
| `beastwood` | forest biomes | Dense and aggressive wildlife; bears and wolves in packs |
| `twilight_pass` | peril ≥ 3 | On the goblin road: raids twice as frequent, thieves constant |
| `deep_well` | deepness ≥ 120 | Cavern one is mostly a lake; water is everywhere below |
| `starfall` | any land biome; rolled last, on its own stream | A crater of ash where a star fell, wild wyrmtongue in it, and under its centre one boulder of star iron: three bars of star steel |
| `barrow_downs` | grassland, hills, cold steppe or tundra; rolled after `starfall`, on its own stream | Old Hillfolk graves under green mounds, a stone on each: bronze arms and a gold ring in every one, and a keeper that wakes when it is opened |
| `black_mere` | peril ≥ 1, wetland, taiga, dark forest or tundra; rolled after `barrow_downs`, on its own stream | A second lake, black in banks of bare peat, and it keeps its dead, which walk out of it on mist nights warned a day ahead (18 § Mist nights) |

### Names

Region names come from the names table: a biome-flavored word list joined to a landform word (`Coldmere`, `Ashfell`, `Greenhollow`). A region with no biome flavor group, including ocean, has the empty name `''`. Names are for flavor and the legend page.

### The signature set

The later animals (08 § Fauna) of a region, so that two regions of a biome need not have the same.

- *The pool.* Every row of the word `fauna` that names the region's biome (its own biomes or its herd's), in row order, whose habit finds here the water and the peril it asks for (08), less what the region's traits ban. For each cavern layer, the same by layer.
- *A small pool*, of `FAUNA_SIGNATURE_MIN_POOL` rows or fewer, is the region's, whole. No pool is larger yet, so the stage draws nothing.
- *A larger one* is drawn from, by weight and without return: `FAUNA_SIGNATURE_SIZE` of the biome's, `FAUNA_SIGNATURE_CAVERN` of a cavern's. What a trait brings (`comes`) is the region's besides, and takes no place in the draw.
- *The record.* A region with a draw keeps its set in `fauna`, and its local map's spec has it (02); 08 brings no other later species there. One without has no `fauna`, so no world changes until there is a draw to make. The species of before are untouched.
- *Its stream* is the region's own, `hash(S, 'worldgen.fauna', region id)`, so a region's set is a function of the seed, the region and the content: a world saved before its pool grew draws the same set when the region is settled. A fortress already founded keeps the animals it has.
- The reader of a set is `regionFauna(S, region, registry)`: its species in row order, drawn or whole.

### Travel

`travelCosts(world, from, limit)` is the land travel cost from a region to every region at most `limit` away, by the steps of a region's distance to a people's home (§ Civilizations): 1 a region, 2 into mountain or alpine, over the four sides, never over the sea. `wayTo(size, from, to)` is the way of the eight that a region lies in, as the map is drawn. 27 finds a hall's far places by them.

## State

The `WorldMap` record: `size`, `seed`, `regions: RegionRecord[]`, `civHomes: Record<Civ, RegionId>`, `rivers: RiverRecord[]`, and `ruins?: RuinRecord[]`, the ruins ended fortresses left on their sites in the order they ended (02 § Ruins; absent on a new world). It is immutable after generation but for the ruins an ended fortress adds, and saved with the game.

## Interfaces

### Reader

- `world.size()`, `world.region(id)`, `world.regionAt(x, y)`
- `world.regions()` — frozen array in id order
- `world.civHome(civ)`, `world.riverOf(regionId)`
- `world.findRegions(filter: { biomes?, wealth?: [min, max], peril?: [min, max], temper?: [min, max], river?, volcano?, traits? })` — used by the map filter panel; a traits filter requires every listed trait

### Commands

None. Generation is invoked by the app: `worldgen.generate(seed, size, onProgress): WorldMap`.

### Events emitted

`WorldGenerated { seed, size }` is delivered once to app listeners after generation completes, before a fortress exists. It is dispatched by the app's flow, not by a tick.

## Player-facing behavior

- **World generation screen**: seed field (text; a random seed by default), size selector, a Generate button, the completed preview after Generate returns, with the final stage at 100%, and Continue.
- **World map screen**: biome glyphs and colors, river regions as blue `~`, a region where a fortress ended (a ruin in the world map or a fortress of the Legends) as a magenta `Ω` over both (T-690), civilization home glyphs and colors over all three. The cursor starts near the centre on an easy site that lacks no essential, has no frostbite from the first night, and that goblins visit without being a hard place (`ui-screens/menus-and-world.md` § World map) and moves by keyboard or mouse, drawn in its own colours (the region's glyph in black on bright yellow) on every biome. Matching regions retain full color; others dim one step. The side panel lists name, biome, volcano, the missing essentials and the site summary of 02 § Site summary (soil, trees, shrubs and grazing, water, stone and likely ores, climate and winter), the three ratings as five-cell bars, traits with what each does, who comes here (the goblins and the first year they raid, each great beast the region can send with what it is after, the animals; or that the region is quiet, with a key to the nearest easy one that is not), and each neighbour's `civDistance` and the edge it arrives over (the site's `civEdges`, 02: `nearestEdgeTo`, or the nearest land edge when the sea lies along it; a civilization with no land route reads "no land route; arrives from the S edge" in place of its distance); it omits relief. Its last rows name the keys on every region: move, filter and legend, and Embark (off land, a dim line saying to move to land). Embark opens 02.
- Regions that cannot be embarked on (ocean, glacier) say so.

## Tuning constants

Values follow the balance model (see [`../03-content/balance.md`](../03-content/balance.md)).

| Name | Value | Meaning |
|---|---|---|
| `SEA_LEVEL` | 96 | Elevation of the sea (*unmeasured*) |
| `HILLS_ELEVATION` | 130 | Start of the hills band (*unmeasured*) |
| `MOUNTAIN_ELEVATION` | 165 | Start of the mountain band (*unmeasured*) |
| `MIN_LAND_FRACTION` | 35% | Retry elevation if less land (*unmeasured*) |
| `TEMP_SOUTH` / `TEMP_NORTH` | 30 / −12 | °C at the south and north edges at sea level (*unmeasured*) |
| `TEMP_LAPSE_PER_ELEVATION` | 22 | °C lost per 100 elevation units above sea level (*unmeasured*) |
| `RAIN_SHADOW_STRENGTH` | 90 | Rain removed immediately east of mountains (*unmeasured*) |
| `RAIN_SHADOW_DECAY` | 18 | Shadow decay per region (*unmeasured*) |
| `COAST_RAIN_BONUS` | 30 | *unmeasured* |
| `RIVER_SOURCE_ELEVATION` | 150 | *unmeasured* |
| `RIVER_SOURCE_RAIN` | 120 | *unmeasured* |
| `BROOK_LENGTH` | 3 | Regions of brook before river (*unmeasured*) |
| `MAJOR_LENGTH` | 12 | Regions before a river becomes major (*unmeasured*) |
| `VOLCANO_CHANCE_PERMILLE` | 40 | Per mountain region (*unmeasured*) |
| `CIV_MIN_SEPARATION` | 10 | Regions between homes (*unmeasured*) |
| `PERIL_DISTANCE_STEP` | 6 | Regions of distance from the goblins per peril point (*unmeasured*) |
| `TRAIT_MAX_PER_REGION` | 2 | *unmeasured* |
| `FAUNA_SIGNATURE_MIN_POOL` | 6 | A pool of later animals larger than this is drawn from (*unmeasured*) |
| `FAUNA_SIGNATURE_SIZE` | 4 | How many of it a region has (*unmeasured*) |
| `FAUNA_SIGNATURE_CAVERN` | 2 | How many of a cavern's (*unmeasured*) |

## Extension points

- New biome: a row in the biome table plus entries in the plant and creature spawn lists; the lookup table gets the new id.
- New trait: a row with requirements and hooks; the hooks are implemented by 03, 06, 07, 08 and 18 as documented there.
- New civilization: a row in the civilization table and a placement rule here; 20 and 18 read the table for schedules and behavior.
- Different world shapes: the continental mask is one function.
