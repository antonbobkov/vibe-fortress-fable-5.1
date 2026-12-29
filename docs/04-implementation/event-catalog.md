# Event Catalog

**Owner:** implementation · **Depends on:** [`../01-architecture/simulation-core.md`](../01-architecture/simulation-core.md), every system document

Every event type, its fields, its emitters and its subscribers. `ui` means the presentation announcement registry or panels subscribe. Batched events carry arrays and are emitted at most once per emitter per tick, except `ConstructionCollapsed`: 03 emits one batch per terrain action that settles. Consumers must accept several collapse batches in one tick. Every event has at least one emitter and one subscriber; the consistency checks in `tooling.md` checks this table against the system documents.

The presentation event surface is the union of registered announcements, named panel or screen consumers, and catalog rows explicitly marked `ui (none)`. This union must cover exactly the catalog's `ui` rows; `24` on KillRecorded names the presentation UI. Multiple announcement specs retain the owning system's severity, including the per-kind sulk split. CreatureUnconscious uses the health system's alert severity.

JobCreated, JobClaimed, JobStarted, JobCompleted, JobCancelled, JobBlocked and JobUnblocked carry the job content id as `jobType`; `type` remains the event discriminator. ItemCreated and ItemDestroyed carry the item content id as `itemType`, and ItemCreated material is its content id.

