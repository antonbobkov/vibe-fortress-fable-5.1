/**
 * The system contract.
 *
 * Implements `01-architecture/module-interfaces.md` § The system contract, in full, § Registration
 * APIs and § The spawn API. The APIs that belong to later milestones (`TerrainApi` is core in M0,
 * `JobsApi` arrives with 11 in M1, `SpawnApi` with T-M1-11) are declared here so the contract is
 * complete, with M0 implementations that either work or say plainly that they do not exist yet.
 * See docs/archive/decisions-archive.md D-017.
 */

import type { Command, CommandResult } from './commands';
import type { CommandType } from './command-types';
import type { EventType } from './event-types';
import type { GameEvent } from './events';
import type { Registry } from './registry';
import type { RngStream } from './rng';
import type { EntityId, MovementClass, Tick, TileIndex } from './types';
import type { Designation, Map3D, TileFlag, TileKind } from './map3d';
import type { EntityStore } from './entities';
import type { CalendarReader, EntityReader, FortressReader, MapReader, PathingReader, SpatialReader } from './readers';
import type { ArtifactDesign, ArtifactGain, ArtifactLoss, ArtifactSpec, KeptArtifact, LayOptions } from './artifacts';
import type { FortressState, Item, ItemEnchant } from './components';

/** A system number from `02-systems/README.md` (`'03'`, `'21'`), or `'core'`. */
export type SystemId = string;

/** The floors constructions stand on, with 14's record of each construction. */
export interface ConstructionFloors {
  /** The material of the floor the construction on `tile` was built on; -1 for none. */
  at(tile: TileIndex): number;
  /** The rock under the construction on `tile` is dug away, and its floor of `material` stays. */
  keep(tile: TileIndex, material: number): void;
}

/** `data-model.md` § Terrain API: ordinary calls that validate and mutate immediately. */
export interface TerrainApi {
  setKind(i: TileIndex, kind: TileKind, material: number): void;
  setFlag(i: TileIndex, flag: TileFlag, value: boolean): void;
  setDesignation(i: TileIndex, kind: Designation, priority: number): void;
  /** `03` § Interfaces › Terrain API. Optional so the M0 core implementation stays minimal. */
  clearDesignation?(i: TileIndex): void;
  /** A building that kept a fluid back is gone from the tiles (a floodgate taken down): `TilesChanged` names them as opened, for 04. */
  openedWay?(tiles: readonly TileIndex[]): void;
  /**
   * 14 tells 03 which item a construction on a tile was built from, so `remove` and a collapse
   * return that item (`03` § Tile transitions, § Support and collapse; D-050, T-M2-05). Optional:
   * without it 03 returns by material class.
   */
  setConstructionItemSource?(source: ((tile: TileIndex) => string | null) | null): void;
  /**
   * 14 keeps the floor a construction stands on where no wall is under it (a room dug beneath), so that floor comes back
   * when the construction goes (`03` § Tile transitions, `remove`). Optional: without it such a tile opens.
   */
  setConstructionFloors?(floors: ConstructionFloors | null): void;
  /** The material of the floor the construction on `i` leaves when it goes; -1 where the tile opens. */
  floorUnder?(i: TileIndex): number;
  /**
   * 14 § Placement step 4: uproot a sapling or shrub. The tile becomes floor (grass if soil); a shrub
   * that is `ripe` drops what `gather` would (`07` § Shrubs). Optional as the M0 core has no plants.
   */
  clearPlant?(i: TileIndex, ripe: boolean): void;
  /**
   * `18` § Siege breakers, the ram (T-822): break a constructed wall or fortification. It becomes a
   * floor of the tile below's material where that is a wall, else the floor it was built on, else open; its item drops as rubble
   * and creatures on an open tile fall. False, changing nothing, for any other tile. Optional as
   * the M0 core has no items.
   */
  breakConstruction?(i: TileIndex): boolean;
  /**
   * `18` § Siege breakers, the rockgnaw (T-825): a Gloam driver defaces the engraving on `i`. The
   * engraving is gone and the tile is a smoothed wall again. False, changing nothing, where there is
   * none. Optional as the M0 core has no engravings.
   */
  defaceEngraving?(i: TileIndex): boolean;
  /**
   * Emit the tick's batched events (`TilesChanged`, and 03's `TilesDiscovered`). The world calls
   * this once after step 2 of the tick (`tick-order.md`), so tiles changed by any system through
   * the API land in the same tick's batch.
   */
  flush?(emit: (event: GameEvent) => void): void;
  /**
   * `03` § Blasting: set off a blast centred on a tile, of a shape and a strength (kegs). The one
   * entry point every blast uses: a fortress charge, a misfire, a hostile powder crew's charge.
   * Optional as the M0 core implementation has none.
   */
  blast?(spec: BlastRequest, ctx: TickContext): unknown;
  /**
   * `03` § Blasting: lay a packed charge, its fuse lit at `litAt`; its zone closes to the fortress.
   * `hostile`: a Gloam powder crew's (`18` § Siege breakers, T-826), whose fuse is already lit and
   * whose blast's cause is `hostile`. Optional as the M0 core implementation has none.
   */
  layCharge?(charge: { readonly tile: TileIndex; readonly kegs: number; readonly byId: EntityId; readonly material: number; litAt: number; readonly hostile?: true }): void;
  /** `03` § Blasting: take a laid charge away (its zone opens); its charge, or undefined where none lies. */
  removeCharge?(tile: TileIndex): unknown;
  /** `03` § Barrows: record the creature 18 has set to keep a barrow. Optional as the M0 core implementation has none. */
  setBarrowKeeper?(barrow: number, id: EntityId): void;
}

