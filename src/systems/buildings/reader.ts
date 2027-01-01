/**
 * `readers.of('14')`: `02-systems/14-buildings-and-rooms.md` § Interfaces › Reader. Records and
 * arrays returned are fresh copies; entity references are ids.
 */

import { C, type Building, type Room } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { MoverOptions } from '@core/pathfinding';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { Bedding, BuildGhost, BuildingRow, BuildingStore, WantView } from './build';
import type { DryingRow, HolderWantView, RackItemView, RackStore } from './racks';
import type { FoesAtDoor } from './door-foes';
import { HEARTH_WARMTH_C } from './constants';
import type { PyreStore, PyreView } from './pyre';
import { CANDLE_STAND, TALLOW, type CandleStore, type StandView } from './candles';
import type { RoomStore, RoomScore, RoomDiagnostics, RoomGrowth } from './rooms';
import type { ZoneStore } from './zones';
import type { BurialStore, MemorialDead, MemorialSoon, RemainsOrder, SlabCut, StrangerHeld } from './burial';
import type { TombKeeper, TombShortfall } from './tombs';
import type { Remembered, RememberedStore } from './remembered';
import type { RoomPlan, RoomPlans } from './room-plans';
import type { ItemFilter } from '@systems/items/search';

export interface BuildingView extends Building {
  readonly id: EntityId;
  /** The building type's content id. */
  readonly typeId: string;
}

export interface ZoneView {
  readonly id: EntityId;
  /** The zone type's content id (`stockpile`, `farm_plot`, …). */
  readonly type: string;
  /** Ascending. */
  readonly tiles: readonly TileIndex[];
  readonly settings: Readonly<Record<string, unknown>>;
  /** Its number among the zones of its type, fixed when it was made ("Tomb #2", 14 § Names and numbers). */
  readonly number: number;
}

/** A dwarf that died here (`hallDead`): the body's item while there is one (0: none, or it walks), and the coffin or slab that remembers it (0: none). */
export interface HallDead {
  readonly id: EntityId;
  readonly name: string;
  readonly corpseId: EntityId;
  readonly buried: boolean;
  readonly graveId: EntityId;
  /** The tick it died; absent where nobody wrote it down. */
  readonly died?: number;
}

