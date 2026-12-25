# Schemas: System State

**Owner:** implementation · **Depends on:** [components.md](components.md), the `State` sections of every document in [`../../02-systems/`](../../02-systems/README.md)

What each system's `serialize()` returns. Every state object carries `stateVersion: number` (starts at 1). Rng streams are `{ s: [number, number, number, number] }`. Sorted sets are plain sorted arrays.

```ts
interface WorldgenState { stateVersion: 1; world: WorldMap }
interface WorldMap { size: number; seed: string; regions: RegionRecord[]; civHomes: Record<Civ, number>; rivers: { id: number; regions: number[]; class: string }[]; ruins?: RuinRecord[] }
// 02 § Ruins (T-686): what an ended fortress left on its site; `tiles` is the packed tile list, base64.
interface RuinRecord { fortress: string; regionId: number; endedTick: number; tileCount: number; materials: string[]; tiles: string; items: { tile: number; type: string; material: string; count: number; quality: number; art?: { design: ArtifactDesign; road: ArtifactRoad } /* an artifact of the hall; absent: none */ }[];
  buildings?: { tile: number; type: string; orientation: number; item: string; material: string; quality: number }[] /* the furniture still standing (T-690); absent in a ruin told before it: none */;
  wrecks?: { tile: number; type: string; orientation: number; material: string; inputs: { type: string; material: string; count: number }[]; width?: number; height?: number /* a drawbridge's size, unturned */;
    loaded?: { type: string; material: string; quality: number }[] /* a trap still armed: its loaded items, weathered; absent: a wreck */ }[] /* the workshops, hearths, depots and wells, then the mechanisms and traps, left as wrecks with the units they hold, or armed; absent in a ruin told before it: none */ }
interface RegionRecord { id: number; elevation: number; tempC: number; rain: number; biome: Id<BiomeDef>; geology: string; volcano: boolean;
  river: { inflow: Edge[]; outflow: Edge | null; class: 'brook'|'river'|'major' } | null; lake: boolean; deepness: number;
  wealth: number; peril: number; temper: number; traits: Id<RegionTraitDef>[]; civDistance: Record<Civ, number>; nearestEdgeTo: Record<Civ, Edge>; name: string;
  fauna?: Id<CreatureDef>[] /* the later animals drawn for it (01 § The signature set); absent: all of its biome's */ }

interface EmbarkState { stateVersion: 1; spec: LocalMapSpec }   // the session state is not part of the world
interface LocalMapSpec { seed: string; regionId: number; biome: Id<BiomeDef>; elevation: number; relief: 0|1|2|3; soilDepth: number; geology: string;
  wealth: number; peril: number; temper: number; deepness: number; traits: Id<RegionTraitDef>[]; volcano: boolean;
  river: { inflowEdges: Edge[]; outflowEdge: Edge | null; class: string } | null; lake: boolean; civEdges: Record<Civ, Edge> /* each a land edge (02) */; arrivalEdge: Edge;
  tempC?: number; civDistance?: Record<Civ, number> /* the region's, 01; absent in older saves */;
  seaEdges?: Edge[] /* the edges beside the ocean, n e s w, an island keeping its arrival edge as land (02); absent when none and in older saves */;
  fauna?: Id<CreatureDef>[] /* the region's, 01; absent: all of its biome's */ }

interface TerrainState { stateVersion: 1; designations: { tile: TileIndex; kind: Designation; priority: Priority; progress: Fixed }[];
  engravings: [TileIndex, { quality: Quality; engraverId: EntityId; motif: number }][]; forbiddenTiles: TileIndex[];
  cavernBreached: [boolean, boolean, boolean]; veinsFound: TileIndex[] /* sorted vein keys */; fossilFound?: boolean /* omitted while false */; rockDug?: boolean /* a tile of rock has been mined; omitted while false */; craterTiles?: TileIndex[] /* a starfall map's crater tiles, ascending; omitted on any other map */; giantSkulls?: TileIndex[][] /* each boneyard's skull tiles still to dig, ascending; omitted on a map without one */; boneyards?: TileIndex[][] /* each boneyard's cage tiles, ascending */; boneyardsEntered?: boolean[] /* by boneyard, a dwarf has stood in its ribs; omitted while none has */; iceCut?: [TileIndex, Tick][] /* each tile of frozen water cut by harvest_ice and the tick it was cut, ascending (03 § Ice harvesting); omitted while none waits */; blastKegs?: [TileIndex, number][] /* each blast designation's kegs, ascending; omitted while none */; blastCharges?: [TileIndex, { charge: 'oil' } | { charge: 'rune'; dir: 'n'|'e'|'s'|'w' }][] /* each blast designation charged with blasting oil or a burst rune and its direction, ascending (03 § Blasting); omitted while none, absent in older saves means none */; misfires?: [TileIndex, number][] /* each charge being packed whose misfire roll is made: the point of the packing (per mille) it goes off at, 0 when it holds; omitted while none */; charges?: { tile: TileIndex; kegs: number; byId: EntityId; material: Idx<MaterialDef>; litAt: Tick | -1; item?: string; count?: number /* what was packed when it is not powder kegs (blasting_oil casks, a burst_rune) and how many; omitted for kegs */; rune?: 'n'|'e'|'s'|'w' /* a burst rune's direction: its blast is a line; omitted otherwise */; hostile?: true /* a goblin powder crew's, 18 § Siege breakers; omitted for the fortress's */ }[] /* the charges packed and waiting for their blast, in the order they were packed; their fuse zones are rebuilt on load (03 § Blasting); omitted while none */; barrows?: { centre: TileIndex; stone: TileIndex; goods: { type: string; material: string; quality: number; tile: TileIndex }[]; openAt: TileIndex; byId: EntityId; opened: boolean; keeperId?: EntityId /* absent while no keeper is set */; laid?: EntityId[] /* the items its goods were laid as; absent while it is shut */; quiet?: boolean /* its goods are all back; absent: no */; amends?: 'given' | 'spent' /* absent: never given */ }[] /* 03 § Barrows; omitted on a map without one */; mere?: { centre: TileIndex; tiles: TileIndex[]; bodies: { tile: TileIndex; find: { type: string; material: string; quality: number } }[] } /* 03 § The black mere; omitted on a map without one */; vaults?: { kind: 'treasure' | 'tomb' | 'drowned' | 'hollow'; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; contents: { type: string; material: string; count: number; quality: number; tile: TileIndex; name?: string /* a relic's, an artifact's */; art?: { traits: string[]; kind?: string; quirk?: string } /* it is the vault's artifact; its rows by id */; stone?: string /* an artifact staff's gem */ }[]; seenAt: TileIndex; read: boolean; openAt: TileIndex; opened: boolean; blasted: TileIndex[]; guardian?: string /* a king's tomb's sleeping guardian, a species id, woken when it opens (18); absent for the other kinds and in older saves */ }[] /* 03 § Sealed vaults: the map's vaults in the order stage 10a laid them (shell corners inclusive; contents laid and emptied when it opens; seenAt and openAt -1 before); absent on a map with none and in older saves */; layerStack: { material: Idx<MaterialDef>; thickness: number }[]; rng: RngState; bigDigCounter: number;
  pendingTerrain?: { changed: TileIndex[]; discovered: TileIndex[]; litDirty: number[] /* z levels */ };
  spec: LocalMapSpec | null /* the map's spec, for the legend and regeneration in tests (03 § State); null in a world built without one */;
  pendingMoves?: [EntityId, TileIndex, TileIndex][] /* EntitiesMoved batches handled and not yet ticked: discovery runs at 03's next tick (D-082); omitted when none, absent in older saves means none */;
  producerCurrent?: boolean /* the job producer has scanned the current designations (D-082); absent in older saves: false, so it scans again */ }
// pendingTerrain arrays are sorted and unique; absent means no deferred batch. Serialization and loading do not flush terrain work.

interface FluidsState { stateVersion: 1; active: Uint32Array /* tile indices, all chunks concatenated */; activeChunkOffsets: Uint32Array;
  idleCounter: Uint8Array /* parallel to active */; waterSources: TileIndex[]; magmaSources: TileIndex[]; sinks: TileIndex[]; outdoorWaterTiles: TileIndex[];
  frozenOriginalKind: [TileIndex, TileKind][]; frozenOriginalMaterial?: [TileIndex, number][]; frozenIceKind?: [TileIndex, TileKind][];
  freezePending: boolean; mistTiles: [TileIndex, Tick][]; mistNow?: Tick; equalizeCounts?: [TileIndex, number][]; stepParity: 0|1; spreadRotation: 0|1|2|3;
  touched?: ChunkIndex[] /* the chunks touched since 04's last FluidsChanged (a TilesChanged or a building's change after its tick), ascending, which its next tick reports (04 § State, T-1449); omitted when none, absent in older saves means none */; rng: RngState }

interface MaterialsState { stateVersion: 1; burning: [TileIndex, { remainingTicks: number; spreadCooldown: number; set?: true /* a set fire (05 § Fire) */ }][]; warmSprings: TileIndex[];
  magmaSourceChunks: ChunkIndex[]; magmaSignatures: [ChunkIndex, number][]; started: boolean; pendingChunks: ChunkIndex[];
  forced: [TileIndex, number][]; pendingIgnite: TileIndex[]; pendingSet?: TileIndex[] /* tiles a raider's torch was put to, ascending; omitted when none */; itemBurn: [EntityId, number][]; rng: RngState;
  smoke?: [TileIndex, Tick][] /* each smoky workshop's centre tile and the tick its smoke clears, ascending (05 § Smoke); omitted when none */
  iceBuilt?: [TileIndex, Tick][] /* each ice wall or floor and the tick it was built, ascending (05 § Ice constructions); omitted when none */
  iceDayDue?: true /* a DayPassed came: the next materials tick checks the underground ice; omitted when false */
  iceMeltedDay?: number /* the day of the last IceMelted; omitted before the first */ }

interface WeatherState { stateVersion: 1; state: string; stateEndsTick: Tick; surfaceTempCached: number; growthModifierCached: Percent;
  snowCoveredChunks: ChunkIndex[]; wetChunks: [ChunkIndex, Tick][]; started: boolean; forced: string | null;
  rainHours: number; isDaylightCached: boolean; rng: RngState }

interface PlantsState { stateVersion: 1; cropAtTile: [TileIndex, EntityId][]; plotIndex: EntityId[]; saplings: [TileIndex, Tick][];
  shrubTimers: [TileIndex, Tick][]; bareSoil: TileIndex[]; ashTiles: [TileIndex, Tick][]; needsSeedsAnnounced: [EntityId, Season][];
  dailyDue: boolean /* a DayPassed came: 07's next tick runs the day's work */; wired: boolean /* 07 has ticked once and connected its producer (D-082) */;
  pendingGrazed: TileIndex[]; pendingBare: TileIndex[]; pendingPlotTiles: TileIndex[] /* tile writes an event handler asked for and 07's next tick makes (D-089): grass grazed, soil laid bare, a new plot's grass */;
  producerDue: boolean /* the producer's scan flag, so a load scans when the saved game would */; rng: RngState }
// dailyDue, wired, pendingGrazed, pendingBare, pendingPlotTiles and producerDue: absent in older saves means false or none.

interface AnimalsState { stateVersion: 1; breedingCaps: [Idx<SpeciesDef>, number][]; speciesCounts: [Idx<SpeciesDef>, { wild: number; tame: number }][];
  nestBoxes: EntityId[]; caged: [EntityId /* cage item */, EntityId /* creature, kept as a dormant entity */][]; initializedCaverns?: number[]; lastDangerousTick?: Tick /* T-545 */;
  lastFaunaDangerousTick?: Tick /* 08 § Fauna */; hoards?: [TileIndex /* nest tree */, EntityId[]][]; actedOnDay?: [string /* species id */, number /* day */][]; verminNoticed?: [string, number /* year × 4 + season */][]; bestiary?: [string /* species id */, { seen: Tick; killed?: number; caged?: number; tamed?: number; given?: true }][] /* 08 § Bestiary */;
  called?: [EntityId, Tick][]; calledOut?: EntityId[]; heralded?: Tick[]; herds?: { how: 'run' | 'ring'; species: number; until: Tick; members: [EntityId, TileIndex][]; centre: TileIndex; foe: EntityId; trodden: EntityId[] }[]; dams?: TileIndex[]; worked?: [string, Tick][]; passages?: { species: number; day: number; from: Edge }[]; errands?: [EntityId, Wild][] /* 08 § Habits and § Vermin; each omitted when empty */;
  spatOnDay?: number /* the day of the last camel spit's note; omitted while none */; brokeOutAnnounced?: [EntityId /* pasture zone */, number /* year × 4 + season */][] /* 08 § Pastures and feeding, Breaking out; omitted when none */;
  roosts?: TileIndex[] /* 08 § Bat roosts: the drop tiles, in generation order; omitted on a map without one */; roostFound?: true /* the first roost announced; omitted while not */; colonized?: number[] /* 08 § Fliers: roosts (by index, ascending) whose colony has come; omitted while none */;
  hives?: EntityId[] /* built hives, ascending; omitted when none */; combs?: [EntityId /* comb item */, EntityId /* its hive */][] /* omitted when none */;
  dailyDue: boolean; hourlyDue: boolean; seasonDue: boolean /* a DayPassed, HourPassed or SeasonChanged came: 08's next tick runs that work */;
  provoked: [EntityId, EntityId][] /* who attacked whom: a neutral animal fears only its attacker (08 § Wild behavior) */;
  grazedPending: TileIndex[] /* tiles a grazer cleared, handed to 07 at the next tick (D-089) */; grazeEmitted?: TileIndex[] /* tiles whose GrassGrazed went out and whose grass 07 has not yet cleared */;
  grazeSkips?: [EntityId, TileIndex, Tick][] /* each grazer, the grass tile it passes over after its walk there came back unreachable, and the tick until which it does (08 § Pastures and feeding) */;
  eggs: [EntityId /* egg item */, { box: EntityId; laidTick: Tick; species: Idx<SpeciesDef> }][] /* eggs waiting in a nest box (08 § Products) */;
  ready: [string /* `<animalId>:<kind>` */, EntityId][] /* products waiting for their job */; announcedProducts: string[] /* the product kinds whose first ProductReady has gone out */;
  starvingSince: [EntityId, Tick][]; starvingAnnounced: [EntityId, number /* year × 4 + season */][] /* since when an animal has been at CONDITION_MAX, and the season of its note */;
  lastTameThink: [EntityId, Tick][] /* each tame animal's last think, at most one each TAME_THINK_TICKS off a door */;
  pendingTrain?: [EntityId, 'war'|'hunting'][]; pendingTame?: [EntityId /* cage */, EntityId /* creature */][] /* trainings and tamings ordered and not yet made jobs */; rng: RngState }
// Every field of the last six lines but the rng: absent in older saves means false or none; grazeSkips, pendingTrain and pendingTame are omitted when empty.

interface ForagingState { stateVersion: 1; huntable: Idx<SpeciesDef>[]; hunterAssignments: [EntityId, EntityId][];
  waterBodies: { id: number; version: number; tileCount: number; fishPool: Fixed; kind: 'river'|'lake'|'cavern' }[]; bodyOfTile: [TileIndex, number][];
  bodiesStale: boolean; version: number; nextBodyId: number; nextFishTick: [EntityId, Tick][]; dailyDue: boolean; rng: RngState }

interface ActivityPlan { need: string; phase: 'travel'|'seat'|'use'; itemId: EntityId; partner: EntityId; target: TileIndex; until: Tick;
  ownBed: boolean; atTable: boolean; roomTier: number; startedRest: number; hall?: true /* a hall errand taken at LEISURE_MARK; its `partner` is the talk partner found from the seat */;
  walked?: number; walkTile?: TileIndex /* the tiles walked on the errand's way and the tile last counted (10 § Eating and drinking); an older save's plan counts from its next step */;
  plant?: true /* a thirsty dwarf's last resort: a drinkable plant (a cactus) eaten for its water (10 § Eating and drinking); absent on every other plan */;
  wake?: string /* a hall errand at a wake: the name of the dead it is kept for (10 § Mourning) */; visit?: EntityId /* a visit to this dead dwarf's grave (10 § Mourning) */; names?: true /* a stand by the hearth for the Night of Names (10 § Mourning) */ }
interface DwarvesState { stateVersion: 1; titles: Record<'thane'|'warden'|'broker'|'chief_medic', EntityId>; populationCached: number; children: EntityId[];
  wagonTile: TileIndex; interruptFlags: EntityId[]; hungerMaxSince: [EntityId, Tick][]; thirstMaxSince: [EntityId, Tick][];
  starvingAnnounced: [EntityId, number][]; activities?: [EntityId, ActivityPlan][]; idleAnnounced?: EntityId[]; sawMasterworks?: [EntityId, EntityId][]; craterEntered?: true /* a dwarf has stood in the starfall crater; omitted while false */; whim?: { id: string; setTick: Tick; target?: number; met?: true; made?: number } /* 10 § The Thane's whim: the whim of the season, a `tier` whim's tier wished for, whether it was judged met already and the units made for it; absent: none */; whimDue?: { id?: string; missed?: true } /* from the season's turn to its WISH_DAY: the whim before and whether it was missed; absent: none is due */; midwinter?: { year: number; state: 'offered'|'called'|'declined'|'held'|'passed'; great?: number } /* 10 § The midwinter feast: the last winter with an offer, how it stands, and the year of the last great feast; absent: none was ever offered */;
  inspirations?: Inspiration[]; inspireRest?: [EntityId, Tick][]; inspireSeq?: number; inspireDay?: number /* the day of the season its idea may come on, until it has */ /* 10 § Inspiration: { id, dwarfId, skill, level, budget, recipe, design, needs: { match, material?, count, part: 'stuff'|'heart'|'own' }[], state: 'offered'|'held'|'working', answerBy, deferred?, holdUntil?, jobBench? }; each absent while empty */;
  reading?: { readerId: EntityId; since: Tick } /* 10 § Mourning, The Night of Names: who is to read and since when the hall gathers; absent: no reading waits */;
  wake?: EntityId[] /* 10 § Mourning: the dead buried in a coffin since the last wake; absent: none */; visited?: [EntityId, EntityId[]][] /* per dwarf, the dead it has sat with; absent: none */;
  unlaid?: UnlaidDead[] /* 10 § The lingering: the dead not laid to rest and not lingering, oldest first; absent: none */;
  lingerQuiet?: Tick /* 10 § The lingering: the log's last line about the lingering dead; absent: none linger */;
  needRetryUntil?: [EntityId, NeedName, Tick][]; shutOut?: EntityId[]; shelterCheckPending?: boolean; threatened?: [EntityId, { hostileId: EntityId; tick: Tick; tile?: TileIndex; caught?: true }][]; gaveUp?: [EntityId, EntityId, Tick][] /* dwarf, the hostile it gave up a fight with, the tick it stops ignoring it (10 § Behavior selection); absent: none */;
  talks?: [EntityId, EntityId, Tick][] /* talks in passing: lower id, higher id, end tick; absent means none */; hearthTicks?: [EntityId, number][] /* ticks eaten, drunk and sat in the hearth hall toward the next hearth visit; absent means none */; hallRetryUntil?: [EntityId, Tick][] /* no hall errand before this tick; absent means none */; tipsyUntil?: [EntityId, Tick][] /* 10 § Tipsy: the tick a tipsy dwarf's tipsiness ends; absent means none */; rng: RngState }
// A rest activity's itemId holds its chosen bed during travel/use; 0 means floor sleep. Patient.bedId is the corresponding hospital hold.
// A stay for a talk in passing is an ActivityPlan with need 'social', phase 'use', partner 0 and until = the talk's end tick.

interface JobsState { stateVersion: 1; jobs: Job[]; nextJobId: number; laborPriorities: Uint8Array; standingOrders: Record<string, boolean>;
  assignQueue: EntityId[]; blockedRetryCursor: number;
  toolAway?: [EntityId, Tick][] /* per worker holding a pick, axe or launcher it cannot use (down or a patient; a soldier keeps its own), the first tick seen so, ascending id (11 § Assignment); omitted when none, absent in older saves means none */;
  ticked?: boolean /* 11 has ticked once: its producers and 13's items are connected (D-082); absent in older saves: false */ }
interface Job { id: number; key: string; type: Idx<JobTypeDef>; producer: string; priority: Priority;
  target: { kind: 'tile'|'entity'|'building'|'zone'|'pair'; ref: number; ref2?: number }; workTile: TileIndex | 'adjacent' | 'at';
  inputs: { filter: ItemFilter; count: number; wholeItem?: true /* reserve the whole stack, retained on save */; reserved: EntityId[]; delivered: EntityId[] }[]; tool: 'pick'|'axe'|'ranged'|'bucket'|null;
  state: 'open'|'claimed'|'fetching'|'travelling'|'working'|'completing'|'blocked'|'cancelled'|'done';
  blockedReason: string | null; failedWalk?: true /* wait for a reachability trigger, at most until retryTick */; retryTick: Tick; workerId: EntityId; progress: Fixed; createdTick: Tick; claimedTick: Tick; data: Record<string, unknown> }
// Job.data.inputsInvalidated?: true remembers a destroyed input already pruned from the lists, until the next delivered-input validation; absent means no pending invalidation.
interface ItemFilter { itemId?: EntityId; type?: Idx<ItemTypeDef>; types?: Idx<ItemTypeDef>[]; category?: string; tag?: string; materialClass?: MaterialClass; materialId?: Idx<MaterialDef>;
  minQuality?: Quality; edible?: boolean; drinkable?: boolean; emptyContainer?: string; unoccupied?: boolean; occupied?: boolean; excludeIds?: EntityId[];
  excludeMaterialIds?: Idx<MaterialDef>[] /* none of these materials: units kept for another order (12 § Materials kept for orders) */; noArt?: boolean /* no artifact: added at a job's search, never saved (13 § Artifacts) */; noEnchant?: boolean /* only an item with no enchantment: a transform recipe's input 0 */; unnamed?: boolean /* only an item with no name of its own (12 § Operation) */ }

interface WorkshopsState { stateVersion: 1; globalOrders: WorkOrder[]; nextOrderSerial?: number /* absent means 0; never reuse a removed serial */; professionCache: [EntityId, string][]; rng: RngState;
  ticked: boolean /* registration was connected before the saved tick (D-082) */;
  studies?: { knownWorkshops: Id<BuildingDef>[]; done: Id<StudyDef>[]; points: [Id<StudyDef>, number][] } /* 12 § Studies; sorted; absent: the fortress knows every workshop and recipe */ }

interface ItemsState { stateVersion: 1; wantsHauling: EntityId[]; noHome: EntityId[]; slotReservations: [string, number][];
  rotQueue: { bucketTick: Tick; items: EntityId[] }[]; miasmaTiles: [TileIndex, Tick][]; counts: [Idx<ItemTypeDef>, StockCount][];
  wealthCached: number; wealthLastEmitted: number; stockpileTiles: [TileIndex, EntityId][]; explicitPriority: EntityId[]; // ascending ids whose haul priority the player set
  dirtyTypes: number[]; fullStockpiles: EntityId[]; buildingWealth: number;
  noHomeReview?: { at: EntityId; lapStart: EntityId; wrapped: boolean } /* the goods without a home still to go back to the wants set (13 § The "wants hauling" set): the next id, where the lap began, and whether it has gone round to the lowest id; omitted when none, absent in older saves means none */;
  pendingDeaths: { id: EntityId; species: number; tile: TileIndex; name: string | null; wornItems: EntityId[]; foreign?: boolean }[];
  rotRecords: { id: EntityId; type: Idx<ItemTypeDef>; progress: number; sampledTick: Tick; speed: number; due: Tick }[] /* each perishable's decay so far under its last sampled place and temperature, by id (13 § Rot) */;
  incomingContainers: [EntityId, EntityId][] /* empty containers on their way to a stockpile that wants them, [container, stockpile] */;
  artifacts?: ArtifactRecord[] /* 13 § Artifacts, The list, in the order seen; omitted when empty */; rng: RngState }
// rotRecords and incomingContainers: absent in older saves means none.
interface ArtifactRecord { name: string; itemId: EntityId /* 0 while it is not on the map */; held?: true /* the hall's now */; had?: true /* it is or was the hall's */;
  away?: { how: 'stolen'|'looted'|'carried_off'|'sold'|'gifted'|'destroyed'; tick: Tick; civ?: string; item: KeptArtifact } }
interface KeptArtifact { design: ArtifactDesign; quality: Quality; road: 'vault'|'trader'|'captain'|'inspired'; fromTick: Tick; from?: string; floor?: number; bearers?: string[]; kills?: number;
  crafterId?: EntityId; stone?: string /* a channel's gem */; enchant?: { id: string; tier: Quality } } // everything of the item but its place; ids as strings
interface ArtifactDesign { type: string; material: string; traits: string[]; kind?: string; quirk?: string; name: string } // content ids, as `items.designArtifact` answers
interface StockCount { total: number; available: number; byClass: [MaterialClass, number][]; byQuality: number[] }

interface BuildingsState { stateVersion: 1; zoneAt: [TileIndex, EntityId][]; hearthId: EntityId; depots: EntityId[]; coffins: EntityId[];
  dirtyRooms: EntityId[]; pendingToggles: { id: EntityId; on: boolean; atTick: Tick }[]; pendingJobs: EntityId[]; magmaTouched?: TileIndex[]; lampLight?: { tile: TileIndex; count: number; baseLit: boolean }[]; rackDay?: { notClear: boolean; wet: boolean } /* the day's weather so far for the drying racks (14 § The drying rack); omitted while no rack is built */;
  brokenFurniture?: EntityId[] /* furniture a sulk broke, removed at 14's next tick (15 § Sulks) */; doorBreakProgress?: [EntityId, number][] /* each door hostiles are breaking and the strikes it has taken (14 § Doors and hatches) */;
  deadDwarves?: { id: EntityId; name: string; corpseId: EntityId; buried: boolean }[] /* the fortress's dead, for burial and memorials (14 § Burial) */; burialAssignments?: [EntityId /* the corpse or the stranger's remains */, EntityId /* coffin */][]; remainsOrders?: EntityId[] /* the remains ordered buried, in the order given (14 § Burial, Remains); absent: none */; slabNames?: [EntityId /* the slab's item */, EntityId /* the dead dwarf */][] /* the names ordered cut (14 § Burial, A name on a slab); absent: none */;
  remembered?: { dwarfId: EntityId; name: string; coffinId: EntityId; buildingId: EntityId; tick: Tick; facts?: DeathFacts }[] /* 14 § Burial, The remembered: in the order buried; absent: none */; deathFacts?: [EntityId, DeathFacts][] /* the dead not remembered; absent: none */;
  rng: RngState }   // pendingJobs: buildings waiting for their build or deconstruct job; magmaTouched: tiles `MagmaContact` named, for 14's next tick; brokenFurniture, doorBreakProgress, deadDwarves and burialAssignments: absent in older saves means none

interface UnlaidDead { dwarfId: EntityId; name: string; sex: 0 | 1; corpseId?: EntityId; diedTick: Tick; cause: string; killerName?: string; killerSpecies?: string; profession: string; traits: string[]; places: { kind: 'work' | 'bed' | 'death'; tile: TileIndex; buildingId?: EntityId }[]; skill?: string /* its best craft from WISH_SKILL_LEVEL */; friends?: EntityId[] /* the closest first */; grudge?: EntityId /* the latest */ }

interface DeathFacts { tick: Tick; cause?: string; killerName?: string; killerSpecies?: string; profession?: string; trait?: string; age?: number; kills?: number }

interface MoraleState { stateVersion: 1; hallSpirit: number; hallSpiritTier: MoodTier; rng: RngState; hourlyDue: boolean /* pending initial or hourly recomputation */; hourPassedDue?: true /* an HourPassed whose hour the next recomputation counts toward each Miserable dwarf's miserableHours (15 § Sulks); omitted when none */; labStinks?: { x0: number; y0: number; x1: number; y1: number; z: number; until: Tick }[] /* laboratories that spoiled a batch today (25 § Draughts, `lab_stink`): the footprint's bounds on its level and the day's end, in the order spoiled; omitted when none, absent in older saves means none */; welcomed?: EntityId[] /* 15 § Likes: the masterworks and relics already come into the fortress (made in it or first stored), ascending, forgotten when gone; omitted when none, absent in older saves means none */;
  floorSleepers: EntityId[] /* who slept on the floor last night, for the standing slept_on_floor_last_night row */; dailyStandingDue: boolean /* the daily standing rows are recomputed at the next day boundary */;
  lastHearthTier: number /* the hearth hall's tier at its last RoomQualityChanged, which the next carries as its old tier */; dayOffUntil: [EntityId, Tick][] /* a dwarf's day off and the tick it ends (15 § Sulks) */;
  sunlightSeen: EntityId[] /* dwarves who saw the sun after a week underground, once each */; statueSeen: [EntityId /* dwarf */, EntityId /* statue */, number /* season since the game's start */][] /* who admired which statue in which season, once a season */ }
// floorSleepers, dailyStandingDue, lastHearthTier, dayOffUntil, sunlightSeen and statueSeen: absent in older saves means none, false or 0.

interface CombatState { version: 1 /* the code's name for stateVersion; the save's systems entry carries stateVersion 1 */; alert: Alert; engagements: [EntityId, Tick][]; targets: [EntityId, EntityId][];
  cooldownUntil: [EntityId, Tick][] /* each creature's next attack tick (16 § Attack cooldown) */; guestHeld?: [EntityId, EntityId, Tick][] /* each shooter that waits for a caravan's people on its line, its target and since when (16 § Ranged resolution, Guests); absent: none */; unreachableSince?: [EntityId, Tick][]; threatThrottles?: [EntityId, Tick][];
  harmless?: ([EntityId, EntityId, Tick] | [EntityId, EntityId, Tick, Tick])[] /* each creature with a target, that target, the tick its fight last did harm and, when different, the tick its own blow last did (16 § Targeting; absent: the same); absent: none */;
  sessionEnds?: [EntityId, Tick][] /* 16 § Training: each member whose next session is still to come and the tick it may start, by id; omitted when none, absent in older saves means none (T-1448) */;
  reequipPhase?: number /* 16 § Equipment: the day refresh comes on each DayPassed whose day index plus this is a multiple of REEQUIP_CHECK_DAYS; omitted at 0, absent in older saves means 0 (T-1448) */;
  kitOwed?: EntityId[] /* 16 § Equipment: the dwarves in no squad who still hold a squad's kit to hand in, by id; omitted when none, absent in older saves means none (T-1515) */;
  charges?: [EntityId, { at: TileIndex; since: Tick; dx: number; dy: number; run: number; to?: TileIndex; again?: Tick }][] /* 16 § Melee resolution, The charge: each creature with a charging attack and a target, and its run, by id; omitted when none, absent in older saves means none */ }
// unreachableSince: when each creature's approach to its target first failed (16 § Targeting). 16's stream is saved in the rng section; a squad's name comes with `CreateSquad`, so no name counter is kept.

interface HealthState { stateVersion: 1; wounded: EntityId[]; hospitals: EntityId[]; patientJobs: [EntityId, string[]][]; pendingTreatments?: [EntityId, string[]][]; stunnedUntil?: [EntityId, Tick][]; frostbiteAlerted?: number; floorSleepers?: EntityId[]; lastAttacker?: [EntityId, EntityId][]; lastHospitalTier?: [EntityId, number][]; rng: RngState }   // frostbiteAlerted: the season (year × 4 + season) of the last Frostbitten alert, omitted when none; floorSleepers: the dwarves that slept on the floor since the last DayPassed, whose wounds that day roll infection at double the chance, sorted; lastAttacker: each wounded creature's last attacker, the killerId if it dies of its wounds, sorted by id; lastHospitalTier: each patient's hospital tier, which its PatientHealed carries, sorted by id; pendingTreatments: failed still-needed wound treatment kinds, independent of Patient; targets sorted by id, unique kinds sorted lexically; stunnedUntil: creatures held unconscious by a stun and the tick it ends, sorted by id; each omitted when empty, absent in older saves means none

interface ThreatsState { stateVersion: 1; schedule: [string, { nextTick: Tick; earliestTick: Tick; pendingSpawnTick: Tick }][]; renown: Fixed;
  renownEarned?: number /* 18 § Renown: renown earned by deeds (a treasure vault opened, RENOWN_TREASURE_VAULT), kept on top of goods, trade and people; omitted at 0, absent in older saves means 0 */;
  mist?: { nextDay: number; count?: number; night?: true; queue: { tile: TileIndex; find?: { type: string; material: string; quality: number } }[]; out: [EntityId, TileIndex][]; buried: number; gone: number; quiet?: true } /* 18 § Mist nights: only on a map with the black mere; absent in an older save of one: its first hour starts it from 03's record */;
  beasts?: { nextTick: Tick; restUntil?: Tick; last?: string; held?: number; coming?: { species: string; edge: Edge; arrivalTick: Tick }; visits?: { species: string; tick: Tick; outcome: string; took: BeastTook[] }[] } /* 18 § Great beasts: omitted before the first day one could be due and where none comes; absent in an older save past that day: its next day starts it */;
  renownParts?: { goods: number; trade: number; people: number } /* 18 § Renown: the smoothed parts; omitted before the first day, absent in older saves: the next day's parts start the mean */;
  trades?: [number, number][] /* 18 § Renown: [day, marks] of each trade of the last RENOWN_TRADE_DAYS, oldest first; omitted when none */;
  rockgnawYear?: number /* 18 § Siege breakers, the rockgnaw: the year a party was last named with one (at most one a year); omitted at 0, absent in older saves means none */;
  heardOfTraps?: string[] /* 18 § Party AI, Heard of the gateway: the peoples that lost a captain to a trap of this hall, sorted; omitted when none, absent in older saves means none */;
  night?: true /* 18 § Party composition, the dead who rise: the last hour seen was night, so the next night hour is no dusk; omitted by day, absent in older saves means day */;
  revenant?: { name: string; skullId: EntityId; home: TileIndex; state: 'unburied'|'buried'|'rested'|'gone'; risen: number; felled: number; risenYear: number; walks?: EntityId; goal?: TileIndex /* while he walks */ } /* 18 § The revenant; omitted with none, absent in older saves means none */;
  renownStep?: number /* 18 § Schedule peril: the perils renown lifts the schedule; omitted at 0, absent in older saves means 0; a load reads that peril's rows, then the saved ticks */;
  deepsilverTiles: TileIndex[]; cavernSpawnCounts: [Idx<SpeciesDef>, number][];
  cavernMonsters?: [EntityId, number, TileIndex, number][] /* 18 § State (T-1450): each living cavern monster's [id, cavern tier (0: a tomb's guardian), lair tile, ticks with no target] in the order they spawned, the order they wander and draw on 18's stream; its species is its creature's; omitted when none, absent in older saves means rebuilt from the Hostile components (slot order, the cavern from the level it stands on, the clock at 0) */;
  webs: [TileIndex, EntityId][]; namedCaptains: [string, EntityId][];
  pendingArrivals?: { kind: string; civ: Civ; size: number; arrivalTick: Tick; edge: Edge; warningEmitted: boolean; members?: number /* the members its warning counted for its band; absent: size */; bonecaller?: true /* 25 § Hexers: its warning named a bone-caller; absent: none */; wary?: true /* 18 § Party AI, Heard of the gateway: its warning said so; absent: no */; breakers?: string[] /* 18 § Siege breakers: the roles its warning named; absent: decided at arrival */; captainArt?: { design: ArtifactDesign; quality: Quality } | { returning: string /* a name of 13's list */ } /* 18 § Artifacts in captains' hands; absent: none */ }[] /* parties warned of and not yet arrived (18 § Arrival and warning) */;
  pendingSpawns?: { partyId: EntityId; species: Id<SpeciesDef>; role: string; tile: TileIndex; tick: Tick; gearTier: number; isCaptain: boolean }[] /* members of an arriving party still to step onto the map */;
  nextHollowWaveTick?: Tick; hollowWaveIndex?: number /* 18 § The Deep: the next Hollow wave and how many have come */; rng: RngState }
// pendingArrivals and pendingSpawns: omitted when none, absent in older saves means none; nextHollowWaveTick and hollowWaveIndex: absent means 0, no wave yet.

interface DefenseState { stateVersion: 1; traps: [EntityId, { kind: string; mode: 'enemies'|'all'|'anyone' /* anyone: a ruin's old trap, no one's (19 § Trap targeting) */; state: 'armed'|'spent'|'jammed'; loaded: EntityId[] }][];
  trapTiles: [TileIndex, EntityId][]; plates: [EntityId, { lastState: boolean; lastEdgeTick: Tick }][]; chains: [EntityId, EntityId][]; retreats?: [EntityId, TileIndex][] /* fixed retreat tiles under a hearth alert; absent when none and in older saves */;
  fireLine?: TileIndex[] /* the tiles in a hostile shooter's line of fire at the last look, ascending (19 § Hearth alert retreat, the line of fire) */; heavyFire?: TileIndex[] /* those of them under more than RESCUE_MAX_SHOOTERS shooters */ /* both absent when none and in older saves */; rng: RngState }

interface TradeState { stateVersion: 1; schedule: Record<Civ, { nextArrivalTick: Tick; banUntilYear: number }>;
  activeCaravan: { partyId: EntityId; civ: Civ; state: 'toDepot'|'waiting'|'unload'|'atDepot'|'stranded' /* its depot is gone (20 § Movement step 4) */|'pack'|'leave'; depotId: EntityId; edgeTile: TileIndex; arrivedTick: Tick; stateSince: Tick;
    merchants: EntityId[]; guards: EntityId[]; animals: EntityId[]; destinations: Record<EntityId, TileIndex>; goods: EntityId[]; dead: EntityId[]; boughtValue: number; soldValue: number; attacked: boolean; lost: boolean;
    giftedThisCaravan?: number; broughtPrice?: number /* the price of what it brought, old work apart, taken as it unloads (20 § Reputation effects); absent in older saves means reckoned from what is left */; tradeRegard?: number /* the reputation this visit's trades have given so far */; tradeAsked?: boolean /* a TradeOpen sent while the caravan walked to the depot: the trade job is made when it reaches it (20 § The session) */; stayed?: number /* on its way from a lost depot to another: the ticks of its stay already over */; downSince?: Tick /* since when its unconscious hold it up (20 § Movement steps 3 and 4); omitted while none do */; leavingWarned?: boolean /* the day-before-leaving alert has been raised for this stay */; astray?: Record<EntityId, EntityId> /* its members hit by a fortress missile gone astray, and whose (20 § Movement step 5); omitted until one is */; oldWork?: { itemId: EntityId; last?: true /* its second showing */ } /* the artifact it brought to sell, until the fortress buys it (20 § Party, Old work) */ /* each omitted while 0 or false */ } | null;
  requests: Record<Civ, { itemType: Id<ItemTypeDef>; material?: Id<MaterialDef>; priority: 1|2|3 }[]>;
  session?: { depotId: EntityId; traderId: EntityId; merchantId: EntityId; give: { itemId: EntityId; count: number }[]; take: { itemId: EntityId; count: number }[]; woodOffered: EntityId[]; woodWarning: boolean; starSteelAsked?: boolean /* omitted while false */ } | null;
  lastBrought: Record<Civ, Id<ItemTypeDef>[]>; reputationLog?: { tick: Tick; civ: Civ; delta: number; reason: string; barrow?: number /* 03 § Barrows: which one changed it */ }[];
  recentTrades?: { tick: Tick; given: number }[] /* the fortress's trades of the last year: when, and the valuation it gave (20 § Reputation effects); omitted while empty, absent in older saves means none */; heldArtifact?: Partial<Record<Civ, KeptArtifact>> /* by civilization, the artifact its last caravan took home unsold and its next brings once more (20 § Party, Old work); omitted while empty, absent in older saves means none */; rng: RngState }
// The depot's and the merchants' goods are not saved here: they are the items flagged at_depot or merchant (13), and the caravan's goods.

interface MagicState { stateVersion: 1; sessionsToday?: [EntityId, number][]; firstRunecasterDone?: boolean; lastMishaps?: [EntityId, { kind: string; dwarfId: EntityId; tick: Tick }][]; pendingBlooms?: { tile: TileIndex; at: Tick; casterId: EntityId; raw: number }[]; bloomAlertsToday?: EntityId[] }   // 25: attune sessions today by dwarf, sorted by id; the last mishap of each sanctum zone, sorted by zone id; the Fireblooms cast and not yet bloomed, in cast order; the casters whose bloom caught one of their own today, sorted; each omitted when empty or false, absent in older saves means none. Stream `25` is saved in the `rng` section only, since 20's caravan extras draw on it too

interface ImmigrationState { stateVersion: 1; wavesSoFar: number; guaranteedDone: [boolean, boolean]; lastWave: { tick: Tick; count: number } | null;
  deferredUntilTick: Tick; deferredSeason: Season | -1; deferredYear: number /* a wave put off a day (an arrival still under way; in older saves also a raid on) and the season and year it is for */;
  lastSkipReason: string | null; lastSkipWealth?: { wealth: number; need: number };
  pending: { planned: PlannedImmigrant[]; ids: EntityId[]; nextIndex: number; nextSpawnTick: Tick; guaranteed: boolean; feast?: true /* word of a midwinter feast */; waitSince?: Tick /* since when it waits, or first waited, for a battle or a warned raid; omitted while it never did */ } | null /* a wave arriving one by one: who is planned, who has come, the next and when (21 § Arrival) */;
  raidOngoing: boolean /* a battle or another announced party is on the map, which holds the rest of a wave and RaidEnded clears */; rng: RngState }
// lastSkipWealth: the fortress's wealth and the bar at a wealth skip, omitted after any other skip; absent in older saves means none. deferredSeason, deferredYear, pending and raidOngoing: absent in older saves means none (-1, 0, null, false).

interface LegendState { stateVersion: 1; peakPopulation: number; seeded: boolean /* 24 has looked at the embark party once (it is made after init) */; deepestZ: number /* the deepest z level a dwarf has reached (24 § The legend record) */;
  lingered?: { name: string; days: number; why: string; what?: string /* what granted the wish */ }[] /* 24 § The legend record: the lingerers laid to rest, the latest LEGEND_LINGERED; absent: none */;
  artifacts?: { name: string; how: string; tick: Tick }[] /* the artifacts gained and lost, the latest LEGEND_ARTIFACTS; absent: none */;
  kills: { name: string; count: number; species?: Id<SpeciesDef>; child?: true; with?: string /* the last artifact it killed with */ }[] /* 24 § The legend record: kills by doer; species and child absent in older saves (the doer known by name alone) */;
  lost?: number; deathDay?: [number /* day */, number /* deaths */]; blackDay?: { tick: Tick; deaths: number } /* the fortress's dead, the day of the latest death with that day's count, and the worst day so far; all absent until a fortress dwarf dies, and in older saves (none counted) */ }

interface PathingState { stateVersion: 1; pathfinder: unknown; movement: unknown; pendingConnectivity?: PendingConnectivityState }   // pathfinder: every unreleased request with its path, each in-progress search, the queue order, the next request id, the path cache in LRU order; movement: the walks in progress. Labels and spatial buckets are rebuilt on load, with a pending connectivity snapshot restored when present; Motion components are saved with entities
interface PendingConnectivityState { dirty: ChunkIndex[]; classes: { cls: MovementClass; chunks: { chunk: ChunkIndex; local: number[]; count: number; portals: number[] }[] }[] }   // dirty chunks and their 26 neighbours, sorted by chunk; local labels in row-major tile order; portals as flat tile pairs
interface CoreState { map: Map3D; entities: EntityStoreState; calendar: CalendarState; fortress: FortressState; rngSeed: string; commandLog: CommandLogEntry[] }
interface EntityStoreState { slots: { generation: number; alive: boolean; kind: Kind }[]; components: Record<string, [number /* index */, unknown][]>; positionX: Int16Array; positionY: Int16Array; positionZ: Int8Array }
interface CommandLogEntry { tick: Tick; command: Command; ok: boolean; reason?: string }
interface UiState { camX: number; camY: number; z: number; zoom: number; panel: string | null; overlays: string[];
  hintsShown: string[]; hintPending: string[] /* 24 § Hints: the hints shown once, and those waiting to show */; hintBareSince: [EntityId, Tick][] /* each bedroom at tier 0 and since when, for the bare-room hint, by id */; deepFound?: boolean; hintUnreachableSince?: [number, Tick][]; hintWalks?: { beds?: number[]; food?: number[] } /* the tiles walked on the latest WALK_HINT_ERRANDS sleeps, and meals and drinks, oldest first (24 § Hints) */; workshopIdleNotes?: number[]; wildlifeAlerted?: boolean; miasmaAdvised?: boolean; patientSeen?: boolean /* 17's PatientAdmitted has come: the hospital's standing alert holds */; waterFroze?: boolean /* 04's TileFrozen or TileThawed has come since the last spring line, which then says the river runs again (06) */; foodTold?: { food: number; tick: Tick } /* 24 § Announcements and the log, Food a standing order eats: what its line told last; absent: nothing */; drinkTold?: { level: 0 | 1 | 2; tick: Tick } /* 24 § Announcements and the log, Drink runs low: what the line told last (0 none left but water in reach, 1 low, 2 none left) and when; absent: nothing */; cropHarvested?: boolean /* 07's CropHarvested has come: the surplus rot note may say to farm less (24 § Announcements) */; verminTaken?: { species: string; by: string[]; n: number }[] /* the vermin the tame animals took this season, by kind, and which animals did; absent: none (08 § Vermin) */; breaches?: [number, TileIndex][]; logTail: { tick: Tick; severity: string; text: string; count?: number; focus?: number; category?: string; subject?: EntityId; key?: string; days?: number; named?: EntityId[] /* the creatures the line names by name, in order: the immigrants' newcomers */ }[] }
```

The hints shown and waiting and the bare bedrooms' clocks (`hintsShown`, `hintPending`, `hintBareSince`) are always written; absent in an older save, no hint has shown and no clock runs. The walks the walk hints count (`hintWalks`, omitted when both are empty; an older save starts counting afresh), the optional UI unreachable-job clocks, missing-input workshop-note suppression ids, the wildlife-alert flag (the first dangerous arrival has paused the game) and the breach tiles (`[cavern, tile]` of each `CavernBreached` the UI saw, for the threats panel) default to empty or false for older saves. They are presentation state, omitted when empty; clocks are keyed by job id and notes by workshop id. A log line's `subject` (T-679) is the creature or item it names, for the log panel's `[v]`; it is omitted when the line names none, and an older save's lines have none. A log line's `key` is the string key its text was filled from, as the line reads now, which the legend's last words fold by (24 § The legend record); it is omitted for a line the UI writes itself (a refused command, a save's note, a hint), and an older save's lines have none, so the legend reads theirs back from the text.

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