/** `03` § Blasting, the burst rune: the direction its line runs, on its level. */
export type BlastDirection = 'n' | 'e' | 's' | 'w';

/** `03` § Blasting: what a blast is asked for; 03's `BlastSpec` is this shape. */
export interface BlastRequest {
  readonly centre: TileIndex;
  /**
   * `cube` sized by the strength; a misfire's `slab` or `face` (with its face tile); a burst rune's
   * `line`, `length` tiles from the centre in a direction on its level (`03` § Blasting, the burst rune).
   */
  readonly shape: { readonly kind: 'cube' } | { readonly kind: 'slab' } | { readonly kind: 'face'; readonly face: TileIndex }
    | { readonly kind: 'line'; readonly dir: BlastDirection; readonly length: number };
  /** Kegs: one keg a cube, two or three a great charge, four the cap; a cask of blasting oil counts two; a rune's line 0. */
  readonly strength: number;
  /**
   * `fire`: stored or carried powder, or a charge, set off by fire or heat (`03` § Blasting, the hazards);
   * `rune`: a burst rune's line; `jolt`: blasting oil whose carrier was hit, fell or was knocked down;
   * `trap`: a blast trap set off by its lever or plate (19 § Trap kinds).
   */
  readonly cause: 'charge' | 'misfire' | 'hostile' | 'fire' | 'rune' | 'jolt' | 'trap';
  readonly byId: EntityId;
  /** Who carried the powder that went off, and that powder's item type (`fire`, `jolt`); absent when it lay on its own. */
  readonly carried?: { readonly id: EntityId; readonly type: number };
}

