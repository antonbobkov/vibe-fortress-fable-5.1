# Schemas: System State

**Owner:** implementation · **Depends on:** [components.md](components.md), the `State` sections of every document in [`../../02-systems/`](../../02-systems/README.md)

What each system's `serialize()` returns. Every state object carries `stateVersion: number` (starts at 1). Rng streams are `{ s: [number, number, number, number] }`. Sorted sets are plain sorted arrays.

```ts
interface WorldgenState { stateVersion: 1; world: WorldMap }
interface WorldMap { size: number; seed: string; regions: RegionRecord[]; civHomes: Record<Civ, number>; rivers: { id: number; regions: number[]; class: string }[]; ruins?: RuinRecord[] }
// 02 § Ruins (T-686): what an ended fortress left on its site; `tiles` is the packed tile list, base64.
interface RuinRecord { fortress: string; regionId: number; endedTick: number; tileCount: number; materials: string[]; tiles: string; items: { tile: number; type: string; material: string; count: number; quality: number }[];
  buildings?: { tile: number; type: string; orientation: number; item: string; material: string; quality: number }[] /* the furniture still standing (T-690); absent in a ruin told before it: none */;
  wrecks?: { tile: number; type: string; orientation: number; material: string; inputs: { type: string; material: string; count: number }[]; width?: number; height?: number /* a drawbridge's size, unturned */;
    loaded?: { type: string; material: string; quality: number }[] /* a trap still armed: its loaded items, weathered; absent: a wreck */ }[] /* the workshops, hearths, depots and wells, then the mechanisms and traps, left as wrecks with the units they hold, or armed; absent in a ruin told before it: none */ }
interface RegionRecord { id: number; elevation: number; tempC: number; rain: number; biome: Id<BiomeDef>; geology: string; volcano: boolean;
  river: { inflow: Edge[]; outflow: Edge | null; class: 'brook'|'river'|'major' } | null; lake: boolean; deepness: number;
  wealth: number; peril: number; temper: number; traits: Id<RegionTraitDef>[]; civDistance: Record<Civ, number>; nearestEdgeTo: Record<Civ, Edge>; name: string }

interface EmbarkState { stateVersion: 1; spec: LocalMapSpec }   // the session state is not part of the world
interface LocalMapSpec { seed: string; regionId: number; biome: Id<BiomeDef>; elevation: number; relief: 0|1|2|3; soilDepth: number; geology: string;
  wealth: number; peril: number; temper: number; deepness: number; traits: Id<RegionTraitDef>[]; volcano: boolean;
  river: { inflowEdges: Edge[]; outflowEdge: Edge | null; class: string } | null; lake: boolean; civEdges: Record<Civ, Edge> /* each a land edge (02) */; arrivalEdge: Edge;
  tempC?: number; civDistance?: Record<Civ, number> /* the region's, 01; absent in older saves */;
  seaEdges?: Edge[] /* the edges beside the ocean, n e s w, an island keeping its arrival edge as land (02); absent when none and in older saves */ }

interface TerrainState { stateVersion: 1; designations: { tile: TileIndex; kind: Designation; priority: Priority; progress: Fixed }[];
  engravings: [TileIndex, { quality: Quality; engraverId: EntityId; motif: number }][]; forbiddenTiles: TileIndex[];
  cavernBreached: [boolean, boolean, boolean]; veinsFound: TileIndex[] /* sorted vein keys */; fossilFound?: boolean /* omitted while false */; rockDug?: boolean /* a tile of rock has been mined; omitted while false */; craterTiles?: TileIndex[] /* a starfall map's crater tiles, ascending; omitted on any other map */; giantSkulls?: TileIndex[][] /* each boneyard's skull tiles still to dig, ascending; omitted on a map without one */; boneyards?: TileIndex[][] /* each boneyard's cage tiles, ascending */; boneyardsEntered?: boolean[] /* by boneyard, a dwarf has stood in its ribs; omitted while none has */; iceCut?: [TileIndex, Tick][] /* each tile of frozen water cut by harvest_ice and the tick it was cut, ascending (03 § Ice harvesting); omitted while none waits */; blastKegs?: [TileIndex, number][] /* each blast designation's kegs, ascending; omitted while none */; misfires?: [TileIndex, number][] /* each charge being packed whose misfire roll is made: the point of the packing (per mille) it goes off at, 0 when it holds; omitted while none */; charges?: { tile: TileIndex; kegs: number; byId: EntityId; material: Idx<MaterialDef>; litAt: Tick | -1; hostile?: true /* a Gloam powder crew's, 18 § Siege breakers; omitted for the fortress's */ }[] /* the charges packed and waiting for their blast, in the order they were packed; their fuse zones are rebuilt on load (03 § Blasting); omitted while none */; vaults?: { kind: 'treasure' | 'tomb' | 'drowned' | 'hollow'; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; contents: { type: string; material: string; count: number; quality: number; tile: TileIndex }[]; seenAt: TileIndex; read: boolean; openAt: TileIndex; opened: boolean; blasted: TileIndex[] }[] /* 03 § Sealed vaults: the map's vaults in the order stage 10a laid them (shell corners inclusive; contents laid and emptied when it opens; seenAt and openAt -1 before); absent on a map with none and in older saves */; layerStack: { material: Idx<MaterialDef>; thickness: number }[]; rng: RngState; bigDigCounter: number;
  pendingTerrain?: { changed: TileIndex[]; discovered: TileIndex[]; litDirty: number[] /* z levels */ } }
// pendingTerrain arrays are sorted and unique; absent means no deferred batch. Serialization and loading do not flush terrain work.

interface FluidsState { stateVersion: 1; active: Uint32Array /* tile indices, all chunks concatenated */; activeChunkOffsets: Uint32Array;
  idleCounter: Uint8Array /* parallel to active */; waterSources: TileIndex[]; magmaSources: TileIndex[]; sinks: TileIndex[]; outdoorWaterTiles: TileIndex[];
  frozenOriginalKind: [TileIndex, TileKind][]; frozenOriginalMaterial?: [TileIndex, number][]; frozenIceKind?: [TileIndex, TileKind][];
  freezePending: boolean; mistTiles: [TileIndex, Tick][]; mistNow?: Tick; equalizeCounts?: [TileIndex, number][]; stepParity: 0|1; spreadRotation: 0|1|2|3; rng: RngState }

interface MaterialsState { stateVersion: 1; burning: [TileIndex, { remainingTicks: number; spreadCooldown: number }][]; warmSprings: TileIndex[];
  magmaSourceChunks: ChunkIndex[]; magmaSignatures: [ChunkIndex, number][]; started: boolean; pendingChunks: ChunkIndex[];
  forced: [TileIndex, number][]; pendingIgnite: TileIndex[]; itemBurn: [EntityId, number][]; rng: RngState;
  smoke?: [TileIndex, Tick][] /* each smoky workshop's centre tile and the tick its smoke clears, ascending (05 § Smoke); omitted when none */
  iceBuilt?: [TileIndex, Tick][] /* each ice wall or floor and the tick it was built, ascending (05 § Ice constructions); omitted when none */
  iceDayDue?: true /* a DayPassed came: the next materials tick checks the underground ice; omitted when false */
  iceMeltedDay?: number /* the day of the last IceMelted; omitted before the first */ }

interface WeatherState { stateVersion: 1; state: string; stateEndsTick: Tick; surfaceTempCached: number; growthModifierCached: Percent;
  snowCoveredChunks: ChunkIndex[]; wetChunks: [ChunkIndex, Tick][]; started: boolean; forced: string | null;
  rainHours: number; isDaylightCached: boolean; rng: RngState }

interface PlantsState { stateVersion: 1; cropAtTile: [TileIndex, EntityId][]; plotIndex: EntityId[]; saplings: [TileIndex, Tick][];
  shrubTimers: [TileIndex, Tick][]; bareSoil: TileIndex[]; ashTiles: [TileIndex, Tick][]; needsSeedsAnnounced: [EntityId, Season][]; rng: RngState }

interface AnimalsState { stateVersion: 1; breedingCaps: [Idx<SpeciesDef>, number][]; speciesCounts: [Idx<SpeciesDef>, { wild: number; tame: number }][];
  nestBoxes: EntityId[]; caged: [EntityId /* cage item */, EntityId /* creature, kept as a dormant entity */][]; initializedCaverns?: number[]; lastDangerousTick?: Tick /* T-545 */;
  spatOnDay?: number /* the day of the last camel spit's note; omitted while none */; brokeOutAnnounced?: [EntityId /* pasture zone */, number /* year × 4 + season */][] /* 08 § Pastures and feeding, Breaking out; omitted when none */;
  roosts?: TileIndex[] /* 08 § Bat roosts: the drop tiles, in generation order; omitted on a map without one */; roostFound?: true /* the first roost announced; omitted while not */;
  hives?: EntityId[] /* built hives, ascending; omitted when none */; combs?: [EntityId /* comb item */, EntityId /* its hive */][] /* omitted when none */; rng: RngState }

interface ForagingState { stateVersion: 1; huntable: Idx<SpeciesDef>[]; hunterAssignments: [EntityId, EntityId][];
  waterBodies: { id: number; version: number; tileCount: number; fishPool: Fixed; kind: 'river'|'lake'|'cavern' }[]; bodyOfTile: [TileIndex, number][];
  bodiesStale: boolean; version: number; nextBodyId: number; nextFishTick: [EntityId, Tick][]; dailyDue: boolean; rng: RngState }

interface ActivityPlan { need: string; phase: 'travel'|'seat'|'use'; itemId: EntityId; partner: EntityId; target: TileIndex; until: Tick;
  ownBed: boolean; atTable: boolean; roomTier: number; startedRest: number; hall?: true /* a hall errand taken at LEISURE_MARK; its `partner` is the talk partner found from the seat */;
  walked?: number; walkTile?: TileIndex /* the tiles walked on the errand's way and the tile last counted (10 § Eating and drinking); an older save's plan counts from its next step */ }
interface DwarvesState { stateVersion: 1; titles: Record<'thane'|'warden'|'broker'|'chief_medic', EntityId>; populationCached: number; children: EntityId[];
  wagonTile: TileIndex; interruptFlags: EntityId[]; hungerMaxSince: [EntityId, Tick][]; thirstMaxSince: [EntityId, Tick][];
  starvingAnnounced: [EntityId, number][]; activities?: [EntityId, ActivityPlan][]; idleAnnounced?: EntityId[]; sawMasterworks?: [EntityId, EntityId][]; craterEntered?: true /* a dwarf has stood in the starfall crater; omitted while false */; whim?: { id: string; setTick: Tick; target?: number } /* 10 § The Thane's whim: the whim of the season, and a `tier` whim's tier wished for; absent: none */;
  needRetryUntil?: [EntityId, NeedName, Tick][]; shutOut?: EntityId[]; shelterCheckPending?: boolean; threatened?: [EntityId, { hostileId: EntityId; tick: Tick; tile?: TileIndex; caught?: true }][]; gaveUp?: [EntityId, EntityId, Tick][] /* dwarf, the hostile it gave up a fight with, the tick it stops ignoring it (10 § Behavior selection); absent: none */;
  talks?: [EntityId, EntityId, Tick][] /* talks in passing: lower id, higher id, end tick; absent means none */; hearthTicks?: [EntityId, number][] /* ticks eaten, drunk and sat in the hearth hall toward the next hearth visit; absent means none */; hallRetryUntil?: [EntityId, Tick][] /* no hall errand before this tick; absent means none */; tipsyUntil?: [EntityId, Tick][] /* 10 § Tipsy: the tick a tipsy dwarf's tipsiness ends; absent means none */; rng: RngState }
// A rest activity's itemId holds its chosen bed during travel/use; 0 means floor sleep. Patient.bedId is the corresponding hospital hold.
// A stay for a talk in passing is an ActivityPlan with need 'social', phase 'use', partner 0 and until = the talk's end tick.

interface JobsState { stateVersion: 1; jobs: Job[]; nextJobId: number; laborPriorities: Uint8Array; standingOrders: Record<string, boolean>;
  assignQueue: EntityId[]; blockedRetryCursor: number;
  toolAway?: [EntityId, Tick][] /* per worker holding a pick, axe or launcher it cannot use (down or a patient; a soldier keeps its own), the first tick seen so, ascending id (11 § Assignment); omitted when none, absent in older saves means none */ }
interface Job { id: number; key: string; type: Idx<JobTypeDef>; producer: string; priority: Priority;
  target: { kind: 'tile'|'entity'|'building'|'zone'|'pair'; ref: number; ref2?: number }; workTile: TileIndex | 'adjacent' | 'at';
  inputs: { filter: ItemFilter; count: number; wholeItem?: true /* reserve the whole stack, retained on save */; reserved: EntityId[]; delivered: EntityId[] }[]; tool: 'pick'|'axe'|'ranged'|'bucket'|null;
  state: 'open'|'claimed'|'fetching'|'travelling'|'working'|'completing'|'blocked'|'cancelled'|'done';
  blockedReason: string | null; failedWalk?: true /* wait for a reachability trigger, at most until retryTick */; retryTick: Tick; workerId: EntityId; progress: Fixed; createdTick: Tick; claimedTick: Tick; data: Record<string, unknown> }
// Job.data.inputsInvalidated?: true remembers a destroyed input already pruned from the lists, until the next delivered-input validation; absent means no pending invalidation.
interface ItemFilter { itemId?: EntityId; type?: Idx<ItemTypeDef>; types?: Idx<ItemTypeDef>[]; category?: string; tag?: string; materialClass?: MaterialClass; materialId?: Idx<MaterialDef>;
  minQuality?: Quality; edible?: boolean; drinkable?: boolean; emptyContainer?: string; unoccupied?: boolean; excludeIds?: EntityId[];
  excludeMaterialIds?: Idx<MaterialDef>[] /* none of these materials: units kept for another order (12 § Materials kept for orders) */; noEnchant?: boolean /* only an item with no enchantment: a transform recipe's input 0 */ }

interface WorkshopsState { stateVersion: 1; globalOrders: WorkOrder[]; nextOrderSerial?: number /* absent means 0; never reuse a removed serial */; professionCache: [EntityId, string][]; rng: RngState;
  studies?: { knownWorkshops: Id<BuildingDef>[]; done: Id<StudyDef>[]; points: [Id<StudyDef>, number][] } /* 12 § Studies; sorted; absent: the fortress knows every workshop and recipe */ }

interface ItemsState { stateVersion: 1; wantsHauling: EntityId[]; noHome: EntityId[]; slotReservations: [string, number][];
  rotQueue: { bucketTick: Tick; items: EntityId[] }[]; miasmaTiles: [TileIndex, Tick][]; counts: [Idx<ItemTypeDef>, StockCount][];
  wealthCached: number; wealthLastEmitted: number; stockpileTiles: [TileIndex, EntityId][]; explicitPriority: EntityId[]; // ascending ids whose haul priority the player set
  dirtyTypes: number[]; fullStockpiles: EntityId[]; buildingWealth: number;
  noHomeReview?: { at: EntityId; lapStart: EntityId; wrapped: boolean } /* the goods without a home still to go back to the wants set (13 § The "wants hauling" set): the next id, where the lap began, and whether it has gone round to the lowest id; omitted when none, absent in older saves means none */;
  pendingDeaths: { id: EntityId; species: number; tile: TileIndex; name: string | null; wornItems: EntityId[]; foreign?: boolean }[]; rng: RngState }
interface StockCount { total: number; available: number; byClass: [MaterialClass, number][]; byQuality: number[] }

interface BuildingsState { stateVersion: 1; zoneAt: [TileIndex, EntityId][]; hearthId: EntityId; depots: EntityId[]; coffins: EntityId[];
  dirtyRooms: EntityId[]; pendingToggles: { id: EntityId; on: boolean; atTick: Tick }[]; pendingJobs: EntityId[]; magmaTouched?: TileIndex[]; lampLight?: { tile: TileIndex; count: number; baseLit: boolean }[]; rackDay?: { notClear: boolean; wet: boolean } /* the day's weather so far for the drying racks (14 § The drying rack); omitted while no rack is built */; rng: RngState }   // pendingJobs: buildings waiting for their build or deconstruct job; magmaTouched: tiles `MagmaContact` named, for 14's next tick

interface MoraleState { stateVersion: 1; hallSpirit: number; hallSpiritTier: MoodTier; rng: RngState; hourlyDue: boolean /* pending initial or hourly recomputation */; hourPassedDue?: true /* an HourPassed whose hour the next recomputation counts toward each Miserable dwarf's miserableHours (15 § Sulks); omitted when none */; labStinks?: { x0: number; y0: number; x1: number; y1: number; z: number; until: Tick }[] /* laboratories that spoiled a batch today (25 § Draughts, `lab_stink`): the footprint's bounds on its level and the day's end, in the order spoiled; omitted when none, absent in older saves means none */; welcomed?: EntityId[] /* 15 § Likes: the masterworks and relics already come into the fortress (made in it or first stored), ascending, forgotten when gone; omitted when none, absent in older saves means none */ }

interface CombatState { stateVersion: 1; alert: Alert; engagements: [EntityId, Tick][]; targets: [EntityId, EntityId][]; nextSquadName: number; unreachableSince?: [EntityId, Tick][]; threatThrottles?: [EntityId, Tick][]; harmless?: ([EntityId, EntityId, Tick] | [EntityId, EntityId, Tick, Tick])[] /* each creature with a target, that target, the tick its fight last did harm and, when different, the tick its own blow last did (16 § Targeting; absent: the same); absent: none */; rng: RngState }   // unreachableSince: when each creature's approach to its target first failed (16 § Targeting)

interface HealthState { stateVersion: 1; wounded: EntityId[]; hospitals: EntityId[]; patientJobs: [EntityId, string[]][]; pendingTreatments?: [EntityId, string[]][]; stunnedUntil?: [EntityId, Tick][]; frostbiteAlerted?: number; floorSleepers?: EntityId[]; lastAttacker?: [EntityId, EntityId][]; lastHospitalTier?: [EntityId, number][]; rng: RngState }   // frostbiteAlerted: the season (year × 4 + season) of the last Frostbitten alert, omitted when none; floorSleepers: the dwarves that slept on the floor since the last DayPassed, whose wounds that day roll infection at double the chance, sorted; lastAttacker: each wounded creature's last attacker, the killerId if it dies of its wounds, sorted by id; lastHospitalTier: each patient's hospital tier, which its PatientHealed carries, sorted by id; pendingTreatments: failed still-needed wound treatment kinds, independent of Patient; targets sorted by id, unique kinds sorted lexically; stunnedUntil: creatures held unconscious by a stun and the tick it ends, sorted by id; each omitted when empty, absent in older saves means none

interface ThreatsState { stateVersion: 1; schedule: [string, { nextTick: Tick; earliestTick: Tick; pendingSpawnTick: Tick }][]; renown: Fixed;
  renownEarned?: number /* 18 § Renown: renown earned by deeds (a treasure vault opened, RENOWN_TREASURE_VAULT), kept on top of goods, trade and people; omitted at 0, absent in older saves means 0 */;
  renownParts?: { goods: number; trade: number; people: number } /* 18 § Renown: the smoothed parts; omitted before the first day, absent in older saves: the next day's parts start the mean */;
  trades?: [number, number][] /* 18 § Renown: [day, marks] of each trade of the last RENOWN_TRADE_DAYS, oldest first; omitted when none */;
  rockgnawYear?: number /* 18 § Siege breakers, the rockgnaw: the year a party was last named with one (at most one a year); omitted at 0, absent in older saves means none */;
  night?: true /* 18 § Party composition, restless dead: the last hour seen was night, so the next night hour is no dusk; omitted by day, absent in older saves means day */;
  renownStep?: number /* 18 § Schedule peril: the perils renown lifts the schedule; omitted at 0, absent in older saves means 0; a load reads that peril's rows, then the saved ticks */;
  deepsilverTiles: TileIndex[]; cavernSpawnCounts: [Idx<SpeciesDef>, number][]; webs: [TileIndex, EntityId][]; namedCaptains: [string, EntityId][]; rng: RngState }

interface DefenseState { stateVersion: 1; traps: [EntityId, { kind: string; mode: 'enemies'|'all'|'anyone' /* anyone: a ruin's old trap, no one's (19 § Trap targeting) */; state: 'armed'|'spent'|'jammed'; loaded: EntityId[] }][];
  trapTiles: [TileIndex, EntityId][]; plates: [EntityId, { lastState: boolean; lastEdgeTick: Tick }][]; chains: [EntityId, EntityId][]; retreats?: [EntityId, TileIndex][] /* fixed retreat tiles under a hearth alert; absent when none and in older saves */; rng: RngState }

interface TradeState { stateVersion: 1; schedule: Record<Civ, { nextArrivalTick: Tick; banUntilYear: number }>; activeCaravan: EntityId;
  requests: Record<Civ, { item: Idx<ItemTypeDef>; material: Idx<MaterialDef> | 0; priority: 1|2|3 }[]>; depotItems: EntityId[]; merchantItems: EntityId[];
  session: { depotId: EntityId; traderId: EntityId; merchantId: EntityId; give: [EntityId, number][]; take: [EntityId, number][]; woodOffered: EntityId[]; woodWarning: boolean; starSteelAsked?: boolean /* omitted while false */ } | null;
  lastBrought: Record<Civ, Idx<ItemTypeDef>[]>; reputationLog: { civ: Civ; delta: number; reason: string; tick: Tick }[]; rng: RngState }

interface MagicState { stateVersion: 1; sessionsToday?: [EntityId, number][]; firstRunecasterDone?: boolean; lastMishaps?: [EntityId, { kind: string; dwarfId: EntityId; tick: Tick }][]; pendingBlooms?: { tile: TileIndex; at: Tick; casterId: EntityId; raw: number }[]; bloomAlertsToday?: EntityId[] }   // 25: attune sessions today by dwarf, sorted by id; the last mishap of each sanctum zone, sorted by zone id; the Fireblooms cast and not yet bloomed, in cast order; the casters whose bloom caught one of their own today, sorted; each omitted when empty or false, absent in older saves means none. Stream `25` is saved in the `rng` section only, since 20's caravan extras draw on it too

interface ImmigrationState { stateVersion: 1; wavesSoFar: number; guaranteedDone: [boolean, boolean]; lastWave: { tick: Tick; count: number } | null;
  deferredUntilTick: Tick; lastSkipReason: string | null; lastSkipWealth?: { wealth: number; need: number }; rng: RngState }   // lastSkipWealth: the fortress's wealth and the bar at a wealth skip, omitted after any other skip; absent in older saves means none

interface PathingState { stateVersion: 1; pathfinder: unknown; movement: unknown; pendingConnectivity?: PendingConnectivityState }   // pathfinder: every unreleased request with its path, each in-progress search, the queue order, the next request id, the path cache in LRU order; movement: the walks in progress. Labels and spatial buckets are rebuilt on load, with a pending connectivity snapshot restored when present; Motion components are saved with entities
interface PendingConnectivityState { dirty: ChunkIndex[]; classes: { cls: MovementClass; chunks: { chunk: ChunkIndex; local: number[]; count: number; portals: number[] }[] }[] }   // dirty chunks and their 26 neighbours, sorted by chunk; local labels in row-major tile order; portals as flat tile pairs
interface CoreState { map: Map3D; entities: EntityStoreState; calendar: CalendarState; fortress: FortressState; rngSeed: string; commandLog: CommandLogEntry[] }
interface EntityStoreState { slots: { generation: number; alive: boolean; kind: Kind }[]; components: Record<string, [number /* index */, unknown][]>; positionX: Int16Array; positionY: Int16Array; positionZ: Int8Array }
interface CommandLogEntry { tick: Tick; command: Command; ok: boolean; reason?: string }
interface UiState { camX: number; camY: number; z: number; zoom: number; panel: string | null; overlays: string[]; deepFound?: boolean; hintUnreachableSince?: [number, Tick][]; hintAlertTick?: Tick; hintWalks?: { beds?: number[]; food?: number[] } /* the tiles walked on the latest WALK_HINT_ERRANDS sleeps, and meals and drinks, oldest first (24 § Hints) */; workshopIdleNotes?: number[]; wildlifeAlerted?: boolean; miasmaAdvised?: boolean; patientSeen?: boolean /* 17's PatientAdmitted has come: the hospital's standing alert holds */; waterFroze?: boolean /* 04's TileFrozen or TileThawed has come since the last spring line, which then says the river runs again (06) */; cropHarvested?: boolean /* 07's CropHarvested has come: the surplus rot note may say to farm less (24 § Announcements) */; breaches?: [number, TileIndex][]; logTail: { tick: Tick; severity: string; text: string; count?: number; focus?: number; category?: string; subject?: EntityId; key?: string; days?: number; named?: EntityId[] /* the creatures the line names by name, in order: the immigrants' newcomers */ }[] }
```