export interface BuildingsReader {
  /** The zone on a tile, or 0. */
  zoneAt(i: TileIndex): EntityId;
  /** Every zone on a tile (a meeting area may lie over a hall), ascending. */
  zonesAt(i: TileIndex): EntityId[];
  zone(id: EntityId): ZoneView | undefined;
  /** The zones of a type, ascending id (not their number order: slots are reused, 14 § Names and numbers). */
  zonesOfType(type: string): EntityId[];
  zoneSetting(id: EntityId, key: string): unknown;
  /** Whether a tile qualifies for a zone type (the zone tool's green). */
  zoneTileQualifies(type: string, i: TileIndex): boolean;
  /** `buildings.at(i)`: the building on a tile, or 0. */
  at(i: TileIndex): EntityId;
  /** `buildings.get(id)` (a copy). */
  get(id: EntityId): BuildingView | undefined;
  /** The buildings of a type, ascending id (not their number order: slots are reused, 14 § Names and numbers). */
  byType(type: string): EntityId[];
  /** The buildings carrying a function tag, ascending id. */
  byTag(tag: string): EntityId[];
  /** 22's hook: a built building that is not passable blocks movement (doors by faction and class). */
  blocksMovementAt(i: TileIndex, cls: MovementClass, faction?: string, mover?: MoverOptions): boolean;
  /** A closed floodgate or raised bridge (04 reads it). */
  blocksFluidAt(i: TileIndex): boolean;
  /** A locked hatch: nothing falls through the tile. */
  blocksFallAt(i: TileIndex): boolean;
  /** 22's hooks. */
  doorAt(i: TileIndex): boolean;
  lockedHatchAt(i: TileIndex): boolean;
  blocksSightAt(i: TileIndex): boolean;
  /** Door open or closed for drawing: a creature stands in the doorway. */
  doorOpen(id: EntityId): boolean;
  /** `buildings.mechanismState(id)`: door/hatch mode (`locked` for an alert-locked door), floodgate `open`/`closed`, bridge `raised`/`lowered`, lever `on`/`off`. */
  mechanismState(id: EntityId): string;
  /**
   * The state a pull of a lever would send now to what it is linked to (§ Mechanisms, A pull);
   * null when nothing linked has a state to turn over or holds a creature to let out.
   */
  leverTurn(id: EntityId): boolean | null;
  /** Built trade depots, ascending. */
  depots(): EntityId[];
  /** Built wells, ascending. */
  wells(): EntityId[];
  /** Whether a well has water within `WELL_DEPTH` below. */
  wellWorking(id: EntityId): boolean;
  /** Built coffins without an occupant, ascending. */
  freeCoffins(): EntityId[];
  /** A dead dwarf with no intact body can be named on a memorial slab. */
  memorialEligible(id: EntityId): boolean;
  /** 14 § Burial, A name on a slab: the dead a slab can name, ascending id, each with what is already to bear its name. */
  memorialDead(): MemorialDead[];
  /** The dead dwarf is not at rest and not up and walking: a slab that bears its name gives it rest. */
  memorialWanted(id: EntityId): boolean;
  /** The dead whose bodies nobody can reach and whom no slab can name yet, by when it can (§ Burial). */
  memorialSoon(): MemorialSoon[];
  /** A dead dwarf's name, or '' for one this system does not know. */
  deadName(id: EntityId): string;
  /** A slab can name this dead dwarf, and none is to bear its name yet. */
  memorialFree(id: EntityId): boolean;
  /** The name ordered cut into a blank slab (its item) and how far that has come, or null. */
  slabCut(itemId: EntityId): SlabCut | null;
  /** 14 § Burial, Remains: an item a dwarf can be ordered to bury (`BuryRemains`). */
  isRemains(itemId: EntityId): boolean;
  /** § Burial: the dead dwarf whose body an item is, or 0. */
  deadOf(itemId: EntityId): EntityId;
  /** § Burial: a bone-caller has the dead dwarf's body up and walking (25 § Summons, The risen). */
  walks(dwarfId: EntityId): boolean;
  /** How far the order to bury remains has come: no free coffin yet, a coffin found, a dwarf at it; null with no order. */
  remainsOrdered(itemId: EntityId): RemainsOrder | null;
  /** How far the burial of a dwarf's body has come: as `remainsOrdered`, or `no_way` when no dwarf can walk to it. */
  bodyBurial(corpseId: EntityId): RemainsOrder | 'no_way';
  /** The stranger a coffin holds, or null (an empty coffin, a dwarf's). */
  strangerIn(coffinId: EntityId): StrangerHeld | null;
  /**
   * 14 § Burial, Coffins ready: a tomb's coffins ready (built with no body and kept for anyone, or
   * placed and on their way) and the count it keeps (its `coffins ready`, or `TOMB_COFFINS_READY`).
   */
  tombCoffins(zoneId: EntityId): { readonly ready: number; readonly wanted: number };
  /** The tombs short of coffins after the coffins in stock, ascending (12's standing coffin orders). */
  tombShortfalls(): TombShortfall[];
  /** 14 § Burial, Coffins ready: no tile of the tomb can take another coffin (each holds one or keeps the way in). */
  tombFull(zoneId: EntityId): boolean;
  /** 14 § Burial, The remembered: the hall's dead whose coffin or slab stands, in the order they were buried. */
  remembered(): readonly Readonly<Remembered>[];
  /** Every dwarf that has died here and whose body or name 14 § Burial has to do with, ascending. */
  hallDead(): HallDead[];
  /** The remembered whose coffin or slab stands on a tile of the zone, in the order they were buried. */
  restingIn(zoneId: EntityId): readonly Readonly<Remembered>[];
  /** 14 § Burial, Ancestors: the built coffins with a body on the zone's tiles. */
  deadIn(zoneId: EntityId): number;
  /** The tier of the best tomb with ancestors in it (15's `ancestors_near`), or null for none. */
  ancestorTier(): number | null;
  /** The creature held in a cage building, or 0. */
  cageOccupant(id: EntityId): EntityId;
  /** The cage items that planned Cages were ordered with, each by its creature (14 § Cages). */
  pledgedCages(): readonly EntityId[];
  /** What the planned builds without a job yet, their trees still to fell, are to be made of, where they name the piece or its material (§ Placement 2). */
  unreadyInputs(): readonly { readonly filter: ItemFilter; readonly count: number }[];
  /** The tile a building's container contents lie on (the wagon), or -1. */
  holderTile(id: EntityId): TileIndex;
  /** The wagon, or 0. */
  wagon(): EntityId;
  /**
   * The build tool's ghost: footprint, failing tiles, the plants the builder clears, the trees the
   * placement fells first, the reason `PlaceBuilding` would give (or null), the `on` rule.
   * `planned` are tiles counted as planned floors (the tiles of a drag placed before this one);
   * `material` is the material `PlaceBuilding` would get (0: none), for the magma-safe check.
   */
  ghost(typeId: string, origin: TileIndex, orientation: number, width?: number, height?: number, planned?: ReadonlySet<TileIndex>, material?: number): { tiles: TileIndex[]; bad: TileIndex[]; clears: TileIndex[]; fells: TileIndex[]; reason: string | null; rule: string; hinge?: BuildGhost['hinge'] };
  /** Every building type row (for the build menu). */
  types(): readonly BuildingRow[];
  /** The item types an input's `match` names (by id or tag; D-012). */
  inputTypes(match: string): number[];
  /** `buildings.room(zoneId)`: score, tier, enclosed, requirementsMet, owner (a copy), or undefined. */
  room(zoneId: EntityId): Room | undefined;
  /** The score of a room right now, with its parts (the zone › room inspector). */
  roomScore(zoneId: EntityId): RoomScore | undefined;
  /** Current missing furniture and open border tiles, without recomputing stored room state. */
  roomDiagnostics(zoneId: EntityId): RoomDiagnostics | undefined;
  /** What a larger zone would bring the room (§ Rooms and quality, the way up). */
  roomGrowth(zoneId: EntityId): RoomGrowth | undefined;
  /** The bedroom zone a dwarf owns, or 0. */
  bedroomOf(dwarfId: EntityId): EntityId;
  /** A room's owner, or 0. */
  ownerOf(zoneId: EntityId): EntityId;
  /** The hearth hall's tier (a `hearth_hall` zone with the hearth, else the 5×5 around the hearth). */
  hearthHallTier(): number;
  /** The zone that counts as the hearth hall: a `hearth_hall` with the hearth, else the dining hall the hearth burns in; 0 for neither. */
  hearthHallZone(): EntityId;
  hearthHallTiles(): TileIndex[];
  /**
   * How many `lock_on_alert` doors, locked or not, lie between the hearth and each tile (19 § Hearth alert retreat);
   * a tile it does not hold lies farther out than all it holds. Null when no such door has an inner side.
   */
  alertLayers(): ReadonlyMap<TileIndex, number> | null;
  /** The alert's doors that are shut between a tile and the hearth, the outermost first, by the nearest of several ways in (16 § Squads, brought in); empty: it is not they that part them. */
  lockedWay(from: TileIndex): EntityId[];
  /** Whether a tile lies on the hearth's side of one of the alert's doors. */
  withinDoor(id: EntityId, tile: TileIndex): boolean;
  /** The tile next to one of the alert's doors on the hearth's side; -1 when it has none. */
  innerTile(id: EntityId): TileIndex;
  /** The foes on their feet with `within` steps or fewer to one of the alert's doors, when none of `waited` is as near (19 § Hearth alert retreat, A foe at the door); null: none. */
  foesNearDoor(id: EntityId, waited: ReadonlySet<TileIndex>, within: number): FoesAtDoor | null;
  /** The tiles of the built hatches set to `lock_on_alert`, locked or not, ascending (14 § Doors and hatches). */
  alertHatches(): readonly TileIndex[];
  /** The built hearth's 5×5 comfort light; it does not set crop light. */
    hearthLightAt(i: TileIndex): boolean;
    /** Crop light before glowstone lamps add comfort illumination. */
    cropLitAt(i: TileIndex): boolean;
    lampCoveredAt(i: TileIndex): boolean;
    /**
     * `buildings.beetleLitAt(i)`: a cardinal neighbour on the tile's level holds a built cage building
     * whose occupant's species has the flag `glows` (14 § Cages, the beetle jar). Crop light only.
     */
    beetleLitAt(i: TileIndex): boolean;
    /**
     * The tile is in comfort light: the built hearth's square, a built lamp's 3×3, a burning candle
     * stand's or a built lantern's 3×3 (not crop light; 13's cellars, 10's meals and 18's spotting read it).
     */
    comfortLightAt(i: TileIndex): boolean;
    /** The tile is lit only by stands burning tallow candles: no `lit` flag, hearth, lamp, lantern or beeswax stand (14 § Candle stands and lanterns). */
    tallowSmokeAt(i: TileIndex): boolean;
    /** 14 § The pyre: the degrees that a hearth's square, or a pyre on fire nearby, adds to a tile (05 reads it). */
    warmthAt(i: TileIndex): number;
    /** A built pyre: what lies on it, whether it burns, and who has watched; undefined for anything else. */
    pyre(id: EntityId): PyreView | undefined;
    /** The pyres on fire, ascending. */
    pyresBurning(): readonly EntityId[];
    /** The tick a great pyre was last lit, or -1. */
    lastGreatPyre(): number;
    /** Whether a pyre on these tiles would set fire to a tree or a wooden wall beside it. */
    pyreCatches(footprint: readonly TileIndex[]): boolean;
    /** The buildings of a wood that shines, which light as lanterns do (14 § Candle stands and lanterns). */
    glowing(): EntityId[];
    /** A candle stand's candles held, the burning one's material and its days left; undefined for anything else. */
    standCandles(id: EntityId): StandView | undefined;
  /** The living patient or walking/sleeping dwarf holding a built bed, or 0. */
  bedHolder(bedId: EntityId): EntityId;
  /** Unassigned built beds with no hold by another dwarf. */
  freeBeds(forDwarf?: EntityId): EntityId[];
  /** Chairs adjacent to a table. */
  diningSeats(): EntityId[];
  /** The hearth, or 0. */
  hearth(): EntityId;
  /** 14 § Carry the hearth: the new hearth, built and cold, that waits for the embers of the old one; 0 for none. */
  coldHearth(): EntityId;
  /** 14 § Carry the hearth: why no hearth may be placed (at `origin`, or anywhere), or null. */
  hearthRefusal(origin?: TileIndex): string | null;
  /** A building's contribution to wealth when built (`materialValue + valueBonus`). */
  value(id: EntityId): number;
  /** `buildings.wants(id)`: each want of a built building with its count held and on its way (14 § Building wants); [] for none. */
  wants(id: EntityId): WantView[];
  /** The items a building holds (`Building.held`), living ones only. */
  held(id: EntityId): EntityId[];
  /** `buildings.seatHasMug(chairId)`: a table beside the chair holds a mug for it (14 § Mugs at the table). */
  seatHasMug(chairId: EntityId): boolean;
  /** Built buildings whose type has wants, ascending id. */
  withWants(): EntityId[];
  /** `buildings.restPercent(id)`: the percent a built `sleep` building rests at (125 made up), 0 for anything else (14 § Beds). */
  restPercent(id: EntityId): number;
  /** `buildings.bedding(id)`: `none`, `soft` or `feather` (14 § Beds). */
  bedding(id: EntityId): Bedding;
  /** The wants 13 hauls to a built building that holds items, as item types and counts (13 § Buildings that want items); [] for none. */
  holderWants(id: EntityId): HolderWantView[];
  /** Every row of `items.md` § Drying, in table order (14 § The drying rack). */
  dryingRows(): readonly DryingRow[];
  /** The drying rows a rack takes (its `SetRackDrying` setting; every row by default); [] for anything else. */
  rackDrying(id: EntityId): string[];
  /** The drying rows a rack may take: those it is the holder of (a drying rack's, a nitre bed's), in table order. */
  rackRows(id: EntityId): readonly DryingRow[];
  /** A rack's held items with their drying row, days and days left (14 § The drying rack). */
  rackItems(id: EntityId): RackItemView[];
  /**
   * 18 § Siege breakers (T-822): a breaker's work at a door, built wall or fortification so far and
   * the work it needs in all, in strikes without a ram (a ram's strike counts `RAM_STRIKES`, T-841);
   * null for a building no breaker breaks.
   */
  breakProgress(id: EntityId): { done: number; need: number } | null;
  /** § Zones, A room in one order: the rooms planned and not cut yet, ascending id (their lowest tile). */
  roomPlans(): readonly RoomPlanView[];
  /** The room plan a tile belongs to (its room, its way in or a piece of it), or undefined. */
  roomPlanAt(tile: TileIndex): RoomPlanView | undefined;
}