/** `11 jobs`. The real implementation arrives with T-M1-08 (`src/systems/jobs`). */
export interface JobsApi {
  create(key: string, spec: Readonly<Record<string, unknown>>): number;
  cancel(jobId: number, reason: string): void;
  exists(key: string): boolean;
  /** Whether any job names the entity as its target (`target.ref`, of an entity, building or zone target); absent: ask by key. */
  targeted?(ref: EntityId): boolean;
  /**
   * The worker side (`11` § Assignment, § Job steps): 10 queues a worker during behavior selection
   * (`jobs.assign(id)`); 11 answers in its own tick of the same tick, in id order.
   */
  assign(workerId: EntityId): void;
  /** True while a worker waits in the assignment queue. */
  isQueued(workerId: EntityId): boolean;
  /** `jobs.stepWorker(id, ctx)`, called by 10 every tick for a dwarf in `work` behavior. */
  stepWorker(workerId: EntityId, ctx: TickContext): void;
  /** Interruption: the job returns to `open`, keeping its progress when `keepProgress`. */
  interrupt(workerId: EntityId, keepProgress: boolean): void;
  /** A danger of the place drove the worker off its job: an interruption that is counted, and after some the job waits (11 § Job steps, *Turned back*). Absent: `interrupt`. */
  turnBack?(workerId: EntityId, danger: 'water' | 'fire'): void;
  /** Before removing a dead worker, return its job and drop held, unworn items. */
  workerDied?(workerId: EntityId, deathTile?: TileIndex): void;
  /** A creature not of the fortress carried the item off (18's loot): every job lets it go as an input and its reservation is released. */
  itemTaken?(itemId: EntityId): void;
  /** 13 destroyed the item (`items.destroy`): every job lets it go as an input at once, not at the next dispatch of `ItemDestroyed`. */
  itemDestroyed?(itemId: EntityId): void;
  /** `SetBuildingPriority` and friends: a job's priority (11's sink). */
  setPriority?(jobId: number, priority: number): void;
  /** A dwarf's labor, as `SetLabor` sets it (25 turns `attunement` on for an apprentice); false when refused. */
  setLabor?(workerId: EntityId, labor: string, on: boolean): boolean;
  /** Turns these labors of a newcomer off, to be taken up again when the last good hand at one dies (11 § Labors, *Trades left to better hands*). */
  leaveTrades?(workerId: EntityId, labors: readonly string[]): void;
  /** The blocked jobs of this reason look again now (`11` § Blocking and retry). */
  trigger?(reason: string): void;
}

/**
 * The movement helper as the brains see it (`module-interfaces.md` § The movement helper,
 * `22` § Core API). The host installs the core helper; docs/01-architecture/module-interfaces.md § The system contract, in full.
 */
export interface MovementApi {
  moveAlongPath(id: EntityId, ctx: { readonly tick: number; emit(event: GameEvent): void }): string;
  teleport(id: EntityId, to: TileIndex): boolean;
  fall(id: EntityId, ctx: { readonly tick: number; emit(event: GameEvent): void }): string;
  /** Point the mover at a finished path request (`Motion.pathId`), from its first step. */
  follow(id: EntityId, pathId: number): void;
  /** Drop the mover's path. */
  clearPath(id: EntityId): void;
  /** `pathing.setSpeed`: the owning brain writes `Motion.speed` (`components.md`, ownership table). */
  setSpeed(id: EntityId, speed: number): void;
  /** The tile an entity stands on, or -1. */
  tileOf(id: EntityId): TileIndex;
  /**
   * Walk toward a tile: request, follow, re-request (`jobs-and-hauling.md` `walkTo`).
   * `pending` while the path is being found, `moving`, `arrived`, or `unreachable`.
   */
  walkTo(
    id: EntityId,
    target: TileIndex,
    urgency: 'flee' | 'combat' | 'job' | 'need' | 'wander' | 'caravan',
    ctx: { readonly tick: number; emit(event: GameEvent): void },
  ): 'pending' | 'moving' | 'arrived' | 'unreachable';
  /** Forget a mover's walk and drop its path. */
  stopWalking(id: EntityId): void;
  /** The target of a mover's current walk, or -1. */
  walkTarget(id: EntityId): TileIndex;
  /** 22 § Crowding: the percent of its time anything takes on a tile; `joining` counts a mover not on it yet. */
  crowdPercentAt(tile: TileIndex, joining?: number): number;
}

/**
 * The mutation services a tick context carries. The world starts with the M0 implementations
 * (the core terrain API and the stubs of D-017); the systems and the host that own the real ones
 * install them before the first tick (03 the terrain API, 11 the jobs API, the host the spawn API
 * and the movement helper). docs/01-architecture/module-interfaces.md § The system contract, in full.
 */
export interface CoreServices {
  terrain: TerrainApi;
  jobs: JobsApi;
  spawn: SpawnApi;
  movement: MovementApi | null;
  /** 13's item API, installed by 13 at `init` (T-M2-01, D-068); null without an item system. */
  items: ItemsApi | null;
  /** The write side of the spatial index, installed by the host (T-M2-01, D-068). */
  spatial: SpatialWriter | null;
  combat: CombatApi | null;
  /** 25's casting API, installed by 25 at `init`; null without a magic system. */
  magic: MagicApi | null;
  /** 27's ear for what is taken off the map, installed by 27 at `init`; null without it. */
  losses: LossesApi | null;
}