The tick the alert hint last showed (`hintAlertTick`, 24 § Hints; omitted when it never showed, and an older save's next raid on Calm shows it), the walks the walk hints count (`hintWalks`, omitted when both are empty; an older save starts counting afresh), the optional UI unreachable-job clocks, missing-input workshop-note suppression ids, the wildlife-alert flag (the first dangerous arrival has paused the game) and the breach tiles (`[cavern, tile]` of each `CavernBreached` the UI saw, for the threats panel) default to empty or false for older saves. They are presentation state, omitted when empty; clocks are keyed by job id and notes by workshop id. A log line's `subject` (T-679) is the creature or item it names, for the log panel's `[v]`; it is omitted when the line names none, and an older save's lines have none. A log line's `key` is the string key its text was filled from, as the line reads now, which the legend's last words fold by (24 § The legend record); it is omitted for a line the UI writes itself (a refused command, a save's note, a hint), and an older save's lines have none, so the legend reads theirs back from the text.

## Rebuild-on-load rules

After `deserialize`, before the first tick, each system rebuilds derived structures that are not saved:

| System | Rebuilt |
|---|---|
| 04 | per-chunk `activeFluidCount` from `active` |
| 05 | property typed arrays from the registry |
| 11 | `byKey`, `byWorker`, `byTarget` maps from `jobs` |
| 12 | recipe registry (content + generated + registered sets) |
| 13 | `itemsAtTile` (from the spatial index), `counts` are saved but verified against entities in a debug build |
| 14 | `buildingAt` in `Map3D` is saved; room caches from `Room` components |
| 22 | connectivity labels and spatial buckets. When `pendingConnectivity` is present, restore its local labels, counts and portals over the rebuilt labels, reconstruct global labels and retain its dirty chunks until the normal tick pass. The requests, in-progress searches, walks and path cache are saved and restored afterwards, so that a loaded game continues exactly (`22` § State, `simulation-core.md` § Determinism) |
| 23/24 | atlases, cell buffers |
