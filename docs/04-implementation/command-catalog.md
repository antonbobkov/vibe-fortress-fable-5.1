# Command Catalog

**Owner:** implementation · **Depends on:** [`../01-architecture/module-interfaces.md`](../01-architecture/module-interfaces.md), every system document

Every command, its fields, its owning system, its validation and the events its application emits. Rejection reasons are from the fixed list at the end. A handler validates the type of each field before using it. If a handler throws, the command phase records `precondition_failed`, emits `CommandRejected` and continues the remaining queue without losing a tick. Commands are applied at the start of a tick in submission order. While paused, the host runs the same command phase immediately, stamped with the next tick's number, without running any other tick phase. Rejections reach presentation at once; other command events wait for the normal tick dispatch.

| Command | Fields | Owner | Validation (reject reason) | Emits |
|---|---|---|---|---|
| `Designate` | `tiles[], kind, priority, kegs?, charge?, direction?` | 03 | each tile in bounds; kind precondition per 03's transition table for tiles that are discovered (undiscovered tiles accepted blind, but left out for `chop` and `gather`, `precondition_failed` when none is left); `deepsilver_unconfirmed` if any tile is known deepsilver and `deepsilverConfirmed` is false; `harvest_ice` leaves out tiles cut less than `ICE_RECUT_DAYS` ago (`precondition_failed` when none is left); `ignite_unconfirmed` for an `ignite` while `igniteConfirmed` is false; for `blast`, `charge` `keg` (absent), `oil` or `rune`, `kegs` 1 to `BLAST_CAP_KEGS` when given (casks of `oil`: to `BLAST_CAP_KEGS / OIL_KEGS`; a `rune`: 1) and a `rune`'s `direction` `n`, `e`, `s` or `w` (`out_of_range` otherwise), and no charge laid on a tile (`precondition_failed`) | `JobCreated` via producer |
| `UndoDesignation` | `tiles[]` | 03 | tiles have designations without progress (`has_progress` otherwise, partial) | `JobCancelled` |
| `SetDesignationPriority` | `tiles[], priority` | 03 | designations exist; Designate tool applies it to the still-designated tiles of its last batch | — |
| `SetTraffic` | `tiles[], mode` | 03 | in bounds | `TilesChanged` |
| `DesignateStairwell` | `x, y, zTop, zBottom` | 03 | integer coordinates in the map (`out_of_bounds`); `zTop > zBottom` | as Designate |
| `DesignateHarvest` | `tiles[]` | 07 | crops at stage 3 | `JobCreated` |
| `ConfirmDeepsilver` | — | 03 | — | — (sets `deepsilverConfirmed`) |
| `ConfirmIgnite` | — | 03 | — | — (sets `igniteConfirmed`) |
| `ConfirmBarrow` | — | 03 | — | — (sets `barrowConfirmed`) |
| `SetPlotCrop` | `zoneId, season, speciesId \| 0` | 07 | zone is a farm plot; species is 0 or a known farmed plant id/integer index (`not_found` otherwise); light matches the plot kind (`light_mismatch`); a crop sown only on ash (wyrmtongue) needs every plot tile an ash tile (`not_on_ash`) | — |
| `AssignPasture` | `animalId, zoneId \| 0` | 08 | tame grazer, not a summon (`not_found`); zone is a pasture | — |
| `MarkSlaughter` / `UnmarkSlaughter` | `animalId` | 08 | tame and the fortress's own (`not_tame`), not a summon (`not_found`); not assigned to a dwarf, a squad or a chain (`assigned`), trained or not | `JobCreated` |
| `SellAnimal` | `animalId, on` | 08 | tame and the fortress's own (`not_tame`), not a summon (`not_found`); `on` is a boolean (`bad_setting`); to mark it, nobody's pet and assigned to nobody (`assigned`), and in no cage but the one it is to be sold in (`precondition_failed`) | `JobCreated` while merchants are at a depot or come to one |
| `TrainAnimal` | `animalId, kind` | 08 | not a summon (`not_found`); species trainable for kind; a kennel exists (`no_kennel`) | `JobCreated` |
| `TameCaged` | `cageId` | 08 | cage holds a tameable creature, not a summon (`not_found`), and is no trader's (`precondition_failed`); kennel exists | `JobCreated` |
| `AssignAnimal` | `animalId, dwarfId \| chainId \| squadId \| 0` | 08 | not a summon (`not_found`); trained or pet-able; target exists | — |
| `SetBreedingCap` | `species, cap` | 08 | 0–100 | — |
| `ReleaseCaged` | `cageId` | 08 | cage occupied, not a caravan's (`not_found`) | `CreatureCaged`-reverse via 19 `ReleaseCage` |
| `SetHuntable` | `species, on[, anybody]` | 09 | known wild species (`not_found` for unknown species); boolean `on`, and `anybody` when given | — |
| `SetLabor` | `dwarfId, labor, on` | 11 | adult (children: `child_labor`); `hauling` cannot be turned off for children | `JobUnblocked` retries |
| `SetLaborPriority` | `labor, priority` | 11 | 1–9 | — |
| `CancelJob` | `jobId` | 11 | job exists and is cancellable (not `completing`) | `JobCancelled` |
| `SetJobPriority` | `jobId, priority` | 11 | job open, blocked or claimed | — |
| `SetStandingOrder` | `name, on` | 11 | own table name; boolean on | — |
| `FetchDead` | `dwarfId, how` | 11 | `how` is `leave`, `now` or `wait` (`bad_setting`); the place where the dwarf fell is kept in mind (`not_found`) (11 § Blocking and retry, *Where one of us fell*) | `DeadAwaited` when it changes something |
| `AssignTitle` | `dwarfId \| 0, title` | 10 | adult; one holder per title | `TitleAssigned` |
| `RenameDwarf` | `dwarfId, name` | 10 | 1–24 characters | — |
| `SetSchedule` | `dwarfId, sleepStartHour` | 10 | 0–23 | — |
| `AddWorkOrder` | `workshopId \| 0, order` | 12 | `order` is a non-null record (`precondition_failed` otherwise); `order.studyId` orders a study instead of a recipe (12 § Studies: refused when the fortress does not study, the study is done, its `after` is not, the workshop is not its host, or it is already ordered anywhere; it is once, 1); recipe belongs to the workshop type and the fortress knows it (12 § Studies); count 1–999 or maintain threshold 1–999; `materialFilter` is null, a known material id (normalised to its index), a valid integer material index or a material class (`bad_setting` otherwise); `order.forWish { by, quality }` only on a `once` order of a recipe whose work has a quality, `by` a living dwarf of the fortress (`precondition_failed` otherwise, 12 § Work orders); `order.memorialDwarfId` only on a `make_memorial_slab` order of `once`, 1, naming a dead dwarf a slab can name and whose name nothing is to bear yet (14 § Burial, A name on a slab; an edit that keeps the order's own name is not refused for it, and null takes the name off); a transform recipe (setting a stone) is `once` only (`precondition_failed` otherwise), and `order.targetType` is null or one of its input 0 alternatives, an item id normalised to its index (`bad_setting` otherwise, and on any other recipe) | — |
| `EditWorkOrder` / `RemoveWorkOrder` / `ReorderWorkOrder` | `workshopId, index[, patch \| to]` | 12 | index valid; Edit requires a non-null record `patch` (`precondition_failed` otherwise) and validates and normalises `materialFilter`, the mode and `targetType` as AddWorkOrder before cancelling work; a study order's edit changes its priority only, and no edit turns a study order into a recipe order or back | — |
| `SetWorkshopWorker` | `workshopId, dwarfId \| 0` | 12 | dwarf has any enabled recipe labor for the workshop type | — |
| `SuspendWorkshop` | `workshopId, on` | 12 | — | `JobCancelled` if running |
| `ForbidItem` / `ClaimItem` / `DumpItem` / `MeltItem` | `itemId \| tiles[] \| typeId, on` | 13 | items exist; melt only metal items (not coal or charcoal); marks no artifact its bearer holds (`borne`; 16 § Bearing an artifact); by tiles or type lifts no mark from a good in its barrow (13) | `ItemReleased` when forbidding a reserved item cancels its job |
| `SetStockpileFilter` | `zoneId, filter` | 13 | zone is a stockpile or a hospital, not a compost heap (`not_found`); category nodes exist; material classes exist and material tags are `flux` (T-665) | — |
| `SetStockpileContainers` / `SetStockpilePriority` / `LinkStockpile` | `zoneId, …` | 13 | not a compost heap (`not_found`) | — |
| `SetStockpileCellar` | `zoneId, on` | 13 | zone is a stockpile (not a hospital); `on` is a boolean (`bad_setting`) | — |
| `SetStockpileArtifacts` | `zoneId, artifacts` | 13 | zone is a stockpile (not a hospital); `artifacts` is `any`, `only` or `none` (`bad_setting`) | — |
| `ReturnGraveGood` | `itemId, cancel?` | 13 | a good of an open barrow lying free outside its chamber (13 § Putting a grave good back); with `cancel`, an order whose haul no dwarf has begun | `JobCreated` when there is time for it |
| `PlaceBuilding` | `buildingType, origin, orientation, materialChoice, priority, width?, height?, cageId?, pieceId?` | 14 | `pieceId`, for furniture alone, a free item of its type that no planned building names (`not_found`); `cageId`, for a `cage` alone, a full cage that may be placed and that no planned Cage names (`not_found`); optional integer dimensions only for a variable footprint (`fixed_footprint` names a fixed type); footprint rules; `materialChoice` a material, or `'blocks'` for a workshop of blocks in place of its logs (not one tagged `logs_only`; otherwise `not_found`); materials exist in the fortress (`no_materials` is a warning, not a rejection: the job blocks); magma safety (`not_magma_safe`); one hearth, and a second where the fire is carried next (`hearth_exists`, `hearth_moved_lately`, `hearth_same_room`, `hearth_needs_roof`; 14 § Carry the hearth); a workshop that no recipe names and no job is worked at is refused (`precondition_failed`, "Nothing can be made there yet."); a workshop the fortress does not know is refused (`not_known`, "Craftsdwarf's workshop is not researched yet: that is done at the mason's workshop."; 12 § Studies); depot reachability is checked at caravan time | `BuildingPlaced`, `JobCreated` |
| `CancelBuilding` | `buildingId` | 14 | planned or constructing | `BuildingRemoved`, `JobCancelled` |
| `DeconstructBuilding` | `buildingId` | 14 | built or a wreck (`ruined`); not the built hearth while dwarves live (`hearth_is_home`), nor a troll's heap while it is under it (`under_it`) | `JobCreated` |
| `SetBuildingPriority` | `buildingId, priority` | 14 | planned | — |
| `UseKeptCloth` | `buildingId, on` | 14 | planned, with an input that may be cloth (`precondition_failed`); `on` a boolean (`bad_setting`) | — |
| `ChangePlannedBeds` | `from, to, count` | 14 | two buildings tagged `sleep`, not the same (`not_found`); `count` 1 or more (`out_of_range`); at least one planned `from` with no dwarf at it, or in a room not cut yet (`precondition_failed`) | `BuildingRemoved` and `BuildingPlaced` for each planned bed that changes |
| `CreateZone` | `zoneType, tiles[]` | 14 | tiles walkable (type-specific), no overlap (`overlap`), fishing and farm tile rules; a command with any bad tile is rejected whole (`bad_zone_tiles`) | `ZoneChanged` |
| `ResizeZone` / `RemoveZone` / `SetZoneSetting` | `zoneId, …` | 14 | zone exists; setting key and typed value valid for the type (`bad_setting` otherwise); owner uses AssignRoom checks; seasonal crops use SetPlotCrop checks; a farm plot's `fertilize` is a boolean | `ZoneChanged` |
| `PlanRoom` | `zoneType, tiles[], digs[], pieces[]{ buildingType, origin, orientation? }, priority?` | 14 | every tile marked for digging, or fit for the zone type and in no zone (`bad_zone_tiles`, `overlap`); every dig marked for digging (`bad_zone_tiles`); no tile in another room plan (`overlap`); 1 to `ROOM_PLAN_MAX_TILES` tiles, at most `ROOM_PLAN_MAX_PIECES` pieces, each furniture (`not_found`); priority 1–9 | as PlaceBuilding for a piece whose tile is cut; as CreateZone when nothing waits to be dug |
| `CancelRoomPlan` | `planId` | 14 | plan exists (`not_found`) | `BuildingRemoved` for its unbuilt pieces, `JobCancelled` for its digs |
| `AssignRoom` | `zoneId, dwarfId \| 0` | 14 | bedroom with a bed | `RoomAssigned` |
| `LinkMechanism` / `UnlinkMechanism` | `sourceId, targetId` | 14 | source is a lever or plate; target is linkable; mechanism available (blocks otherwise) | `JobCreated` |
| `SetDoorMode` / `SetHatchMode` | `buildingId, mode` | 14 | building has the tag | `BuildingStateChanged` |
| `SetPlateTrigger` | `plateId, trigger` | 14 | valid trigger: `{ kind: 'creatures', minSize, includeFortress }` or `{ kind: 'water' or 'magma', level }` with level 1 to 7 | — |
| `ReleaseCage` | `cageBuildingId` | 14 | occupied | `CreatureCaged` reverse (creature spawned adjacent) |
| `AssignCoffin` | `coffinId, dwarfId \| 0` | 14 | coffin free | — |
| `BuryRemains` | `itemId, cancel?` | 14 | a stranger's remains (14 § Burial, Remains); with `cancel`, an order whose job no dwarf has begun | — |
| `NameSlab` | `itemId, dwarfId \| 0` | 14 | a memorial slab of the fortress, lying or standing, with no name on it (`not_found`, `precondition_failed`); a dead dwarf a slab can name, whose name no slab bears, no `NameSlab` and no work order waits for (14 § Burial, A name on a slab); 0 withdraws an order no dwarf has begun (`has_progress` after that) | — |
| `ReleaseHeld` | `buildingId` | 14 | built and holding items (`precondition_failed` otherwise); every held item drops on the building's tile, unflagged (14 § Building wants) | — |
| `SetRackDrying` | `buildingId, rows[]` | 14 | a built drying rack (`not_found` otherwise); every row an id of `items.md` § Drying (`bad_setting`); sets which rows it takes; a held item no row of it takes drops on its tile (14 § The drying rack) | — |
| `CreateSquad` | `name` | 16 | fewer than `SQUAD_MAX_COUNT` squads | — |
| `DisbandSquad` | `squadId` | 16 | exists; none of it is away with a raid (`on_sortie`) | — |
| `SetSquadMembers` | `squadId, members[]` | 16 | adults; at most `SQUAD_MAX_SIZE`; not in another squad; none of it is away with a raid (`on_sortie`) | — |
| `SetSquadLeader` / `SetSquadMode` / `SetSquadEquipment` / `SetSquadStation` / `SetSquadPatrol` | `squadId, …` | 16 | — | — |
| `SquadOrder` | `squadId, order` | 16 | target exists; tiles walkable; `duel { dwarfId, targetId }`: the captain has called that member (16 § Squads), `targetId` 0 calls him back | `SquadOrderIssued` |
| `SetAlert` | `level` | 16 | — | `AlertChanged` |
| `SetHospitalSupplies` | `zoneId, wants` | 17 | hospital zone; wants is a supply-kind record with integer counts 0 to HOSPITAL_SUPPLY_MAX (`bad_setting` otherwise) | — |
| `SetTrapMode` | `trapId, mode` | 19 | trap exists; `mode` is `enemies` or `all` (`bad_setting`; `anyone` is a ruin's old trap's and cannot be set) | — |
| `PullLever` | `leverId` | 19 | built lever | `JobCreated` |
| `MoveToDepot` / `RemoveFromDepot` | `itemIds[]` | 20 | items exist; a depot exists (`no_depot`) | `JobCreated` |
| `TradeOpen` | `depotId` | 20 | caravan at this depot (`no_caravan`) | `JobCreated` (trade job) |
| `TradeOffer` | `give[], take[]` | 20 | session open; items are at the depot / merchant's; nothing given is an ill-omened artifact (`ill_omened`, 20 § Party, Old work) | `TradeCompleted` or `TradeRefused`, `ReputationChanged` |
| `TradeCancel` | — | 20 | session open | — |
| `SetRequests` | `civ, entries[]` | 20 | at most `REQUEST_MAX`; no entry names a never-sold item type or material, or deepsilver below `DEEPSILVER_SALE_REP` (20 § Never sold; `not_traded`) | — |
| `SetPopulationCap` | `n` | 21 | integer 20–200; outside range rejects out_of_range without changing the cap | — |
| `NameAnimal` | `animalId, name` | 08 | tame, not a summon (`not_found`); name 1–24 characters | — |
| `RenameSquad` | `squadId, name` | 16 | 1–32 characters | — |
| `RenameFortress` | `name` | core | 1–`FORTRESS_NAME_MAX_CHARS` characters | — |
| `SetSanctumApprentices` | `zoneId, dwarfIds[]` | 25 | sanctum zone (`not_found`); each id a living dwarf of the fortress (`not_found`) and an adult (`not_adult`); no id twice and at most `SANCTUM_APPRENTICES` (`member_limit`); turns their `attunement` labor on | — |
| `SetSquadStance` | `squadId, stance` | 16 | squad exists (`not_found`); `stance` is `pursue` or `hold` (`bad_setting`); writes every member's `Soldier.stance`, and a member that joins later takes it | — |
| `SetBearer` | `itemId, dwarfId` (0: nobody) | 16 | an artifact (`not_artifact`) of ours, not away with a raid (`on_sortie`): no trader's, not at the depot, not a foe's, not forbidden (`not_ours`; taking one back may be done to a forbidden one); a living grown dwarf of the fortress, free to move (`bad_dwarf`); arms that can hold it (`no_hands`); 1 of `runecraft` for a wand or staff (`no_caster`); no other artifact borne when either is Jealous (`jealous`); the skill a Proud one asks (`too_proud`) (16 § Bearing an artifact) | `BearerSet` |
| `AnswerInspiration` | `inspirationId, answer` | 10 | `answer` is `yes`, `later` or `no` (`bad_setting`); the inspiration stands (`no_inspiration`); `yes` and `later` only while it is offered (`already_held`); `later` once (`already_deferred`) | `InspirationAnswered` |
| `AnswerMidwinter` | `answer` | 10 | `answer` is `yes` or `no` (`bad_setting`); a midwinter feast stands whose evening is to come (`no_feast`) | (none) |
| `AnswerHarvest` | `answer` | 10 | `answer` is `yes` or `no` (`bad_setting`); a harvest evening stands whose evening is to come (`no_feast`) | (none) |
| `SendSortie` | `place, way, squads[], members[], hands[], beasts[], first[], turnBack, confirmed[]` | 27 | the refusals of 27 § The order, in its order: `not_found`, `bad_setting`, `one_out`, `not_known`, `out_of_reach`, `too_few`, `home_floor`, `threat_near`, `winter_closed`, `short_supplies`, `no_way_in`, `unconfirmed` | `SortieMustering` |
| `CancelSortie` | `sortieId` | 27 | the raid exists (`not_found`) and none of it has stepped off the map (`precondition_failed`) | `SortieCancelled` |
| `PayRansom` | `dwarfId` | 27 | a price is asked for him and not paid yet (`not_found`); the stock has all of it (`precondition_failed`) | `RansomPaid` |
| `KeepTale` | `sortieId, on` | 27 | the raid has a tale (`not_found`); `on` is true or false (`bad_setting`); to keep it, its fight is not forgotten yet (`precondition_failed`) and fewer than `TALES_PINNED_MOST` are kept (`tale_limit`) | `TaleKept` |
| `AnswerMuster` | `sortieId, answer, without[]` | 27 | the raid exists (`not_found`); `answer` is `go` or `wait` (`bad_setting`); the player is asked (`precondition_failed`); for `go`, everybody missing is in `without` (`precondition_failed`) and enough have come (`too_few`) (27 § The muster) | — |
| `CallInSortie` | `sortieId` | 27 | the raid exists (`not_found`); it waits in the hills, and there is an edge to step on at (`precondition_failed`) (27 § The road, *Calling them in*) | `SortieReturned` |
| `AnswerTraveller` | `answer` | 21 | `answer` is `yes` or `no` (`bad_setting`); a traveller stands at the door or sits by the hearth (`no_traveller`) | `TravellerLetIn`, `TravellerLeft` |
| `AnswerGuest` | `answer` | 21 | `answer` is `yes`, `no` or `sell` (`bad_setting`); somebody waits at the door or by a rider, is on the road or in the hall, and for `sell` a maker is in the hall and the piece still here (`no_guest`); the piece lies free (`precondition_failed`) | `GuestLetIn`, `GuestGone` |
| `AnswerRaiders` | `partyId, answer` | 18 | `answer` is `yes` or `no` (`bad_setting`); the party's offer stands (`not_found`): made, somebody of it still shut in, no last rush begun, and no yes older than `SHUT_IN_TRUCE_TICKS` | — |
| `KeepOutOfCavern` | `cavern, on` | 18 | `on` is a boolean (`bad_setting`); to order it, a monster is about in the cavern, a hearth stands and it is not yet ordered, and to lift it, it is ordered (`not_found`) | `CavernKeptOut`; `CavernFreed` |

App-level (not simulation commands, not logged): `Save`, `Load`, `RetireFortress`, `SetSpeed`, `SetSetting`, and the embark-session commands of 02 (`SetSkill`, `RerollDwarf`, `RenameDwarf`, `SetSupply`, `ApplyPreset`, `SetFortressName`, `ConfirmEmbark`, and testing mode's `SetEmbarkMode`, `AddDwarf`, `RemoveDwarf`, `SetSkillAll`, `AddItem`, `SetItemCount`), which run before the world exists.

`Designate` and `DesignateStairwell` reject the whole command if any discovered tile fails its precondition; UI tools submit only eligible or undiscovered tiles. Every designation kind on discovered deepsilver requires confirmation. The kind accepts a designation number or name, and priority defaults to `PRIORITY_DEFAULT`, with values outside 1 to 9 rejected. `SetDesignationPriority` requires a designation on every tile. `UndoDesignation` clears each designation without progress, keeps progressed ones, and returns `has_progress` when any are kept: this is the explicit partial-application exception.

## Rejection reasons

`out_of_bounds`, `not_discovered`, `precondition_failed`, `has_progress`, `deepsilver_unconfirmed`, `ignite_unconfirmed`, `light_mismatch`, `not_tame`, `not_grazer`, `assigned`, `no_kennel`, `not_trainable`, `child_labor`, `not_found`, `not_cancellable`, `invalid_index`, `no_labor`, `not_metal`, `bad_category`, `footprint_blocked`, `bad_placement`, `fixed_footprint`, `not_magma_safe`, `hearth_exists`, `hearth_moved_lately`, `hearth_same_room`, `hearth_needs_roof`, `hearth_is_home`, `under_it`, `overlap`, `bad_zone_tiles`, `bad_setting`, `no_bed`, `not_linkable`, `no_tag`, `squad_limit`, `member_limit`, `already_in_squad`, `not_adult`, `no_depot`, `no_caravan`, `no_session`, `not_at_depot`, `request_limit`, `out_of_range`, `bad_name`, `caravan_absent`, `not_on_ash`, `not_traded`, `not_known`, `ill_omened`, `not_artifact`, `not_ours`, `bad_dwarf`, `no_hands`, `no_caster`, `jealous`, `too_proud`, `borne`, `no_inspiration`, `no_feast`, `no_traveller`, `no_guest`, `already_held`, `already_deferred`, `out_of_reach`, `home_floor`, `one_out`, `threat_near`, `winter_closed`, `too_few`, `short_supplies`, `no_way_in`, `unconfirmed`, `on_sortie`, `tale_limit`.

Each reason has a string key `reject.<reason>` in the strings table; the UI shows it in the status bar for `STATUS_HINT_SECONDS`.