/** `27-sorties.md` § The grudge book: told of a thing of the hall's as a party leaves the map with it, before it is gone. */
export interface LossesApi {
  /** 13, before it destroys what was carried off. */
  carriedOff(itemId: EntityId, partyId: EntityId, ctx: TickContext): void;
  /** 18, before it destroys an animal led off. True: the animal is off the map and 27's now, and lives. */
  ledOff(animalId: EntityId, partyId: EntityId, ctx: TickContext): boolean;
}

/** `25-runecraft.md` § Spells: a Firebloom cast in 16's loop queues its bloom with 25. */
export interface MagicApi {
  addBloom(bloom: { tile: TileIndex; at: Tick; casterId: EntityId; raw: number }): void;
}

/**
 * The write side of the spatial index (`22` § Spatial index): 13 places, lifts and moves the items
 * it owns; creatures move through the movement helper. D-068.
 */
export interface SpatialWriter {
  insert(id: EntityId, tile: TileIndex): void;
  remove(id: EntityId, tile: TileIndex): void;
  move(id: EntityId, from: TileIndex, to: TileIndex): void;
}

/**
 * `16-combat.md` § Interfaces › Combat API (mutation, called by 08, 10, 18, 09).
 */
export interface CombatApi {
  setTarget(id: EntityId, targetId: EntityId): void;
  targetOf(id: EntityId): EntityId;
  clearTarget(id: EntityId): void;
  /** Ticks since a blow by or on the creature did damage in its fight with its current target, or since it took it up; 0 without a target (16 § Targeting). */
  harmlessFor(id: EntityId): number;
  /** 16 § Targeting: ticks since a blow by the creature did damage in its fight with its current target (a fight it cannot win); 0 without one. */
  toothlessFor(id: EntityId): number;
  fireAt(shooterId: EntityId, targetId: EntityId): boolean;
  /** 16 § Ranged resolution, Held shot, a hunt: who stands on the line of the hunter's shot at its quarry; 0 for nobody. Draws nothing. */
  onHuntLine(hunterId: EntityId, quarryId: EntityId): EntityId;
  /** The nearest tile within `steps` of the hunter with a clear shot at its quarry; -1 for none. Draws nothing. */
  clearHuntTile(hunterId: EntityId, quarryId: EntityId, steps: number): TileIndex;
  lineOfSight(from: TileIndex, to: TileIndex): boolean;
  /** The sight line with glass walls blocking: what a shot needs (`22` § Line of sight). */
  lineOfFire(from: TileIndex, to: TileIndex): boolean;
}

/**
 * `13-items-and-storage.md` § Interfaces › Item API (mutation, called by 11, 12, 10, 14, 16, 20).
 * `reserve` / `release` are the two halves of "`items.setFlag(it, Reserved, …)`;
 * `Item[it].reservedBy = job.id`" of `algorithms/jobs-and-hauling.md` § Assignment.
 */