export interface RoomPlanView extends Readonly<RoomPlan> {
  /** Its marked tiles that still wait to be dug. */
  readonly waiting: number;
}

/** The four cardinal steps on a level. */
const CARDINALS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function makeReader(zones: ZoneStore, buildings: BuildingStore, rooms: RoomStore,
  burial: Pick<BurialStore, 'eligible' | 'memorialDead' | 'memorialSoon' | 'memorialWanted' | 'memorialFree' | 'slabCut' | 'isRemains' | 'remainsOrdered' | 'bodyBurial' | 'deadOf' | 'dead'> | null = null,
  /** The items on their way to a building that holds items (13's hauls to it). */
  coming: (id: EntityId) => readonly EntityId[] = () => [],
  racks: RackStore | null = null,
  candles: CandleStore | null = null,
  tombs: TombKeeper | null = null,
  breaking: ((id: EntityId) => { done: number; need: number } | null) | null = null,
  remembered: RememberedStore | null = null,
  /** The state a mechanism's last signal still on its way will give it. */
  signal: (id: EntityId) => boolean | undefined = () => undefined,
  pyres: PyreStore | null = null,
  plans: RoomPlans | null = null): BuildingsReader {
  const planView = (plan: RoomPlan): RoomPlanView => ({ ...plan, waiting: plans?.waiting(plan) ?? 0 });
  let wantsCache: { revision: number; ids: EntityId[] } | null = null;
  const view = (id: EntityId): ZoneView | undefined => {
    const z = zones.zone(id);
    if (z === undefined) return undefined;
    return { id, type: zones.typeIdOf(id), tiles: z.tiles.slice(), settings: { ...z.settings }, number: z.number ?? 0 };
  };
  return {
    roomPlans: () => (plans?.list ?? []).map(planView),
    roomPlanAt: (tile) => {
      const plan = plans?.at(tile);
      return plan === undefined ? undefined : planView(plan);
    },
    zoneAt: (i) => zones.zoneAt.get(i) ?? 0,
    zonesAt: (i) => zones.zonesAt(i),
    zone: view,
    zonesOfType: (type) => zones.all().filter((id) => zones.typeIdOf(id) === type),
    zoneSetting: (id, key) => zones.zone(id)?.settings[key],
    zoneTileQualifies: (type, i) => {
      const t = zones.typeOf(type);
      return t !== 0 && zones.qualifies(t, i);
    },
    at: (i) => zones.host.map.buildingAtTile(i),
    get: (id) => {
      const b = buildings.get(id);
      if (b === undefined) return undefined;
      return {
        ...b,
        footprint: b.footprint.slice(),
        linkedIds: b.linkedIds.slice(),
        settings: { ...b.settings },
        id,
        typeId: buildings.typeIdOf(id),
      };
    },
    byType: (type) => buildings.byType(type),
    byTag: (tag) => buildings.byTag(tag),
    blocksMovementAt: (i, cls, faction, mover) => buildings.blocksMovementAt(i, cls, faction, mover),
    blocksFluidAt: (i) => buildings.blocksFluidAt(i),
    blocksFallAt: (i) => buildings.lockedHatchAt(i),
    doorAt: (i) => buildings.doorAt(i),
    lockedHatchAt: (i) => buildings.lockedHatchAt(i),
    blocksSightAt: (i) => buildings.blocksSightAt(i),
    doorOpen: (id) => {
      const b = buildings.get(id);
      return b !== undefined && b.state === 'built' && !buildings.doorLocked(b) && b.footprint.some((t) => buildings.host.creaturesAt(t).length > 0);
    },
    mechanismState: (id) => {
      const b = buildings.get(id);
      if (b === undefined) return '';
      const tags = buildings.row(b.type).tags;
      if (tags.includes('door')) return buildings.doorLocked(b) ? 'locked' : b.mode;
      if (tags.includes('hatch')) return buildings.hatchLocked(b) ? 'locked' : b.mode;
      if (tags.includes('floodgate')) return b.toggled ? 'open' : 'closed';
      if (tags.includes('bridge')) return b.toggled ? 'raised' : 'lowered';
      if (tags.includes('lever')) return b.toggled ? 'on' : 'off';
      return '';
    },
    leverTurn: (id) => {
      const b = buildings.get(id);
      return b === undefined ? null : buildings.leverTurn(b, signal);
    },
    depots: () => buildings.depots.slice(),
    wells: () => buildings.all().filter((id) => (buildings.get(id) as Building).state === 'built' && buildings.row((buildings.get(id) as Building).type).tags.includes('well')),
    wellWorking: (id) => buildings.wellWorking(id),
    freeCoffins: () => buildings.coffins.filter((id) => ((buildings.get(id)?.settings['occupantId'] as number | undefined) ?? 0) === 0),
    memorialEligible: (id) => burial?.eligible(id) ?? false,
    memorialDead: () => burial?.memorialDead() ?? [],
    memorialWanted: (id) => burial?.memorialWanted(id) ?? false,
    memorialSoon: () => burial?.memorialSoon() ?? [],
    deadName: (id) => burial?.dead.get(id)?.name ?? '',
    memorialFree: (id) => burial?.memorialFree(id) ?? false,
    slabCut: (id) => burial?.slabCut(id) ?? null,
    isRemains: (id) => burial?.isRemains(id) ?? false,
    deadOf: (id) => burial?.deadOf(id) ?? 0,
    walks: (id) => burial?.dead.get(id)?.walking === true,
    remainsOrdered: (id) => burial?.remainsOrdered(id) ?? null,
    bodyBurial: (id) => burial?.bodyBurial(id) ?? 'waiting',
    strangerIn: (id) => (buildings.get(id)?.settings['holds'] as StrangerHeld | undefined) ?? null,
    tombCoffins: (zoneId) => ({ ready: tombs?.ready(zoneId) ?? 0, wanted: tombs?.wanted(zoneId) ?? 0 }),
    tombShortfalls: () => tombs?.shortfalls() ?? [],
    tombFull: (zoneId) => tombs?.full(zoneId) ?? false,
    hallDead: () => Array.from(burial?.dead.values() ?? []).sort((a, b) => a.id - b.id).map(({ id, name, corpseId, buried, walking }) => {
      const grave = remembered?.entries.find((r) => r.dwarfId === id);
      const died = grave?.facts?.tick ?? remembered?.deaths.get(id)?.tick;
      return { id, name, corpseId: walking === true ? 0 : corpseId, buried, graveId: grave?.buildingId ?? 0, ...(died === undefined ? {} : { died }) };
    }),
    remembered: () => remembered?.entries.slice() ?? [],
    restingIn: (zoneId) => remembered?.restingIn(zoneId) ?? [],
    deadIn: (zoneId) => remembered?.deadIn(zoneId) ?? 0,
    ancestorTier: () => remembered?.ancestorTier() ?? null,
    cageOccupant: (id) => (buildings.get(id)?.settings['occupantId'] as number | undefined) ?? 0,
    pledgedCages: () => buildings.pledgedCages(),
    unreadyInputs: () => buildings.unreadyInputs(),
    holderTile: (id) => buildings.holderTile(id),
    wagon: () => buildings.byType('wagon')[0] ?? 0,
    ghost: (typeId, origin, orientation, width, height, planned, material) => buildings.ghost(typeId, origin, orientation, width, height, planned, material),
    types: () => buildings.rowsList(),
    inputTypes: (match) => buildings.typesOf(match),
    room: (zoneId) => {
      const r = rooms.room(zoneId);
      return r === undefined ? undefined : { ...r };
    },
    roomScore: (zoneId) => {
      const z = zones.zone(zoneId);
      if (z === undefined || !rooms.isRoomType(zones.typeIdOf(zoneId))) return undefined;
      return rooms.score(z.tiles, zones.typeIdOf(zoneId));
    },
    roomDiagnostics: (zoneId) => {
      const z = zones.zone(zoneId);
      if (z === undefined || !rooms.isRoomType(zones.typeIdOf(zoneId))) return undefined;
      return rooms.diagnostics(z.tiles, zones.typeIdOf(zoneId));
    },
    roomGrowth: (zoneId) => {
      const z = zones.zone(zoneId);
      if (z === undefined || !rooms.isRoomType(zones.typeIdOf(zoneId))) return undefined;
      return rooms.growth(z.tiles, zones.typeIdOf(zoneId));
    },
    bedroomOf: (dwarfId) => rooms.bedroomOf(dwarfId),
    ownerOf: (zoneId) => rooms.room(zoneId)?.ownerId ?? 0,
    hearthHallTier: () => rooms.hearthHallTier(),
    hearthHallZone: () => rooms.hearthHallZone(),
    hearthHallTiles: () => rooms.hearthHallTiles(),
    alertLayers: () => buildings.alertLayers(),
    lockedWay: (from) => buildings.lockedWay(from),
    withinDoor: (id, tile) => buildings.withinDoor(id, tile),
    innerTile: (id) => buildings.innerTile(id),
    foesNearDoor: (id, waited, within) => buildings.foesNearDoor(id, waited, within),
    alertHatches: () => buildings.alertHatches(),
      hearthLightAt: (i) => rooms.hearthLightAt(i),
      cropLitAt: (i) => buildings.lampLight.get(i)?.baseLit ?? buildings.host.map.hasFlag(i, TileFlag.Lit),
      lampCoveredAt: (i) => buildings.lampLight.has(i),
      beetleLitAt: (i) => {
        const map = buildings.host.map;
        if (!map.validIndex(i)) return false;
        const x = map.xOf(i), y = map.yOf(i), z = map.zOf(i);
        for (const [dx, dy] of CARDINALS) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
          const id = map.buildingAtTile(map.index(nx, ny, z));
          if (id === 0) continue;
          const b = buildings.get(id);
          if (b === undefined || b.state !== 'built' || !buildings.row(b.type).tags.includes('cage')) continue;
          const occupant = (b.settings['occupantId'] as number | undefined) ?? 0;
          if (occupant === 0 || !buildings.host.entities.alive(occupant)) continue;
          const species = buildings.host.entities.get(occupant, C.Creature)?.species;
          if (species === undefined) continue;
          const row = buildings.host.registry.table<{ id: string; flags?: { glows?: boolean } }>('creatures').byIndex(species);
          if (row?.flags?.glows === true) return true;
        }
        return false;
      },
      comfortLightAt: (i) => rooms.hearthLightAt(i) || buildings.lampLight.has(i) || (candles !== null && candles.at(i) !== 0) || (pyres?.lightsAt(i) ?? false),
      tallowSmokeAt: (i) => candles !== null && candles.at(i) === TALLOW && !buildings.host.map.hasFlag(i, TileFlag.Lit)
        && !rooms.hearthLightAt(i) && !buildings.lampLight.has(i),
      warmthAt: (i) => (rooms.hearthLightAt(i) ? HEARTH_WARMTH_C : pyres?.warmthAt(i) ?? 0),
      pyre: (id) => pyres?.view(id),
      pyresBurning: () => pyres?.burning() ?? [],
      lastGreatPyre: () => pyres?.lastGreat() ?? -1,
      pyreCatches: (footprint) => pyres?.catches(footprint) ?? false,
      glowing: () => (candles === null ? [] : buildings.all().filter((id) => candles.glows(buildings.get(id) as Building))),
      standCandles: (id) => candles?.view(id),
    bedHolder: (id) => rooms.bedHolder(id),
    freeBeds: (id) => rooms.freeBeds(id),
    diningSeats: () => rooms.seatsAmong(buildings.all().filter((id) => buildings.get(id)?.state === 'built')),
    hearth: () => buildings.hearthId,
    coldHearth: () => buildings.coldHearth(),
    hearthRefusal: (origin) => buildings.hearthRefusal(origin),
    value: (id) => {
      const b = buildings.get(id);
      return b === undefined ? 0 : buildings.wealthOf(b);
    },
    wants: (id) => {
      const on = coming(id);
      return buildings.wants(id, (match) => on.filter((it) => buildings.answers(it, match)).length);
    },
    seatHasMug: (id) => buildings.seatHasMug(id),
    held: (id) => {
      const b = buildings.get(id);
      return b === undefined ? [] : buildings.heldOf(b);
    },
    withWants: () => {
      const revision = buildings.host.entities.revision(C.Building);
      if (wantsCache === null || wantsCache.revision !== revision) {
        wantsCache = { revision, ids: buildings.all().filter((id) => {
          const b = buildings.get(id) as Building;
          return b.state === 'built' && (buildings.row(b.type).wants?.length ?? 0) > 0;
        }).sort((a, b) => a - b) };
      }
      return wantsCache.ids.slice();
    },
    restPercent: (id) => buildings.restPercent(id),
    bedding: (id) => buildings.bedding(id),
    holderWants: (id) => {
      const b = buildings.get(id);
      if (b === undefined || b.state !== 'built') return [];
      if (racks !== null && racks.isRack(b)) return racks.wants(id);
      if (pyres?.isPyre(b) === true) return pyres.wants(id);
      // A want counts units: a stack of candles brought to a stand is that many candles (a bed's bedding is one).
      return (buildings.row(b.type).wants ?? []).map((w) => {
        const types = buildings.typesOf(w.match);
        const leave = buildings.row(b.type).id === CANDLE_STAND ? candles?.ordersNeed(types) ?? 0 : 0;
        return { types, count: buildings.wantCount(b, w), units: true, ...(leave > 0 ? { leave } : {}) };
      });
    },
    dryingRows: () => racks?.rows() ?? [],
    rackDrying: (id) => {
      const b = buildings.get(id);
      return racks === null || !racks.isRack(b) ? [] : racks.enabled(b).map((r) => r.id);
    },
    rackItems: (id) => racks?.view(id) ?? [],
    rackRows: (id) => {
      const b = buildings.get(id);
      return racks === null || !racks.isRack(b) ? [] : racks.rowsOf(b);
    },
    breakProgress: (id) => breaking?.(id) ?? null,
  };
}