| Event | Fields | Emitters | Subscribers |
|---|---|---|---|
| `WorldGenerated` | `seed, size` | 01 (via app) | ui |
| `Embarked` | `fortressName, regionId` | 02 | ui, 03 (names the land's barrows and mere), 12 (the study state and the party's crafts), 18 (schedule roll, the revenant), 20 (schedule roll) |
| `CommandRejected` | `command, reason` | core | ui |
| `HourPassed` | `hour` | core calendar | 06, 07, 10, 13 (compost heaps), 15, 16, 17, 18, 24 (hints) |
| `DayPassed` | `dayOfSeason, season, year` | core | 07, 08, 09, 14, 15, 16, 17, 18, 20, 21 |
| `SeasonChanged` | `season, year` | core | 06, 08, 10, 13 (rot sampling), 20, 21, app (autosave), ui |
| `YearPassed` | `year` | core | 10, 20 |
| `TilesChanged` | `tiles[], opened[]` | 03 (also on behalf of 04, 05, 14 through the terrain API) | 04, 07, 08, 11, 13, 14, 18, 22, 23 |
| `TilesDiscovered` | `tiles[]` | 03 | 23 |
| `VeinFound` | `material, tile, finderId` | 03 (first mined tile of a new face-connected mineral vein key; for deepsilver, its first discovered tile, `finderId` 0) | ui (the line, `hint_deep`, and the Deep gauge's unlock, 18 § Player-facing behavior) |
| `MineralMined` | `tile, material, minerId` | 03 (an ore, gem or bone tile dug) | 13 (item spawn is done by 03 via spawn API; 13 counts) |
| `FossilFound` | `dwarfId, tile` | 03 (the first tile of class `bone` dug in a fortress, once) | 15, ui |
| `WaterStruck` | `dwarfId, tile` | 03 (a tile dug under a roof lets deep water in) | ui |
| `WaterOverhead` | `dwarfId, tile` | 03 (a tile dug under a roof below deep water whose bed is whole) | ui |
| `DeepsilverMined` | `tile, minerId` | 03 | 18, ui |
| `CavernBreached` | `cavern, tile, open` | 03 | 08, 18, 24 (milestone), ui |
| `CavernOpened` | `cavern, tile, first, hole?` | 03 | 18, ui |
| `CavernHallSeen` | `cavern, tile` | 03 (§ Discovery: a further hall of a cavern breached before is met by a dig or a blast) | ui |
| `CavernWord` | `cavern, dwarfId, tile, vein` | 03 (§ Discovery: the first dwarf on a breached cavern's own floor, once a cavern; `vein`, of the third alone and where there is one: a tile of the nearest deepsilver nobody has seen) | ui |
| `FarShoreSeen` | `cavern, dwarfId, tile, shore, floors, rock` | 03 (§ Discovery, The far shore) | ui |
| `FarShoreReached` | `cavern, dwarfId, tile, shore` | 03 (§ Discovery, The far shore) | ui |
| `OreNoticed` | `dwarfId, material, tile, dx, dy, dz, plain, waited` | 03 (§ Discovery, Ore signs) | ui (the line, `hint_ore_sign`) |
| `DeepsilverWord` | `dwarfId, vein` | 03 (§ Discovery, the pale metal: a hall whose third cavern had its word before; once) | ui |
| `GroveLit` | `tile, trees, late` | 03 (§ The lanternwood grove: made; `late` in a save older than groves) | ui |
| `GroveSeen` | `dwarfId, tile, first` | 03 (a dwarf by the grove) | 15, 24, ui |
| `GroveDark` | `tile, how, seen` | 03 (its last tree is gone, `how`: `felled` or `blast`; `seen` the dwarves who had stood by it) | 15, 24, ui |
| `ConstructionCollapsed` | `tiles[]` | 03 | 14, 13, ui |
| `TreeFelled` | `tile, species` | 03 | 07, ui (none) |
| `ChargePacked` | `tile, dwarfId, kegs` | 03 (a `pack_charge` job done: the charge laid, its fuse zone closed) | ui |
| `FuseLit` | `tile, dwarfId` | 03 (no dwarf left in a packed charge's zone) | ui |
| `ChargeMisfired` | `tile, dwarfId, slab` | 03 (a charge went off while it was packed) | ui |
| `ChargeDrowned` | `tile, dwarfId, kegs` | 03 (water reached a packed charge's face; it will not go off) | ui |
| `Blasted` | `tile, tiles[], kegs, cause, byId[, carrierId, carrierName, carrierSpecies, powder]` | 03 (a blast: a charge's fuse burned down, a misfire, a hostile's charge, powder set off by fire or heat, a burst rune's line, blasting oil whose carrier was jolted, a blast trap set off; 19 asks for a blast trap's) | 14 (removes the buildings on its tiles), 15, 18 (wakes cavern creatures), ui |
| `StairsBlown` | `tile, foot, heads[]` | 03 (a blast that broke a stair: its highest stair lost, the floor its lower end comes to, where its upper end came out) | ui (told when nothing else joins its ends) |
| `VaultFound` | `vault, tile` | 03 (the first wardstone tile of a sealed vault discovered, once per vault) | ui |
| `VaultCarvingRead` | `vault, kind, dwarfId, tile[, artClass, artCut]` | 03 (a dwarf of engraving skill `VAULT_CARVING_SKILL` or more beside a found vault's wardstone, once per vault; `artClass` and `artCut`, the kind of thing its artifact is and how deeply it is cut) | ui |
| `BarrowOpened` | `barrow, tile, centre, byId` | 03 (the first chamber tile of a barrow discovered: its goods are laid; `tile` the one seen, `centre` the chamber's middle floor tile, `byId` who saw it, 0 when nobody did) | 15 (`opened_a_grave`), 18 (its keeper), 20 (the Hillfolk), ui, render |
| `BarrowQuieted` | `barrow, tile, amends` | 03 (at sunrise, an open barrow with every good in its chamber again; `tile` its chamber's middle, `amends` true the first time) | 18 (its keeper lies down), 20, ui |
| `BarrowDisturbed` | `barrow, tile, amends` | 03 (at sunset, a quiet barrow that lacks a good; `amends` true when the amends are taken back) | 18 (its keeper is up), 20, ui |
| `BarrowUnkept` | `barrow, tile` | 18 (a barrow's keeper is dead; `tile` where it fell) | ui |
| `BarrowsKnown` | `count, tile` | 03 (at arrival, on a map with barrows still shut; `tile` the first one's stone) | ui |
| `MereKnown` | `tile` | 03 (at arrival, on a map with the black mere; `tile` its shore's nearest the wagon, 03 § The black mere) | ui |
| `VaultOpened` | `vault, kind, tile, centre, species, relic, relicType, relicMaterial[, artifact]` | 03 (the first chamber tile of a found vault discovered: what it holds is laid, a drowned vault's water let in; `centre` the chamber's middle floor tile; a king's tomb's alone carry `species`, its guardian, and `relic`, `relicType`, `relicMaterial`; `artifact`, its artifact's name) | 18 (a treasure vault's renown, a tomb's guardian, a Hollow vault's pressure and emergence), ui |
| `VaultEntered` | `vault, kind, dwarfId, tile, ours[], left[]` | 03 (the first dwarf of the hall to stand in an open vault: `ours`, the things in it that are the hall's by it, `left`, the artifact, arms, tools and armor that wait to be taken up) | ui |
| `FluidsChanged` | `chunks[]` | 04 | 05, 09, 11, 19, 22, 23 |
| `ObsidianFormed` | `tile` | 04 | ui |
| `MagmaLoose` | `tile, way` | 04 (magma has come onto a floor dwarves can walk to: `way` is `cavern_1`, `cavern_2`, `cavern_3`, `floor`, `corridor` or `stair`) | ui |
| `CreatureSubmerged` | `id, tile` | 04 | 17 |
| `MagmaContact` | `tile, entities[]` | 04 | 05, 13, 14, 17 |
| `TileFrozen` / `TileThawed` | `tile` | 04 | 09, 23 |
| `MistProduced` | `tiles[]` | 04 | 14 (the border it closes), ui |
| `TemperatureTick` | — | 05 | 04, 13 |
| `FireStarted` / `FireSpread` / `FireOut` | `tile` / `tiles[], set?` / `tiles[], set?` | 05 | 13, 14, 23, ui |
| `BurnDamage` | `id, amount` | 05 | 17 |
| `ItemMelted` | `id` | 05 | 13 |
| `TileIgnited` | `tile, dwarfId, set?` | 03 (an `ignite` job done: the firebrand spent), 18 (`set`: a raider's torch, a hoard drake's breath on a building or a field), 16 (`set`: a breath that ignites) | 05 (queues the ignition), 15 |
| `IceMelted` | `tiles[]` | 05 (ice walls and floors melted, at most once a day) | 13 (re-reads rot speeds), ui |
| `WeatherChanged` | `from, to` | 06 | 05, 14 (a drying rack's day), 18, ui |
| `LightningStrike` | `tile` | 06 | 05, 17 |
| `SnowCoverChanged` | `chunks[]` | 06 | 05, 23 |
| `SeasonEffectsChanged` | `season` | 06 | 07, 18 |
| `CropPlanted` / `CropHarvested` / `CropDied` | `tile, species[, count, farmerId]` / `tile, reason` | 07 | 15 (harvest), ui |
| `PlotNeedsSeeds` | `zoneId, species, planting, waiting` | 07 | ui |
| `SaplingGrew` / `ShrubRegrown` / `GrassRegrown` | `tile[, species]` / `tiles[]` | 07 | 23 |
| `AnimalSpawned` / `AnimalBorn` / `AnimalLeft` | `id, species` | 08 | 09, 18 (counts), ui |
| `AnimalStarving` | `id` | 08 | ui |
| `PastureBrokenOut` | `zoneId, species` | 08 (a grazer has left its bare pasture to graze; once per pasture per season) | ui |
| `GrassGrazed` | `tile` | 08 | 07 |
| `ShrubGrazed` | `tile` | 08, 18 (the iron boar) | 07 |
| `ProductReady` | `id, product` | 08 | ui (first only) |
| `AnimalTamed` / `AnimalTrained` | `id[, kind]` | 08 | ui |
| `PetAdopted` | `animalId, dwarfId` | 08 | 10, 15, ui |
| `RoostFound` | `tile, dwarfId` | 08 (the first fortress dwarf within `ROOST_NOTICE_RADIUS` of a discovered bat roost's drop tile, once a fortress) | ui |
| `HuntStarted` / `HuntKill` | `hunterId, targetId[, reason]` | 09 | ui |
| `HuntAbandoned` | `hunterId, targetId[, reason, species, inTheWay]` | 09 | ui |
| `FishCaught` | `fisherId, bodyId, species` | 09 | ui (first only) |
| `ButcheryDone` | `workshopId, species, yields` | 09 | ui (none) |
| `FishPoolDepleted` | `bodyId` | 09 | ui |
| `MealEaten` | `id, quality, atTable, roomTier, stage, kind` | 10 | 15 |
| `DrankAlcohol` / `DrankWater` | `id, material, quality, group, aged` / `id, outdoors` | 10 | 15 |
| `DrankFromPlant` | `id, material` | 10 | 15 |
| `Stung` | `id, source` | 09, 08 | 15 |
| `SpatOn` | `id, animalId, first` | 08 (a camel spits on the dwarf `id` who milked or shore it; `first` for the day's first spit) | 15, ui |
| `Slept` | `id, bedQuality, roomTier, onFloor, outdoors, ownBed, restored, rest, bedding, bedType` | 10 | 15, 24 |
| `Talked` | `a, b, friends` | 10 | 15 |
| `Sat` | `id, roomTier` | 10 (with `wake`, the dead's name, when the sit was at a wake; with `embers` when it was by the new hearth after the walk, 14 § Carry the hearth) | 15 |
| `WakeHeld` | `dwarfIds, names, came` | 10 (at sunset, the first calm one after a burial in a coffin: the dead the wake is for, in the order of their burials, and how many mourners set out) | ui |
| `SatWithTheDead` | `id, dwarfId, name, tile` | 10 (a dwarf has sat with a dead friend for an hour: the dwarf, the dead dwarf and its name, the tile the dwarf stands on beside the coffin or slab) | 15 |
| `NamesRead` | `readerId, count, names[, unread]` | 10 (on the last evening of autumn: the remembered dead's count, the names of the latest three, and those of the lingering dead who stood by unnamed) | 15, ui |
| `HearthVisited` | `id` | 10 | 15 |
| `DwarfFeltMist` / `DwarfNearSpring` | `id` | 10 | 15 |
| `FallWatched` | `id, water, doing` | 10 | 15 |
| `ViewWatched` | `id, doing, grove` | 10 | 15 |
| `CraterEntered` | `id, first` | 10 (a dwarf steps into a `starfall` crater tile from outside it; `first` for the fortress's first) | 15, ui |
| `RibsEntered` | `id, boneyard` | 10 (the first fortress dwarf to stand in a boneyard's ribs, once a boneyard; `boneyard` its index in 03's `boneyards`) | 03 (marks `boneyardsEntered`), 15, ui |
| `Lingered` | `id, dwarfId, name, tile, body, wish, diedTick` | 10 (a dead dwarf lingers, at a sunset; `body` is `present` or `lost`, `tile` where a present body lies, else -1) | ui |
| `LingererSeen` | `id, dwarfId, byId, name, tile, first` | 10 (a dwarf sees a lingerer, once a night each; `first` is true for the lingerer's first) | 15, ui (when `first`) |
| `LaidToRest` | `id, dwarfId, name, by, wish, days, tile[, what]` | 10 (a lingerer goes at a sunrise; `by` is `grave` or `wish`, `days` how long it lingered; `what` granted the wish: the killer's species, the made item's type, or the visitor's name) | 15, 24 (the legend), ui |
| `HabitDone` | `id, dwarfId, name, habit, tile[, tell, byId, itemId, doorId, material]` | 10 (a lingerer's habit of the night; `tell` is the habit when the log is to say so; `byId` the dwarf it touched) | 15, ui (when `tell`) |
| `LingererWeek` | `id, dwarfId, name, deed, n, tile[, byId, doorId]` | 10 (the line of the week about one of the dead that linger: its habit's nights, or what it stands by) | ui |
| `WishChanged` | `id, dwarfId, name, wish` | 10 (a lingerer's wish can no longer be granted) | ui |
| `WhimSet` | `thaneId, whimId` | 10 (on day `WISH_DAY` of a season, the Thane's whim of the season: a `whims` row id) | ui |
| `WhimJudged` | `thaneId, whimId, met[, itemId, byId]` | 10 (once a whim: at the hour it is met or the work that meets it is done, else, missed, on day `WISH_DAY` of the next season, before the next draw; `thaneId` the Thane then, 0 for none; `itemId` and `byId` the thing just made that met a wish for any item, and its maker) | 12 (the orders for the wish go), 15, ui |
| `WhimWaiting` | `thaneId, whimId, daysLeft` | 10 (on `DayPassed`, `WISH_REMIND_DAYS` before the end of a winter, for a whim not met) | ui |
| `WhimNone` | `thaneId, whimId` | 10 (on day `WISH_DAY` of a season with no wish because one missed before is no nearer: the row last missed) | ui |
| `MidwinterOffered` | `days` | 10 (on `DayPassed`, once a winter: the days to its evening) | ui |
| `MidwinterPutOff` | `over` | 10 (at sunset, for a feast that was called: the first evening it waits, and the last, `over`) | ui |
| `MidwinterCalled` | `hall` | 10 (at the sunset of its evening, as the hall goes to the tables: how many dwarves it has) | ui |
| `MidwinterFeast` | `grade, again, more?, came, hall, ale, meals, short, names, watch?, alarm?` | 10 (on its evening once those who come sit there, or at the alarm that ends it, once a winter at most: `again` a great one after a great one with nothing new, `more` with something new; `watch` those who kept a post; `grade` is `great`, `fair` or `poor`; `short` is `ale`, `meals`, `seats` or empty) | 15, ui |
| `HarvestOffered` | `days` | 10 (on `DayPassed`, once a year at most: the days to its evening) | ui |
| `HarvestBrought` | `want, kind, n, missing[]` | 10 (a want of an evening that is called is met; `kind` of a crop, else empty; `missing` the wants still open, `crop:turnip` or `roast`) | ui |
| `HarvestPlace` | `indoors, tile[, blocker]` | 10 (the morning before a called harvest evening: where the fire will burn, or why the hall will sit by its hearth, `door`, `shut` or `wood`; `blocker`: the building that shuts the way out, 0 when no one of them does, and `tile` is then its place) | ui |
| `HarvestPassed` | — | 10 (at sunset of the last day it could be put off to) | ui |
| `HarvestCalled` | `hall, where[, tile]` | 10 (at the sunset of its evening, as the hall sets out: how many dwarves it has, and whether it goes to the `fire`, at `tile`, or the `hearth`) | ui |
| `HarvestFire` | `tile, lit` | 10 (as the hall goes out to it, and at the evening's end) | 14 (places and removes `harvest_fire`) |
| `HarvestEvening` | `grade, indoors, came, hall, kinds[], extras[], ale, best[, tile, blocker, watch[], alarm]` | 10 (once those who come sit there, or at the alarm that ends it: `grade` is `full`, `some` or `bare`; `indoors` is why they sit by the hearth, `rain`, `cold`, `wood` or `door`, or empty; `best` who brought in the most, or 0) | 15, ui |
| `HarvestLine` | `line[, by, k, who, what, n, again / scene, id, who, kind / kinds[], missing[]]` | 10 (that night the `tale` and the `scene`, in the `morning` the seed put by or what was wanting) | ui |
| `DwarfOutdoorsIn` | `id, weather` | 10 | 15 |
| `SawMasterwork` | `id, itemId` | 10 | 15 |
| `NeedCritical` | `id, need` | 10 | 11 |
| `Starving` | `id, need` | 10 | 17, ui |
| `Starvation` | `id[, need, at]` | 08, 10 | 17 |
| `SkillLevelUp` | `id, skill, level` | 10 | 12, 15 |
| `LegendaryReached` | `id, skill, first` | 10 | 15, 24 (milestone), ui |
| `DwarfIdle` | `id` | 10 | ui (none) |
| `FightGivenUp` | `id, hostileId` | 10 | ui (a note of the Combat tab, 16 § Combat log); a civilian gave up a fight it could not win (10 § Behavior selection) |
| `TitleAssigned` | `dwarfId, title, previousId` | 10 | 16, 20, ui |
| `DwarfBecameAdult` | `id` | 10 | 11, 15, ui |
| `JobTurnedBack` | `jobId, jobType, danger, times, tile, target[, hostileId]` | 11 | ui |
| `DeadAwaited` | `id, name, tile, beast, how` | 11 (`id`: the dead dwarf; `how`: `leave`, `now` or `wait` as the player said, or `over`: the days of the wait are over with the beast still about; `beast`: the one that is about, or 0) | ui |
| `JobCreated` / `JobClaimed` / `JobStarted` / `JobCompleted` / `JobCancelled` / `JobBlocked` / `JobUnblocked` | `jobId, jobType[, workerId, target, reason]` | 11 | producers (03, 07, 08, 09, 12, 13, 14, 17, 19, 20), 10 (xp on completed), 15 (a big dig finished; an item stored, 15 § Likes), ui |
| `ItemReserved` | `itemId, jobId` | 11 | 13 |
| `ItemReleased` | `itemId, jobId` | 10, 11 | 13 |
| `ToolEquipped` / `ToolDropped` | `dwarfId, itemId` / `itemId` | 11 | 11 (retry), 16 |
| `TradesTakenUp` | `id, name, labors[], ids[]` | 11 (`id`, `name`: the dead dwarf, the last good hand at the labors; `ids`: who had left one to better hands and takes it up) | ui |
| `ItemCrafted` | `itemId, quality, crafterId, workshopId, recipeId` | 12 | 10 (the smokehouse's hunger), 13, 14 (a slab made to order), 15, 16 (better gear), 24 (milestones) |
| `MasterworkCreated` | `itemId, crafterId[, tile]` | 12, 03 | 10 (a wish), 15, ui |
| `WorkOrderCompleted` | `workshopId, recipeId[, memorialDwarfId]` | 12 | ui (none) |
| `StoneSet` | `itemId, enchantId, tier, smithId` | 12 | 24 (legend), ui (a masterwork setting: 25's announcement) |
| `SmokyFuelBurned` | `workshopId, tile` | 12, 10 | 05 (smoke), 15 (`smoky_hall`) |
| `DeepsilverWorked` | `amount, tile` | 12 (a `rune_work` building consumed a metal with `runePressure`), 03 (a burst rune spent, as one bar) | 18 |
| `WorkshopBlocked` / `WorkshopIdle` | `workshopId, reason[, container, input]` / `workshopId` | 12 | ui |
| `WorkOrderSkipped` | `workshopId, recipeId, input` | 12 (an order skipped as out of reach, once until an order of its kind starts) | ui |
| `RecipeSpoiled` | `workshopId, dwarfId, recipeId` | 12 (a worker under a recipe's `spoilsUnder` skill spoiled the work: a burst rune's stone; inputs spent, nothing made) | ui |
| `StudyAdvanced` | `studyId, workshopId, dwarfId, added, points` | 12 (a trial of a study done) | ui (none) |
| `StudyCompleted` | `studyId, workshopId, dwarfId, opens, workshopType` | 12 (a study reached its size; `opens` `workshop` or `recipes`, `workshopType` the workshop it opens, else the one it was done at) | 15, 24 (legend), ui |
| `WorkshopBrought` | `workshopType, dwarfId, skill` | 12 (a dwarf of the fortress has a bringing craft at `CRAFT_KNOWN_LEVEL`) | 24 (legend), ui |
| `ItemCreated` | `id, itemType, material, count` | 13 | 11, 12, 16, 17 |
| `ItemDestroyed` | `id, itemType, reason, crafterId, count` | 13 | 10 (what took a dead dwarf's body), 11, 12, 15, 18 (the revenant's skull, a bog body), ui |
| `ItemMerged` | `id, into, count` | 13 (`items.merge`: stack `id` joined stack `into` and is gone, with no `ItemDestroyed`) | 11, ui |
| `ArtifactGained` | `itemId, name, how[, byId]` | 13 (`how`: vault, bought, taken, made, regained, found; `byId` the dwarf who took it up) | 15, 24 (legend), ui |
| `ArtifactLost` | `name, how, itemType, material[, civ, makerId, bearerId]` | 13 (one that was the hall's; `how`: stolen, looted, carried_off, sold, gifted, destroyed, left_abroad) | 15, 24 (legend), ui |
| `ArtifactBit` | `itemId, dwarfId, name` | 17 (a fortress dwarf took up a blade that bites, once a dwarf) | 13 (`art.bitten`), 15, ui |
| `BearerSet` | `itemId, dwarfId, prevId[, fell, name, bearer, tile]` | 13 (`dwarfId` 0: nobody now; `fell`, when no order took it: `death` or `dropped`, with its `name`, the last bearer's (`bearer`) and the `tile` it lies on) | ui |
| `ArtifactTakenUp` | `itemId, dwarfId, name` | 16 (a squad's look at kit takes up a plain artifact, by no order) | ui |
| `SquadGaveGround` | `squadId, targetId` | 16 (a squad on hold leaves its posts for a foe that strikes from where none of it can strike back; once a party, or a lone foe) | ui |
| `SquadHoldsStair` | `squadId, tile, end` | 16 (a squad stops at the `foot` or the `head` of a stair that foes are on, to meet them there; once a party, or a lone foe) | ui |
| `SquadsStoodDown` | `squads[]` | 16 (the squads that stayed on duty under a calm alert for a foe who is gone, and are what they were before it) | ui |
| `SoldierCalled` | `id, from[, who, foe]` | 10 (a soldier on duty leaves what he is at for a foe inside the doors, or for `who` of his squad whom `foe` fights, 0 for a foe near its station, 16 § Squads; `from`: `hunger`, `thirst`, `talk`, `seat`, `bed`, `sleep`) | ui |
| `TrainingIdle` | `squadId` | 16 (a squad set to train has no barracks; once) | ui |
| `InspirationOffered` | `inspirationId, dwarfId, name, itemType, material` | 10 (on a day of its own, at most one a season) | 24 (hint), ui |
| `InspirationAnswered` | `inspirationId, dwarfId, name, itemType, material, answer` | 10 (`answer`: yes, later, no) | 15, 24 (hint), ui |
| `InspirationWaiting` | `inspirationId, dwarfId, name, itemType, material, daysLeft, state, missing[]` | 10 (`INSPIRE_WAIT_ANSWER_DAYS` before an offer lapses, `INSPIRE_WAIT_HOLD_DAYS` before a hold does; `state`: offered, held; `missing`: `{ match, material?, count }` of each line short) | ui |
| `InspirationReady` | `inspirationId, dwarfId, name, itemType, material, benchId, bench` | 10 (the job of the work is made; `bench` its workshop type) | ui |
| `InspirationLapsed` | `inspirationId, dwarfId, name, itemType, material, why` | 10 (`why`: unanswered, unmade, maker_gone) | 15, ui |
| `ArtifactMade` | `itemId, name, makerId, quality, inspirationId, recipeId` | 10 (the last tick of an inspired work, after `ArtifactGained`) | 10 (a wish), 15, 24 (milestone, legend), ui |
| `ArtifactHums` | `itemId, dwarfId, name` | 18 (an artifact that hums of a foe that hides, once for each foe or party; of a thief at most once in `HUM_REST_DAYS`) | 13 (`art.humDay`), ui |
| `ArtifactStood` | `itemId, dwarfId, name` | 17 (a last stand: it keeps its wearer up, once a day) | 13 (`art.stoodDay`), ui |
| `ItemRotStage` / `ItemRotted` | `id, stage` / `id` | 13 | ui (none) |
| `PowderSpoiled` | `tile, itemType, count` | 13 (water or rain spoiled blasting powder or a keg to wet powder), 19 (water spoiled a blast trap's keg) | ui |
| `ItemAged` | `id, stage` | 13 (a stage gained in a working cellar) | ui (none) |
| `MiasmaSpread` | `tiles[]` | 13 | 17 (infection modifier), ui |
| `StocksChanged` | `types[]` | 13 | 11, 12, ui |
| `StockpileFull` | `id` | 13 | ui |
| `WealthChanged` | `wealth` | 13 | 20, 21 |
| `CorpseCreated` | `itemId, creatureId` | 13 | 08, 09, 10, 14, 15 |
| `BuildingPlaced` | `id, buildingType, tiles[]` | 14 | 03, 12, 13, 19, 20, 22, 24 (milestones), ui |
| `BuildingCompleted` | `id, buildingType, value` | 14 | 12, 13, 19, 20, 22, 24 (milestones), ui |
| `BuildingRemoved` | `id, buildingType, value` | 14 | 12, 13, 14 (the remembered), 19, 20, 22, 24 (milestones), ui |
| `BuildingStateChanged` | `id, state` | 14 | 04, 11, 12, 22, 23 |
| `ZoneChanged` | `zoneId, zoneType, change, tiles[][, left[]]` | 14 | 07, 08, 09, 13, 16, 17 |
| `RoomPlanShort` | `zoneId, zoneType, tile, missed` | 14 (§ Zones, A room in one order: the digging is done and something of the plan could not be; `missed` is `door`, `piece` or `room`) | ui |
| `RoomQualityChanged` | `zoneId, tier` | 14 | 15, 10 (thane), ui |
| `RoomAssigned` | `zoneId, dwarfId[, beds]` | 14 (`beds`: the room's built beds, when the daily assignment gave it) | 10, ui |
| `CarvingSeen` | `id, tile, scene, who, own` | 24's journal (03 § Engravings: a dwarf passed a carving that means something to it; `scene`: its kind; `who`: whom it shows, or empty; `own`: itself) | 15 |
| `EmbersLifted` | `dwarfId, tile, came, walk` | 10 (14 § Carry the hearth: the carrier sets off from the old hearth at `tile`; `came` walk behind; `walk` is `along` or `alone`) | ui |
| `HearthMoved` | `id, fromId, dwarfId, tile, came, way` | 10 (14 § Carry the hearth: the embers are laid in the cold hearth `id` at `tile`; `way` is `down`, `up` or `over`) | 14, 15, 24 (the hall's moments), ui |
| `HearthLit` | `id` | 14 | 10, 15, 24 (milestone), ui |
| `DoorBroken` | `id, tile, material, by` (`ram`, `engine` or `breaker`) | 14 | 18, 24 (hint), ui |
| `WallBroken` | `id, tile, material[, by]` (`engine` for a catapult's stone; absent for a ram) | 14 | 18, ui |
| `FortressShutOut` | `id, doors[], tile` | 14 | ui |
| `AlertLocksHeld` | `id, doors[], tile` | 14 | ui |
| `AlertLocksCleared` | `id, doors[], tile` | 14 | ui |
| `Buried` | `dwarfId, name, coffinId, tombTier` | 14 | 10 (the wake, the lingering), 12 (the orders for a slab in its name go), 14 (the remembered), 15, ui |
| `SlabNamed` | `itemId, dwarfId, name, where, byId` | 14 (a dead dwarf's name is cut into a blank slab, or a slab made to order with one is finished; `where`: `standing` or `stock`) | ui |
| `RemainsBuried` | `itemId, kind[, name], coffinId, tombTier, byId` | 14 | 15, 18 (the revenant's skull, a bog body), ui |
| `MechanismToggled` | `id, newState` | 14 (`newState` `fired`: a blast trap's link sent it a signal) | 19 (fires the blast trap), ui (none) |
| `MoodTierChanged` | `id, from, to` | 15 | 10, ui |
| `ThoughtGained` | `id, thoughtId, value[, detail]` | 15 (`detail`, the word its text names, when it has one: a relic's name, 15 § Likes) | ui |
| `SulkHappened` | `id, kind` | 15 | 10, 13 (hoard), 14 (broken furniture), ui |
| `HallSpiritChanged` | `value, tier` | 15 | 21, ui |
| `AttackResolved` | `attackerId, defenderId, part, damageType, amount, outcome[, aimedAt]` | 16 (`aimedAt`: whom a missile or a bloom was meant for, when that is not the defender) | 08, 13, 18, 20, 25, ui (combat log) |
| `DamageDealt` | `defenderId, part, damageType, amount, attackerId, weaponId` | 16, 19, 25, 03 (a blast's wounds) | 17 |
| `ProjectileFired` | `shooterId, targetId, itemId` | 16 | 09 |
| `CreatureFled` | `id, from` | 16 | 18 |
| `ThreatNearby` | `id, hostileId` | 16 | 10, 11, 15, 25 (the `fire` draughts) |
| `SquadOrderIssued` | `squadId, order` | 16 | 10 (a kill order at Calm: those it sends choose afresh) |
| `AlertChanged` | `from, to[, back[], stay[]]` | 16 (`back`: the squads that go back to the mode they had before the alert; `stay`: those that stay on duty while a foe is about) | 08, 10, 11, 14, 19, ui |
| `KillRecorded` | `killerId, victimId, hostile, hunted, killerName, killerSpecies, victimName, victimSpecies[, mistake]` | 16 | 13 (`art.kills`), 15, 24 (milestones, legend) |
| `TrainingSession` | `squadId, members[]` | 16 | 15 (barracks thought) |
| `WoundInflicted` | `id, part, type, severity` | 17 | 15 |
| `LimbLost` | `id, part, name, species` | 17 | 15, 16, ui |
| `CreatureUnconscious` / `CreatureConscious` | `id` | 17 | 10, 11 (`CreatureUnconscious`), 16, 18, ui |
| `CreatureDied` | `id, cause, killerId, tile, species, name, faction, ageTicks, wornItems[, mistake]` | 17 | 08, 09, 10, 11, 13, 14, 15, 16, 18, 20, ui |
| `PatientAdmitted` / `PatientDischarged` / `PatientHealed` | `id[, hospitalTier]` | 17 | 10, 15, ui |
| `InfectionStarted` / `InfectionCured` | `id` | 17 | ui |
| `NoDressing` | `id` | 17 | ui |
| `NoMedic` | `id` | 17 | ui |
| `Frostbitten` | `id` | 17 | ui |
| `TreatmentDone` | `patientId, medicId, kind` | 17 | 10 (xp) |
| `ThreatWarning` | `kind, civ, sizeBand, edge, breakers[], bonecaller?, wary?, cause?[, species][, aim, people, tile, easy? or aim, dwarfId, name, captain, brother?]` | 18 (`cause`: the far place a raid comes for, § The answer; `aim`: `road` or `call`, § What an old hall is worth; `species` a great beast's, `kind` `beast`) | 24 (hint), ui |
| `BonecallerWarned` | `kind, edge, bodies[, drawn]` | 18 (with a `ThreatWarning` whose party brings a bone-caller; `bodies`: 13's `bodiesInTheOpen`; `drawn` when they brought it, not the peril) | ui |
| `CaptainArtifactWarned` | `kind, edge, name, itemType, material, lines[], returned` | 18 (with a `ThreatWarning` whose captain carries an artifact; `lines`: every sentence of its traits and its quirk; `returned`: it was the hall's) | 24 (hint), ui |
| `CaptainArtifactLeft` | `name` | 18 (a captain leaves the map with the artifact it carries, not with one it looted) | ui |
| `RaidArrived` | `partyId, kind, size, edge[, aim]` | 18 | 15, 16, 20, 21, 25, ui |
| `RaidEnded` | `partyId, outcome[, by, byWhat, byId, byName, bySex, byCount, byFell]` | 18 (`by`…: who of the hall did it alone, § Party AI, Who drove them off) | 15, 21, 24 (milestone), ui |
| `BeastArrived` | `partyId, id, species, edge, tile[, name]` | 18 § Great beasts (`name`: the dwarf a black hound comes for) | ui |
| `BeastSeen` | `partyId, id, species` | 18 § Great beasts (`id` a dwarf who sees the beast for the first time this visit) | 15 |
| `BeastEngaged` | `partyId, id, species, by` | 18 § Great beasts (the fortress's first blow landed; `by` who struck, 0 for a trap) | ui |
| `BeastFed` | `partyId, id, species, took[]` | 18 § Great beasts (at the day's end, what it took that day: `[{ what, id, material?, count }]`) | ui |
| `BeastLeft` | `partyId, species, outcome, took[], engaged, owners[], killed` | 18 § Great beasts (`outcome`: `left`, `sated`, `driven_off` or `slain`; `owners` the dwarves whose own things or pets it took; `killed` the dwarves it killed) | 15, 24 (milestone, legend), ui |
| `BeastBuilt` | `id, buildingType, tile, inputs[], under` | 18 § Great beasts (the dawn troll has pulled its heap over itself, or the sun has caught it; `under` the troll, else 0) | 14 (the building) |
| `BeastCalledOff` | `species, name, why` | 18 § Great beasts (the dwarf the black hound wanted is dead before it comes, or, `why` `no_way`, a warned beast has no way to the hall from any edge) | ui |
| `BeastMark` | `species, id, name, out` | 18 § Great beasts (the dwarf it wants: told three hours before dusk, or, with `out`, that no door is between them) | ui |
| `BeastSpotted` | `partyId, id, species, tile` | 18 § Great beasts (somebody has seen it in the dark) | ui |
| `BeastRose` | `partyId, id, species, tile` | 18 § Great beasts (dusk: one that was gone for the day is back) | ui |
| `BeastWentUnder` | `partyId, id, species, tile` | 18 § Great beasts (the dawn troll sleeps under its stones) | ui |
| `ColdMoved` | `id, tile, radius` | 18 § Great beasts (the rime wyrm has gone two tiles, or is gone: `tile` -1) | 05 (the cold round it) |
| `SaplingSown` | `tile, id` | 18 § Great beasts (old root has walked ten tiles more) | 07 (a sapling, where one can stand) |
| `CropEaten` | `tile, id[, how]` | 18 § Great beasts (a beast has eaten the ripe crop), 08 § Habits, herd_response (`how`: `trampled`, a tile a running herd has trodden) | 07 (pulls it) |
| `ThiefSpotted` / `ThiefEscaped` | `id[, byId]` / `id, partyId, itemId, ownerId, itemType, material, count[, whose, dish]` or `id, partyId, animalId, species` | 18 (`byId`, a lingerer that spotted the thief, § Stealth) | 13 (wealth), 15, ui |
| `AmbushSprung` | `partyId[, tile, onId]` | 18 | 21, 25, ui |
| `HostileSpawned` | `id, partyId` | 18 | 16 |
| `MonsterSpawned` / `MonsterEmerged` | `id, cavern, how, tile` / `ids[], tile` | 18 (`how` `breach`, `way`, `woke` or `came`, and `tile` of a `way`: § Cavern monsters) | ui; 25 (`MonsterEmerged`: the `deep` draughts) |
| `DeepStirred` | `level` | 18 | 15, 25 (the `deep` draughts), ui |
| `HostileFled` | `id[, nerve, species]` | 18 | ui (a note when `nerve`: a raider that lost its nerve, 18 § Morale) |
| `DoorBreakAttempt` | `id, doorId[, ram, strikes, engine, eaten]` (`eaten`: the door is gone at once, into something's belly; `strikes`: the strikes it counts, for a catapult's stone; `engine`: a catapult's) | 18, 08 (`eaten`, § Habits) | 14 |
| `RamDropped` | `partyId, id, tile` | 18 | ui |
| `RamAtFace` | `partyId, id, tile, kind, material` | 18 (a ram's first strike at each door or wall it turns to) | ui |
| `LockPickHeard` | `partyId, id, doorId, tile, kind, material, by` | 18 | ui |
| `LockPicked` | `partyId, id, doorId, tile, kind, material[, wrong]` | 18 | 14, ui |
| `TunnelHeard` | `partyId, id, tile, into, by[, digger]` | 18 | ui |
| `TunnelClose` | `partyId, id, tile, into, left, by[, digger]` | 18 | ui |
| `TunnelBroke` | `partyId, id, tile, into[, digger]` | 18 | ui |
| `RockgnawLoose` | `partyId, id, tile, cause` | 18 | ui |
| `RockgnawGone` | `id, tile` | 18 | ui |
| `EngravingDefaced` | `partyId, id, tile` | 18 | ui |
| `PowderPacking` | `partyId, id, tile, kind, material, kegs` | 18 (a goblin powder crew began packing its charge) | ui |
| `PowderFuseLit` | `partyId, id, tile, kind, material, kegs` | 18 (the charge is laid with 03, its fuse lit) | ui |
| `PowderBlown` | `partyId, tile, kind, material` | 18 (a blast took the lit charge's face) | ui |
| `PowderMisfired` | `partyId, id, tile, kind, material, caught, slab` | 18 (the charge went off early, centred on the packer) | ui |
| `PowderDrowned` | `partyId, tile, kind, material` | 18 (water beside the face; the charge fails) | ui |
| `LadderRaised` | `partyId, id, tile, foot, landing, material` | 18 (a ladder crew raised its scaling ladder against a built wall; `tile` the wall's) | ui, render |
| `LadderClimbed` | `partyId, id, tile, landing, material` | 18 (the first raider over a ladder since it went up) | ui |
| `LadderPushed` | `partyId, id, tile, material, broken, fell` (`id` the dwarf who pushed it; `fell` the raider on it, or 0) | 18 (a fortress dwarf at its head pushed a ladder down) | ui, render |
| `LadderDropped` | `partyId, id, tile` | 18 (a carrier fell; the ladder is dropped where the other stands) | ui |
| `EngineSet` | `partyId, id, tile, from, kind, material` | 18 (a catapult in place throws its first stone at a face; `from` its tile) | ui |
| `EngineShot` | `partyId, id, tile, from, hit` | 18 (a catapult's stone; `hit` false where it missed its face) | render |
| `EngineSmashed` | `partyId, id, tile` | 18 (a catapult smashed by the fortress: its frame or its arm destroyed) | ui |
| `EngineTaken` | `partyId, id, tile, logs` | 18 (a catapult whose crew is gone, or whose party leaves, taken by the fortress) | ui |
| `RaidShutOut` | `partyId, tile, nothing, why[]` | 18 (a raid or siege that finds no way in, once its look is over) | ui |
| `PartyFreezing` | `partyId, tile, snow` | 18 (a waiting party most of which stands in a cold that wounds, once) | ui |
| `LeftToFrost` | `count, tile, thieves, snow` | 18 (those a party left behind senseless die of the frost) | ui |
| `OutdoorWrecked` | `partyId, id, tile, tiles[], how, what, buildingId, buildingType, number, zoneId` | 18 (raiders set a thing outside alight, broke it, trod it down, or it has burnt down; a great beast set it alight) | 07 (trampled crops), 14 (a building broken or burned), ui |
| `YardLost` | `partyId, buildings[], crops, goods, animals, fences` | 18 (what a party wrecked outside, once it has gone and its fires are out) | ui |
| `SiegeTalk` | `partyId, id, tile, how, line, count` | 18 (a word said on either side of the door while a siege is shut out: `how` `shout` or `hearth`, `line` 1 to 5, `count` the raiders left) | ui |
| `RaidersShutIn` | `partyId, what, purpose, count, tile, kind, buildingId, material, by, loot, arms` | 18 (§ Party AI, Shut in: `what` `work` (`by` a `breaker`, `picklock` or `ram`), `cornered` (`loot` in hand), `fed` (`loot` meals eaten), `paid` (`loot` and `arms` laid down), `waited`, `broken`, `rush`, `starved` or `kept`; `kind` `door`, `hatch`, `bridge`, `gate` or `wall`) | 18 (`kept`: renown), ui |
| `RaidersOffer` | `partyId, id, tile, purpose, count, loot, kind, buildingId, material` | 18 (§ Party AI, Shut in: `id` speaks for those shut in; answered by `AnswerRaiders`) | ui |
| `RestlessRose` | `count[, tile, rising]` | 18 | ui (`tile`, where the first stood up; `rising`, the risings row's id; absent for `restless_dead`) |
| `RestlessNear` | `id, targetId, tile` | 18 (a restless dead takes a dwarf within its reach for its quarry) | ui (once a night) |
| `RevenantKnown` | `name, tile, itemId` | 18 (the first tick of a fortress on an old battlefield; `itemId` his skull, `tile` where it lies) | ui |
| `RevenantStirs` | `name, tile, itemId` | 18 | ui |
| `RevenantRose` | `id, name, tile, times` | 18 (`times` he has risen, this time counted) | ui |
| `RevenantFell` | `name, by, killerId, tile, times, again` | 18 (`by` `dawn` or `slain`; `times` he has been struck down; `again` while his skull is unburied; `killerName` and `killerSpecies` as `CreatureDied` has them) | ui |
| `RevenantRested` | `name, tile, itemId` | 18 (`itemId` his axe) | 15, 24 (milestone), ui |
| `RevenantGone` | `name, reason[, civ]` | 18 (`sold`, `stolen` or `destroyed`; `civ` the caravan's that left with his skull) | ui |
| `MistGathering` | `day, count, tile, bodies` | 18 § Mist nights (at dusk the day before; `day` the mist night's, `count` how many come up out of the mere, `tile` its shore's nearest the wagon, `bodies` the bog bodies on the map, `[{ itemId, tile }]`) | ui |
| `MistPassed` | `reason` | 18 § Mist nights (a mist night on which nothing walked: `frozen` or `no_way`) | ui |
| `BogBodySurfaced` | `itemId, tile, buried, total[, findType, findMaterial]` | 18 § Mist nights (at the sunrise after a mist night; the find's type and material the first time a body comes up) | ui |
| `MereQuiet` | `buried, total` | 18 § Mist nights (the mere has no more dead, in it or on the map) | 15, legend, ui |
| `PerilRose` | `peril` | 18 | ui |
| `WebSpun` | `tiles[]` | 18 | 03 (flag), 23 |
| `WebsHold` | `tile, count, of` | 18 (§ Cavern monsters, Webs in the hall: several of the hall were held by webs in one day; `of` whose the web is: `chore`, `spider` or `ranch`) | ui |
| `TrapTriggered` / `TrapSpent` / `TrapJammed` / `TrapRearmed` | `trapId[, creatureId, kind, outcome]` | 19 | 08 (cage), 18 (spotting, morale), ui |
| `CreatureCaged` | `creatureId, cageItemId, yielded` | 19 | 08, 13, 18, ui |
| `MechanismTriggered` | `sourceId, on` | 19 | 14 |
| `LeverIdle` | `leverId, linked, tile` | 19 (a lever pulled that moved nothing; `linked` whether it is linked to anything) | ui |
| `CaravanArrived` | `civ[, …]` | 20 | 15, ui |
| `CaravanWaiting` | `civ, partyId, edge, reason, days[, depotId, tile, depotSide]` | 20 | ui |
| `CaravanOilLost` | `civ, partyId` | 20 (the caravan arrived a wagon short: its cask of blasting oil went off on the road) | ui |
| `TraderArtifactShown` | `itemId, civ, name, itemType, material, price, last` | 20 (a caravan arrives with an artifact to sell; `last`: its second and last showing) | ui |
| `RequestMisread` | `civ, partyId, itemType, material, count, say` | 20 (at the depot: a trader misread a request and brought far more; `material` empty for an animal, `say` which of the lines tells it) | ui |
| `CaravanAtDepot` | `civ, partyId, depotId` | 20 | ui |
| `CaravanDeparted` / `CaravanLost` / `CaravanAttacked` | `civ[, …]` | 20 | 18 (departed, `reason: given_up` when its people came for one with nobody awake: the revenant's skull sold; attacked → nothing; reputation in 20), ui |
| `CaravanHitAstray` | `civ, partyId, id, shooterId, missile` | 20 | ui (an alert: a missile or spell of the fortress's hit one of the caravan by mistake) |
| `TradeCompleted` / `TradeRefused` / `GiftGiven` | `civ, givenValue, receivedValue, meals?` (the trade's meals, when some were paid at half: 20 § Meals) / `shortfall` / `civ, value` | 20 | 10 (xp), 18 (renown), ui |
| `TradeMissed` | `civ, depotId, traderId[, reason]` | 20 | ui (an alert: the stay ended with a trade request waiting; with `reason: merchants_down`, its merchants lay unconscious) |
| `CaravanLeaving` | `civ, partyId, depotId[, reason]` | 20 | ui (an alert: a caravan nothing was traded with leaves tomorrow; with `reason: waiting`, a caravan still waiting at the edge for a depot gives up tomorrow; with `reason: raiders`, one with no guards packs up before raiders at its depot; with `reason: downed`, one on its way in turns back with its unconscious; with `reason: stray`, one goes home after a merchant died of a shot gone astray; with `reason: robbed`, one whose people the hall has robbed packs up; with `reason: merchants_down`, its merchants lie unconscious the day before it leaves) |
| `DepotGoodsReturned` | `depotId, count` | 20 | ui (a note: a caravan's departure took the goods left at a depot back to stock) |
| `ReputationChanged` | `civ, delta, reason` | 20 | 21 (Mountainhome), ui |
| `StandingFaded` | `civs[]` | 20 (on day `STANDING_DAY` of spring: the peoples whose standing the turn of the year lowered) | ui (one note for them all) |
| `ImmigrantsArrived` | `ids[], count, children, guaranteed[, feast, traveller, guest][, heard, heardTier, zoneId]` | 21 | 11, 12 (the bringing check), 15, ui |
| `TravellerOffered` | `id, name, civ, skill, tile, hours` | 21 (on `HourPassed`, in the snow of one winter in three at most: who stands at the door, and how long) | ui |
| `TravellerLetIn` | `id, name, civ` | 21 (on `AnswerTraveller`, a yes) | ui |
| `TravellerFlaw` | `id, name, flaw` | 21 (at supper on `TRAVELLER_FLAW_DAYS`: `flaw` is `thirsty` or `same_tale`) | 15, ui |
| `TravellerPaid` | `id, name, civ, ate, drank, pay[, what, of, n, tile, side]` | 21 (at the first quiet supper of spring: `pay` is `tale` (`what` `artifact`, `vault`, `beast` or `road`), `mark` (`what` `vault` or `vein`, at `tile`) or `stay`; `of` names it, `n` is a depth in levels or a season, `side` where a vault lies from the hearth: a compass point, or `under`) | 15, ui |
| `TravellerLeft` | `id, name, civ, reason` | 21 (`reason` is `refused`, `unanswered`, `sent` or `hungry`) | ui |
| `TravellerWord` | `name, civ, fate, refused` | 21 (on `DayPassed`, in the spring after a `TravellerLeft`: `fate` is `home` or `snow`) | ui |
| `TravellerDied` | `id, name, civ, guest` | 21 (on their `CreatureDied`; `guest` when they had sat at the hearth) | 15, ui |
| `GuestCame` | `id, kind, name, civ, hours[, tile, skill, item, dead, deadName, relation, hall, due, count]` | 21 (28 § At the door, on `HourPassed`: `kind` is `maker`, `kin`, `mother` or `thane`; a Thane's rider has `id` 0 and says when, `due`, and how many) | ui |
| `GuestLetIn` | `id, kind, name, civ[, due, hall]` | 21 (on `AnswerGuest`, a yes) | ui |
| `GuestLine` | `id, line, name[, hours, item, dead, deadName, hall, due, short[], tile]` | 21 (`line` is `waits`, `rider_waits`, `asks`, `sat_up`, `soon`, `late`, `arrived` or `left`: 28) | 10 (`sat_up`: the lingerer goes at sunrise), ui |
| `GuestFeast` | `id, name, hall, guests, grade, short[]` | 21 (28 § The Thane next door; `short` names what is wanting) | 10 (holds the evening), ui |
| `GuestGone` | `id, kind, name, civ, end[, item, bars, byId, skill, pupil, dead, deadName, hall]` | 21 (how it came out, `end`: 28) | 10 (`lesson`: an idea), 14 (`took`: the dead is at rest), 15, 18 (`mother`), 20, ui |
| `GuestDied` | `id, kind, name, civ, first` | 21 (on their `CreatureDied`; `first`: not one of a Thane's company) | 15, 20, ui |
| `ImmigrationSkipped` | `reason[, wealth, need, spirit, asked]` | 21 | ui (`wealth` and `need`, the fortress's wealth and the bar, with reason `wealth`; `spirit`, the hall spirit rounded down, with reason `spirit`) |
| `ImmigrantsWaiting` | `count, kind[, species, n, days]` | 21 | ui (an alert, once a wave: newcomers wait on the road for a raid, siege, bandits or sprung ambush; `kind` `hunters`: for `n` of a `species` that hunt near their way in, `days` at most; `kind` `no_way`: they have found no way in for half a day) |
| `EntitiesMoved` | `moves: [id, from, to][]` | core movement helper | 03, 04, 18, 19 |
| `Fell` | `id, levels, landedOn` | core movement helper; 18 (a raider on a ladder pushed down, 18 § Siege breakers, ladders; no `landedOn`) | 17 |
| `AttuneSession` | `id, xp, mishap` | 25 | 15 |
| `Mishap` | `id, kind, buildingId, tile` | 25 | 05 (a mishap with a tile: `fire`, `blaze`), 14 (`scorched_circle`), 15, ui |
| `FireHit` | `id, attackerId, tile` | 25 (an `ignite` effect landed on a creature: a `fire_tipped` hit, a `blaze` blow) | 13 (the powder it carries goes off, 03 § Blasting, the hazards) |
| `CreatureStunned` | `id, until` | 25, 03 (knocked down by a blast), 16 (by a charge, or a charger by a wall) | 11, 17 |
| `FirstRunecaster` | `id` | 25 | 15, 24 (legend), ui |
| `SpellCast` | `casterId, spellId, targetId, tile, burned` | 25 (casts ride 16's loop; a firebloom's bloom) | ui (a bloom that burned a fortress creature) |
| `SpellBloomed` | `casterId, tile` | 25 (a firebloom's bloom) | ui (the compositor's flash) |
| `RuneSpent` | `id` | 25 | ui |
| `VialDrunk` | `id, sick` | 25 | 15 (`sick`), ui (none) |
| `Warded` | `id` | 25 | 15 |
| `Mended` | `id, casterId` | 25 | 15, 17 |
| `DraughtDrunk` | `id, draughtId, calm, again` | 25 | 15, ui (none) |
| `SummonCalled` | `id, casterId` | 25 | 24 (milestone) |
| `SummonTurned` | `id` | 25 | 15, 18, ui |
| `SummonFaded` | `id` | 25 | 17 |
| `WispAppeared` | `id, tile` | 25 (a called wisp; a loose wisp) | 15 |
| `PutToFlight` | `id, sourceId` | 25 (a Dread or a fearsome blow adds a `flee` effect) | 15 |
| `FlierSwooped` | `id, dwarfId, species` | 08 (a flier's first dive at a fortress creature, once a flier, `dwarfId` the creature; § Fliers) | ui |
| `AnimalLostNerve` | `id, dwarfId, species, count, how` | 08 (an animal that wounded a dwarf in a region of peril 0 lets go and runs, `count` of its pack with it; `how` `one` or `pack`; § Wild behavior); 18 (a cavern's creature that has its fill goes home, `how` `one` or `fill`; § Cavern monsters) | ui |
| `Raised` | `id, casterId, corpseItemId, fromSpecies, dwarfId, name, tile, first` | 25 (a bone-caller's Raise answered; `dwarfId` 0 and no name for a stranger; `first`: its caller's first) | 15, 18, ui |
| `RisenFell` | `id, dwarfId, name, tile, cause, itemId` | 13 (a risen's death; `itemId` its skeleton or bones) | 15, ui |
| `RisenReleased` | `casterId, count, reason` | 25 (`reason`: `caller_died`, `caller_caged` or `caller_left`) | ui |
| `SentryCalled` | `id, species, cause, tile[, targetId[, target]][, who, civ]` | 08 (§ Habits, signal; `cause`: `hidden`, `dangerous` or `stranger`; `target`: a dangerous one's species, named even when it is gone before the line is read; `who`: `caravan` or `migrants`) | 18 (`hidden`: `targetId` is spotted), 15 (`stranger`), ui |
| `HeraldGathered` | `species, edge` | 08 (§ Habits, signal: a war party due) | ui |
| `HabitActed` | `id, species, habit, act, count, tile, told[, itemType, material][, of, name][, bodyId][, smell][, nest, there][, dwarfId]` | 08 (`there`: the things in that nest with this one; `nest`: the tree a thing is taken to, where the line's place is; § Habits, forage and works_terrain; `bodyId`: the water a fish came out of; `smell`: what drew it; `told`: the note's `act`, `alert` for a dwarf's body carried off, `eaten` for one eaten, `nest_full` for the thing that fills a nest, `danger` with `act` `near` and the `dwarfId` when it comes close to a dwarf outdoors, or `none`; a hunter that eats its kill, a dwarf, emits it with `habit` `hunt`; `of`: a body's species, `name` a dwarf's) | 04 (`act` `dam`: `tile` is the dam's floor, and the water on the bed under it is gone), 09 (`bodyId`: one fish less), ui |
| `HerdMoved` | `species, how, from, to, count, tile, told` | 08 (§ Habits, herd_response: `how` is `run`, `from` one side of the map `to` another, or `ring`; `told`: `how`, or `none`) | ui |
| `HerdPassage` | `species, from, to, when, count` | 08 (§ Habits, passage; `when`: `due` the day before, `begun` as the herd comes) | ui |
| `VerminSeen` | `species, count, loose` | 08 (§ Vermin: the first of a season) | ui |
| `VerminKilled` | `species, by[, gift]` | 08 (§ Vermin; `gift`: the pet's dwarf, on whose bed it lies) | 15 |
| `BestiaryEntry` | `species, what[, whole]` | 08 (§ Bestiary; `what`: `seen`, `killed`, `caged`, `tamed` or `given`; `whole`: every surface species of the region is now known) | 24 (Legend) |
| `HartSeen` | `dwarfId, tile, first` | 08 (§ The pale hart: a dwarf's first sight of it; `first`: the hall's) | 15, 24, ui |
| `HartDied` | `tile, seen` | 08 (§ The pale hart; `seen` the dwarves who had seen it; not emitted when nobody has) | 15, ui |
| `PyreLit` | `id, tile, bodies, foes, great, byId` | 14 (§ The pyre; `bodies` laid on it, `foes` of them of hostile peoples and creatures; `great`: `PYRE_GREAT` or more; `byId`: who set its match) | ui |
| `PyreBurnt` | `id, tile, bodies, ash` | 14 (§ The pyre; `ash`: the bone ash left at `tile`) | ui |
| `PyreWatched` | `id, buildingId, tile` | 10 (§ Social, comfort, joy, At the pyre) | 14, 15 |
| `PyreFeared` | `partyId, kind` | 18 (§ Morale; a goblin party that has seen a great pyre arrives; `kind`: its purpose) | ui |
| `PlaceLearned` | `place, kind, known, from[, civ][, said]` | 27 (`said`: the good the hall lacks that it was told for, an id of `RARE_GOODS`; `place`: its key, `<kind>:<region>`; `known`: `rumoured`, `known` or `scouted`; `from`: `traders`, with their `civ`, or `scouts`; § What the hall knows) | ui |
| `SortieMustering` | `sortieId, place, way, members, hands, beasts` | 27 (a raid of the hall's is ordered; `way`: `storm`, `sneak` or `scout`; § The muster) | ui |
| `SortieCancelled` | `sortieId, place, why, missing` | 27 (`why`: `player`, `too_few`, `threat`, `short_supplies`, `no_way` or `no_way_in`; `missing`: with `too_few`, for whom the others waited in vain) | ui |
| `SortieLeft` | `sortieId, place, way, dwarves, beasts, dueTick, stayed` | 27 (they step off the map; `stayed`: those of the order whom the player left at home; § The road) | ui |
| `SortieRunner` | `sortieId, dwarfId, place, outcome, hurt, dead, taken` | 27 (one comes ahead with the news; § The road) | 17 (its wounds), ui |
| `SortieWaiting` | `sortieId, place, kind` | 27 (due, but a hostile party of `kind` is near; once a raid) | ui |
| `SortieReturned` | `sortieId, place, outcome, home, dead, taken, beasts, sent, takings, sought, left, ours[, lie]` | 27 (the count at the gate; `lie`: with `outcome` `dead_lie`, how many of the dead lie there still; `ours`: how many of the hall's own things that lay there came home; `takings`: the goods laid down, § The takings; `sought`: the first good the order names that came home, by the id it names it by, else ''; `left`: the names of those who lie there still; `outcome`: `won`, `slipped_out`, `turned_back`, `empty` or `looked`; § Coming home) | 17 (their wounds), 15, ui |
| `SortieOverdue` | `sortieId, place, dueTick, dwarves` | 27 | 15 (their friends), ui |
| `SortieLost` | `sortieId, place, dead, names, taken` | 27 (nobody is coming; `names`: the dead by name, who are gone from the hall by then) | ui |
| `StrayCameHome` | `sortieId, place, animalId` | 27 (an animal of a raid that is lost) | 17, ui |
| `CaptiveHeld` | `dwarfId, place, ransom[, until]` | 27 (the hall hears that a people has one of its own; `ransom`: they will ask a price; `until`: a trading people sends him home then; § The taken) | 15 (his friends), ui |
| `CaptiveReturned` | `dwarfId, place, how, days, skill?, kept?` | 27 (`how`: `bought`, `freed`, `walked` or `sent`; `skill`: what he learned there; `kept`: the type of the weapon they kept) | 15, 17, ui |
| `CaptiveLost` | `dwarfId, place` | 27 (given up after a year; his `CreatureDied` follows) | ui |
| `RansomAsked` | `dwarfId, place, good, material, count` | 27 | ui |
| `RansomPaid` | `dwarfId, place, good, material, count, dueTick` | 27 (`PayRansom`) | ui |
| `StrangerFreed` | `place, civ, how, dwarfId?` | 27 (somebody not of the hall is out of a cage; `how`: `stays`, with his id, or `goes`; § The freed) | 20, ui |
| `PlaceSacked` | `place, kind[, civ][, beast], outcome, seen, standing[, out], slain, loot[, mounds][, first]` | 27 (a fight with a people, or with a great beast in its lair (`beast`), is told of; `mounds`: opened there; `first`: true for the first hold the hall takes; `out`: true where the beast was not at home; `slain`: `{ species, n }` each; `loot`: ☼; § What each people does back) | 15 (a settlement), 18, 20, 24 |
| `ReprisalOwed` | `place, notBefore` | 18 (§ The answer) | ui |
| `CavernKeptOut` | `cavern, id` | 18 (§ Cavern monsters, Keep out; `id`: the first of the monsters about) | 10, 11, ui |
| `CavernFreed` | `cavern, how` | 18 (§ Cavern monsters, Keep out; `how`: `gone` or `lifted`) | 11, ui |
| `WentPastBeast` | `dwarfId, need` | 10 (§ Behavior selection, step 4: at a critical `hunger` or `thirst` he goes past a beast that the hall keeps away from; once a day for each dwarf) | ui |
| `BeastLetLie` | `dwarfId, id, species` | 10 (§ Behavior selection, *Let it lie*: a dwarf who has hidden for `LET_LIE_TICKS` from a wild beast `id` that sleeps goes about past it; once for each beast) | ui |
| `WoundedCutOff` | `dwarfId[, friendId]` | 18 (§ Cavern monsters, Keep out: a wounded dwarf lies in a cavern that is kept out of, and every way to him leads past a beast; `friendId`: who is with him and binds or holds the wound; once a day for each) | ui |
| `GraveRobbed` | `place, graves` | 27 (`graves`: `{ grave, things[] }` for each mound whose own dead was left; 18 § What a grave wants back) | 18, ui |
| `GraveWalkerCame` | `id, place, tile, goods, nights` | 18 (§ What a grave wants back; `goods`: `{ type, material, quality }` each; `nights`: how often it has come) | ui |
| `GraveWalkerGone` | `id, place, grave, how, took, left, again[, killerId]` | 18 (`how`: `has`, `dawn` or `slain`; `again`: it comes another night) | 20, ui |
| `BeastRobbed` | `species, place[, out]` | 18 (§ Great beasts, A lair robbed; `out`: it was not at home) | ui |
| `GoblinsQuiet` | `place, until, how` | 18 (§ The answer; `how`: `lull`, `settled` or `used`) | ui |
| `GrudgeWritten` | `place, lines` | 27 (a party is gone, or a raid of the hall's left something: the numbers of the lines written) | ui |
| `GrudgeStruck` | `place, lines, how, owners, makers, friends, dead` | 27 (things came home or a place was taken; `how`: `struck`, `some`, `sold`; whom it touches; the names of the dead answered for) | 15, ui |
| `TaleKept` | `sortieId, on` | 27 (the player keeps a raid's tale, or lets it go; § The tale) | ui (none) |
| `SortieShort` | `sortieId, place, here, missing, until` | 27 (the time of the muster is up and somebody has not come; the player is asked; `until`: when it is called off with no answer; § The muster) | ui |
| `CaptainCalls` | `partyId, id, dwarfId, name, captain, until, tile` | 18 (a raid's captain stands before the hall and calls a dwarf out; § What an old hall is worth) | ui |
| `CaptainAnswered` | `partyId, how, dwarfId, name, captain, tile` | 18 (`how`: `won`, `lost`, `spared`, `refused`, `broken`) | ui |
| `CaravanHeld` | `civ, edge, days` | 20 (goblins lie on its road; § Movement, the road held) | ui |
| `CaravanTurnedBack` | `civ, edge` | 20 (nobody cleared its road; with `reason: passes`, the passes were shut at temper 4 and it never set out) | ui |
| `BanditsHandedOver` | `civ, count` | 20 (the Hillfolk's caravan takes the hall's caged bandits home; § Reputation effects) | ui |

For a need errand's `ItemReleased`, `jobId` carries the eating or drinking dwarf's id; for a job reservation it carries the job id.

For `WorkshopBlocked`, `input` names the missing recipe input match when reason is `missing_input`, or `fuel` for a fuel shortage, and the item types out of reach ('|'-joined) when reason is `out_of_reach`; `cloth_kept` names none (12 § Cloth kept for dressings); `material_kept` names the recipe input match whose units are kept for another order (12 § Materials kept for orders). The container class remains in `container` for `no_empty_container`. `WorkOrderSkipped` names the item types out of reach in `input` the same way.

## Notes for implementers

- Subscribers listed as "ui (none)" exist for the log's optional verbose filter and the debug panel; they need no announcement row.
- Events carrying `ids` of destroyed entities are still delivered; handlers check `alive`.
- A row lists the fields every emitter sets; an emitter may add the fields its subscribers read. `ZoneChanged` names the zone's type `zoneType` and carries the zone's `tiles`. `BuildingPlaced`, `BuildingCompleted` and `BuildingRemoved` name the type `buildingType`; `BuildingPlaced` also carries `tiles`, and the other two carry the building's wealth `value`. `CreatureDied` also carries `tile`, `species`, `name`, `faction`, `wildState` (a wild victim's behavior state, absent for others), `petOf` (the owner of a pet, 0 for none; the log reads it, since the pet is gone when the line is drawn), `ageTicks` and `wornItems`: the dwarf-death thoughts read `species`, `faction` and `ageTicks`. A fortress dwarf's also carries `profession` (its profession's name) and `trait` (the content id of its first personality trait), for its epitaph (14 § Burial). A dwarf's `bled_out` death whose bleeding was not bandaged carries `untreated` (`no_dressing`, `dressing_held`, `dressing_shut_out`, `dressing_out_of_reach`, these two with `.depot` when all the cloth lies at a depot, `no_medic` or `no_way`, 17 § Player-facing behavior), which the death line reads; a dwarf's `NoDressing` raised while the fortress has cloth its carers cannot reach carries `reason` (`dressing_shut_out` or `dressing_out_of_reach`) and, when all of it lies at a depot, `depotId`, and one raised while other wounded's dressing jobs hold all its cloth carries `reason` (`dressing_held` or `dressing_promised`) with `n` and `others`, which its line reads. With a killer it carries `killerName` and `killerSpecies` (no species for a trap, named by its building), so the death line can name a killer that is gone. Every emitter goes through 17's death, so a death outside 17 (04's `frozen`, 08's `slaughter`, 18's `dawn`) carries the same fields; one whose emitter leaves its own remains (08's slaughter, 18's restless dead) also carries `noCorpse: true`, and 13 makes no corpse for it. `KillRecorded` carries the names and species of both creatures because the victim is gone when a line is drawn; `hostile` is whether the victim was an enemy of the killer, and `hunted` is true when the victim was the quarry of a claimed hunt job, which `HuntKill` announces; a trap's kill names the trap building as `killerName`. `HuntKill` also carries `targetSpecies`, the quarry's species index, for the same reason; `HuntAbandoned` carries the quarry's `species` when its reason is `escaped`. `MealEaten` also carries `mealType`, `seasoned` (the material ids of the meal's seasonings) when it has any, `candlelit: true` for a meal at a table in comfort light (14 § Candle stands and lanterns), `feast: true` for a feast's serving (10 § Feasts), `mug: true` for a meal at a seat whose table holds its mug (14 § Mugs at the table) and `seat`, the chair, for a meal at a table (15 § Likes); `SmokyFuelBurned` from 10 is a candle's tallow smoke, with `workshopId` 0 and the `dwarfId` it is given to, and `ItemDestroyed` also carries `quality`. `DamageDealt` from 25 also carries `clean: true`: 17 makes that wound already cleaned. `SulkHappened` also carries what the sulk chose: `partnerId` (argue), `targetTile` (weep), `itemId` (hoard) or `buildingId` (break).
- `TilesChanged` is emitted by 03 only. When 04, 05 or 14 change tiles through the terrain API, 03 batches them into the same tick's event.
- The announcement registry (24) has one row per event marked `ui` with a severity from the system document that emits it.