export interface ItemsApi {
  /** Counts the notices that place, lift, contain, make or destroy an item: no item has moved while it stands (T-1434). */
  readonly placeNotices?: number;
  attachToCarrier(itemId: EntityId, carrierId: EntityId): void;
  dropAt(itemId: EntityId, tile: TileIndex): void;
  /** False when the container has no room. */
  putIn(itemId: EntityId, containerId: EntityId): boolean;
  /** `putIn` of each in turn, for a building's own container: its list is written once. One that lies in it already is left as it is. */
  putAllIn(itemIds: readonly EntityId[], containerId: EntityId): void;
  takeOut(itemId: EntityId): void;
  /** Split `count` off a stack; the new stack's id. */
  split(itemId: EntityId, count: number): EntityId;
  /** Merge stack `b` into `a` when identical and within the stack size; true when merged. */
  merge(a: EntityId, b: EntityId): boolean;
  consume(itemId: EntityId, count: number): void;
  /** 12 records the maker for masterwork loss and provenance. */
  setCrafter?(itemId: EntityId, crafterId: EntityId): void;
  /** 12 sets a runesmith's stone (`25` § Setting stones); the value and wealth follow. */
  setEnchant?(itemId: EntityId, enchant: ItemEnchant): void;
  /** 12 records a `stuffed` item's stuffing (`12` § Operation); the value and wealth follow. */
  setStuffing?(itemId: EntityId, material: number): void;
  /** A name of its own (`Item.name`): a relic's (`03` § Sealed vaults), or the dead one's on remains (`14` § Burial). */
  setName?(itemId: EntityId, name: string): void;
  destroy(itemId: EntityId, reason: string): void;
  /** An artifact drawn on the road's own stream, or null when nothing fits (13 § Artifacts, The draws). */
  designArtifact?(spec: ArtifactSpec, rng: RngStream): ArtifactDesign | null;
  /** The item of a design, on a tile, in a container or in a creature's hands, and its record; 0 when its type or material is no row. */
  layArtifact?(design: ArtifactDesign, quality: number, at: TileIndex | { containerId: EntityId } | { carrierId: EntityId }, options: LayOptions): EntityId;
  /** It is the hall's now: `ArtifactGained`, once. Nothing for an item that is no artifact. */
  gainArtifact?(itemId: EntityId, how: ArtifactGain, byId?: EntityId): void;
  /** It leaves the hall: recorded away, `ArtifactLost`. Called before the caller destroys it or hands it over. */
  loseArtifact?(itemId: EntityId, how: ArtifactLoss, civ?: string): void;
  /**
   * An item that was off the map in a dwarf's hands as it is now (27 § Being away): worn, spent, renamed. It
   * stays where it is, with its owner and its flags; what holds other things keeps those of them that are here still.
   */
  cameBack?(itemId: EntityId, now: Item): void;
  /** An artifact apart from its entity, to lay again; undefined for any other item. */
  artifactOf?(itemId: EntityId): KeptArtifact | undefined;
  /** An artifact is given to a dwarf by order, or taken back (0): `BearerSet`; the caller then moves it (16 § Bearing an artifact). */
  setBearer?(itemId: EntityId, dwarfId: EntityId): void;
  /** What the item's stone and its art come to for one effect kind: the larger, 0 for neither (25 § Enchantments in combat). */
  effect?(itemId: EntityId, kind: string): number;
  /** 25's Raise: the body's gear passes to the risen and the body is gone (13 § Corpses); the items passed. */
  raiseBody?(corpseId: EntityId, risenId: EntityId): EntityId[];
  /** 08 § Habits, `strip`: a dwarf's body becomes its named skeleton (`skeleton`); any other is gone (`gone`), what it wore on its tile. */
  stripBody?(corpseId: EntityId): 'skeleton' | 'gone' | null;
  setFlag(itemId: EntityId, flag: number, on: boolean): void;
  setOwner(itemId: EntityId, dwarfId: EntityId): void;
  reserve(itemId: EntityId, jobId: number): void;
  release(itemId: EntityId): void;
  /** Link an item to a built piece of furniture (14 § Placement: "the furniture item is *linked*"): off the map, `Installed`. D-074. */
  install?(itemId: EntityId): void;
  /** A cage holds the creature `creatureId` (0 when it is released); an occupied cage is not available stock. */
  setOccupant?(itemId: EntityId, creatureId: EntityId): void;
  /** The furniture is deconstructed: the linked item returns, on the ground at `tile`. D-074. */
  uninstall?(itemId: EntityId, tile: TileIndex): void;
}

/** `module-interfaces.md` § The spawn API. The real implementation arrives with T-M1-11. */
export interface SpawnApi {
  creature(
    species: number,
    at: TileIndex,
    faction: string,
    overrides?: Readonly<Record<string, unknown>>,
  ): EntityId;
  item(
    type: number,
    material: number,
    at: TileIndex | { containerId: EntityId },
    count?: number,
    quality?: number,
    flags?: number,
  ): EntityId;
  /** 13 installs the real item creator at `init` (T-M2-01, D-068). */
  setItemCreator?(creator: ItemCreator | null): void;
}

/** What `spawn.item` delegates to once 13 exists. */
export type ItemCreator = (
  type: number,
  material: number,
  at: TileIndex | { containerId: EntityId },
  count: number,
  quality: number,
  flags?: number,
) => EntityId;

// ---------- registration ----------

export interface JobProducer {
  readonly id: string;
  produce(ctx: TickContext, sink: unknown): void;
  onJobEvent?(event: GameEvent): void;
  /**
   * `algorithms/jobs-and-hauling.md` § Job steps, `completing`: "producer(job).onComplete(job, ctx)
   * (spawns outputs, applies tile changes, consumes inputs)". The job record is 11's.
   */
  onComplete?(job: unknown, ctx: TickContext): void;
  /** The work time of a job in hundredths of a tick, when the producer computes it (`jobs.md`). */
  workCentiTicks?(job: unknown): number | undefined;
  /** Called on each work tick of a job whose data holds `clearTicks`, with its effort so far and the effort required. */
  onWorkTick?(job: unknown, done: number, required: number): void;
  /** Stand tiles a job allows besides its `at` target or its `adjacent` 8-neighbours (D-058). */
  extraStandTiles?(job: unknown): readonly TileIndex[];
  /**
   * Of the stand tiles the worker reaches, those the job is finished from, when the producer minds which (14: a
   * builder does not shut itself in); it may name others. Undefined: any will do. Asked when a stand is
   * chosen and once more as the work is done.
   */
  finishingStands?(job: unknown, stands: readonly TileIndex[]): readonly TileIndex[] | undefined;
  /**
   * False while the finished work may not complete yet (14: "Constructions that become walls check
   * that no creature is on the tile (the job waits otherwise)"). T-M2-05.
   */
  canComplete?(job: unknown): boolean;
  /**
   * Whether the worker of finished work held by {@link canComplete} should wait on another tile than this one, if
   * another of its stands will do (14: the site of a wall, whose own builder may be waiting for it to go).
   */
  waitsOff?(job: unknown, tile: TileIndex): boolean;
  /**
   * How long finished work may wait on {@link canComplete} before the job is given back, blocked with
   * `reason` (11 § Job steps, `working`); undefined: it waits as long as it must (a creature on a wall's tile).
   */
  completeWait?(job: unknown): { readonly ticks: number; readonly reason: string } | undefined;
  /** For a job blocked with a reason of this producer's `completeWait`, whether that reason still holds at its retry. */
  blockHolds?(job: unknown): boolean;
  /**
   * After the player's `SetJobPriority` changed a job's priority (11 § Commands): a producer whose
   * jobs follow a priority of its own (03's designations) takes the new one there too.
   */
  onPriorityChanged?(job: unknown, priority: number): void;
  /** After the player turned a standing order on or off (11 § Standing orders): what waits by it is given up, or looked at again. */
  onStandingOrder?(name: string, on: boolean): void;
}

export interface RecipeSet {
  readonly id: string;
  readonly recipes: readonly unknown[];
}

export interface ThoughtSource {
  readonly on: readonly EventType[];
  trigger(event: GameEvent, ctx: TickContext): readonly unknown[];
}

export interface OverlaySpec {
  readonly id: string;
  readonly label: string;
  readonly defaultOn: boolean;
}

export interface PanelSpec {
  readonly id: string;
  readonly title: string;
  readonly hotkey: string;
}

export type EntityKindOrTile = 'tile' | 'creature' | 'item' | 'building' | 'zone';

export interface InspectorSection {
  readonly id: string;
  readonly order: number;
}

export interface MilestoneSpec {
  readonly id: string;
  readonly trigger: string;
}

/**
 * `module-interfaces.md` § Announcements, as data: the severity and the strings-table key whose
 * `{placeholders}` 24 fills from the event and readers; the focus is the event's `tile` (or its
 * first `tiles` entry). `once`: only the first occurrence is announced (03's `DeepsilverMined`).
 * docs/04-implementation/schemas/system-state.md § TerrainState.
 */
export interface AnnouncementSpec {
  readonly severity: 'note' | 'alert' | 'danger';
  readonly stringKey: string;
  readonly once?: boolean;
  /** Announce only when the event's numeric field reaches a value (`RoomQualityChanged` "to grand or royal"; D-077). */
  readonly atLeast?: { readonly field: string; readonly value: number };
  /** Announce only when the event's numeric field is at most this value. */
  readonly atMost?: { readonly field: string; readonly value: number };
  /** Announce only when the event's field is one of the values (`WeatherChanged` to `storm`, `snow`, …; D-101). */
  readonly oneOf?: { readonly field: string; readonly values: readonly (string | number | boolean)[] };
  /** The text's key is `stringKey.<the event's value of this field>` (one line per weather state or season; D-101). */
  readonly keyField?: string;
  /** Category for filtering in the log panel (e.g. 'combat'). */
  readonly category?: string;
}

/**
 * `module-interfaces.md` § Registration APIs. Registration is a static declaration of intent, so
 * the order in which systems `init` does not matter; the target systems read these registries
 * lazily on their first `tick`.
 */
export interface RegistrationApi {
  jobProducer(producer: JobProducer): void;
  recipeSet(set: RecipeSet): void;
  thoughtSource(source: ThoughtSource): void;
  overlay(overlay: OverlaySpec): void;
  panel(panel: PanelSpec): void;
  inspector(kind: EntityKindOrTile, section: InspectorSection): void;
  milestone(milestone: MilestoneSpec): void;
  announcement(type: EventType, spec: AnnouncementSpec): void;
}

/** The collected registrations, readable by the systems that own each table. */
export class Registrations implements RegistrationApi {
  readonly jobProducers: JobProducer[] = [];
  readonly recipeSets: RecipeSet[] = [];
  readonly thoughtSources: ThoughtSource[] = [];
  readonly overlays: OverlaySpec[] = [];
  readonly panels: PanelSpec[] = [];
  readonly inspectors: { kind: EntityKindOrTile; section: InspectorSection }[] = [];
  readonly milestones: MilestoneSpec[] = [];
  readonly announcements: { type: EventType; spec: AnnouncementSpec }[] = [];

  jobProducer(producer: JobProducer): void {
    this.jobProducers.push(producer);
  }

  recipeSet(set: RecipeSet): void {
    this.recipeSets.push(set);
  }

  thoughtSource(source: ThoughtSource): void {
    this.thoughtSources.push(source);
  }

  overlay(overlay: OverlaySpec): void {
    this.overlays.push(overlay);
  }

  panel(panel: PanelSpec): void {
    this.panels.push(panel);
  }

  inspector(kind: EntityKindOrTile, section: InspectorSection): void {
    this.inspectors.push({ kind, section });
  }

  milestone(milestone: MilestoneSpec): void {
    this.milestones.push(milestone);
  }

  announcement(type: EventType, spec: AnnouncementSpec): void {
    this.announcements.push({ type, spec });
  }

  clear(): void {
    this.jobProducers.length = 0;
    this.recipeSets.length = 0;
    this.thoughtSources.length = 0;
    this.overlays.length = 0;
    this.panels.length = 0;
    this.inspectors.length = 0;
    this.milestones.length = 0;
    this.announcements.length = 0;
  }
}

// ---------- contexts ----------

/** Set by the app (`platform`) so that `core` never reads a wall clock itself. */
export type Clock = () => number;

export interface InitContext {
  /** True only while bootstrapping a saved world; initial populations are restored, not spawned. */
  readonly loading?: boolean;
  /** `World`, but typed structurally so `system.ts` does not depend on `world.ts`. */
  readonly world: WorldLike;
  readonly registry: Registry;
  /** This system's persistent stream. */
  readonly rng: RngStream;
  readonly readers: ReaderSetLike;
  readonly register: RegistrationApi;
}

export interface TickContext extends InitContext {
  readonly tick: number;
  emit(event: GameEvent): void;
  readonly terrain: TerrainApi;
  readonly jobs: JobsApi;
  readonly spawn: SpawnApi;
}

/** Structural view of the world, so the contract has no import cycle with `world.ts`. */
export interface WorldLike {
  readonly seed: string;
  rngFor(systemId: SystemId): RngStream;
  /** The installable mutation services (D-049). */
  readonly services: CoreServices;
  /** The grids. Only 03 writes `kind` and `material`; the others go through the terrain API. */
  readonly map: Map3D;
  /** The entity store; each system writes only the components it owns (`components.md`). */
  readonly entities: EntityStore;
  /** `World.fortress` (`data-model.md` § Fortress-level state). */
  readonly fortress: FortressState;
  /**
   * The calendar's current tick, and `isDaylight`, which 06 weather sets each weather tick
   * (`06` § Daylight).
   */
  readonly calendar: { readonly tick: number; isDaylight: boolean };
  /**
   * Queue an event, exactly as `ctx.emit` does. For services that are called from other systems'
   * ticks (the terrain API's collapse and breach events).
   */
  emit(event: GameEvent): void;
}

/** Structural view of the reader set. */
export interface ReaderSetLike {
  of<T>(systemId: SystemId): T;
  has(systemId: SystemId): boolean;
  /** The core readers of `module-interfaces.md` § Core readers. */
  readonly map: MapReader;
  readonly entities: EntityReader;
  readonly calendar: CalendarReader;
  readonly fortress: FortressReader;
  /** `readers.pathing` and `readers.spatial`, once the host has registered them. */
  readonly pathing: PathingReader;
  readonly spatial: SpatialReader;
}

export interface GameSystem<S = unknown> {
  readonly id: SystemId;
  readonly order: number;
  readonly cadence: number;
  readonly phase: number;
  readonly subscribes: readonly EventType[];
  readonly ownsCommands: readonly CommandType[];

  init(ctx: InitContext): void;
  tick(ctx: TickContext): void;
  handle(event: GameEvent, ctx: TickContext): void;
  applyCommand(cmd: Command, ctx: TickContext): CommandResult;
  /** Each system narrows this to its own reader type. */
  reader(): unknown;
  serialize(): S;
  deserialize(state: S, ctx: InitContext): void;
}

/** A base class with the no-op defaults, so a system only writes what it does. */
export abstract class BaseSystem<S = unknown> implements GameSystem<S> {
  abstract readonly id: SystemId;
  abstract readonly order: number;
  readonly cadence: number = 1;
  readonly phase: number = 0;
  readonly subscribes: readonly EventType[] = [];
  readonly ownsCommands: readonly CommandType[] = [];

  init(_ctx: InitContext): void {}
  tick(_ctx: TickContext): void {}
  handle(_event: GameEvent, _ctx: TickContext): void {}
  applyCommand(_cmd: Command, _ctx: TickContext): CommandResult {
    return { ok: false, reason: 'not_found' };
  }
  reader(): unknown {
    return {};
  }
  abstract serialize(): S;
  abstract deserialize(state: S, ctx: InitContext): void;
}

/** Thrown by the M0 stubs of the APIs that belong to later milestones. */
export class NotYetImplementedError extends Error {
  constructor(what: string, milestone: string) {
    super(`${what} arrives with ${milestone}`);
    this.name = 'NotYetImplementedError';
  }
}

export const NO_JOBS_API: JobsApi = Object.freeze({
  create(): number {
    throw new NotYetImplementedError('ctx.jobs.create', 'T-M1-08');
  },
  cancel(): void {
    throw new NotYetImplementedError('ctx.jobs.cancel', 'T-M1-08');
  },
  exists(): boolean {
    throw new NotYetImplementedError('ctx.jobs.exists', 'T-M1-08');
  },
  assign(): void {
    throw new NotYetImplementedError('ctx.jobs.assign', 'T-M1-08');
  },
  isQueued(): boolean {
    throw new NotYetImplementedError('ctx.jobs.isQueued', 'T-M1-08');
  },
  stepWorker(): void {
    throw new NotYetImplementedError('ctx.jobs.stepWorker', 'T-M1-08');
  },
  interrupt(): void {
    throw new NotYetImplementedError('ctx.jobs.interrupt', 'T-M1-08');
  },
});

export const NO_SPAWN_API: SpawnApi = Object.freeze({
  creature(): EntityId {
    throw new NotYetImplementedError('ctx.spawn.creature', 'T-M1-11');
  },
  item(): EntityId {
    throw new NotYetImplementedError('ctx.spawn.item', 'T-M1-11');
  },
});

/** Re-exported so systems can name the type without importing `types.ts` as well. */
export type { MovementClass };
