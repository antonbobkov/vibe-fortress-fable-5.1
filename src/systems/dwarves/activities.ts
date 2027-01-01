/** `10-dwarves.md` §§ Eating and drinking, Sleeping, Social, comfort, joy;
 * `algorithms/creature-brains.md` § startNeed. Plans are saved by 10. */
import { isBodiless } from '@core/species-flags';
import { C, type Brain, type Needs } from '@core/components';
import { crowdTicks } from '@core/crowding';
import { ATTRIBUTE_BASELINE, CHUNK_SIZE, FLUID_WADE_LEVEL, NEED_MAX, TICKS_PER_HOUR } from '@core/constants';
import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { FREEZE_C } from '@systems/fluids/constants';
import type { ItemFilter, ItemsReader, SearchOptions } from '@systems/items';
import { isAvailable } from '@systems/items/counts';
import { Z_DISTANCE_WEIGHT } from '@systems/jobs/constants';
import type { MaterialsReader } from '@systems/materials';
import { CACTUS_THIRST_RELIEF, DINING_SEARCH_RADIUS, ECSTATIC_SOCIAL_BONUS, FINE_MEAL_JOY, THANE_SOCIAL_BONUS, DRINK_SEARCH_LEVELS, DRINK_SEARCH_RADIUS, DRINK_TICKS, EAT_TICKS, HEARTH_VISIT_TICKS, LEISURE_MARK, LEISURE_RETRY_TICKS, NAMES_RADIUS, NEED_PATH_CANDIDATES, NEED_PATH_NODE_LIMIT, NEED_RETRY_TICKS, FLOOR_REST_PERCENT, GRAVE_VISIT_TICKS, SIT_TICKS, SLEEP_HOURS, SOCIAL_WAIT_TICKS, TALK_CHECK_TICKS, TALK_TICKS, THREAT_RADIUS, TIPSY_TICKS, WAGON_STAND_RADIUS } from './constants';
import { foeGroundOf, partyAbout, WayRoundFoe } from './foe-ground';
import { CRITICAL, WANT, type NeedName } from './needs';
import type { ShelterArea } from './shelter';
import type { ActivityPlan } from './state';
import { talkedTogether } from './ties';
import { TileMarks } from './tile-marks';
import type { EntityStore } from '@core/entities';

/** The season's index. */
const WINTER = 3;

interface SeatTarget { tile: TileIndex; tier: number }
interface ActivityTargets {
  revision: string;
  hall: TileIndex[];
  /** Membership only; never iterated. */
  hallSet: Set<TileIndex>;
  social: TileIndex[];
  wells: EntityId[];
  dining: SeatTarget[];
  comfort: SeatTarget[];
  /** The tiles of built seats. Membership only; never iterated. */
  seats: Set<TileIndex>;
}
const targetCache = new WeakMap<EntityStore, ActivityTargets>();

/** Only static choices are cached; reachability, distance and occupancy stay live per dwarf. */
function activityTargets(ctx: TickContext): ActivityTargets {
  const entities = ctx.world.entities;
  const revision = [C.Building, C.Room, C.Zone].map((type) => entities.revision(type)).join(':');
  const cached = targetCache.get(entities);
  if (cached?.revision === revision) return cached;
  const b = buildings(ctx);
  const hall = b?.hearthHallTiles() ?? [];
  const targets = (ids: readonly EntityId[]): SeatTarget[] => ids.flatMap((id) => {
    const view = b?.get(id);
    return view?.state === 'built' ? [{ tile: view.origin, tier: roomTier(ctx, view.origin) }] : [];
  });
  const value = { revision, hall, hallSet: new Set(hall),
    social: [...hall, ...(b?.zonesOfType('meeting_area') ?? []).flatMap((id) => b?.zone(id)?.tiles ?? [])],
    wells: b?.wells() ?? [],
    dining: targets(b?.diningSeats() ?? []), comfort: targets(b?.byTag('sit') ?? []), seats: new Set(targets(b?.byTag('sit') ?? []).map((s) => s.tile)) };
  targetCache.set(entities, value);
  return value;
}

/** 10 § Eating and drinking, Feasts: the feast's item type and its category leaf (13 § Category tree). */
const FEAST = 'feast';
const FEAST_CATEGORY = 'food/meal/feast';
/** `10` § The midwinter feast: the good meals by type, which are kept for a feast that is called, and the plain one. */
const GOOD_MEAL_TYPES: readonly string[] = ['fine_meal', 'lavish_meal', FEAST];
/** `15` § Tiers and effects: the Ecstatic tier (`morale/mood.ts` `tierOf`). */
const ECSTATIC_TIER = 4;
/** `10` § Needs, joy: the meals of these types are fine meals at any quality (T-1404). */
const FINE_MEAL_CATEGORIES: readonly string[] = ['food/meal/fine', 'food/meal/lavish', FEAST_CATEGORY];
/** `10` § Needs, joy: a meal of this quality (fine, `core/types`) or better is a fine meal (T-1404). */
const FINE_MEAL_QUALITY = 2;

const clamp = (n: number): number => Math.max(0, Math.min(NEED_MAX, n));

/** `15` § Tiers and effects: the Unhappy tier; it and Miserable (below it) seek the hearth hall sooner. */
const UNHAPPY_TIER = 1;

/**
 * The level of social, comfort or joy at which a dwarf takes a hall errand before work (`10` §
 * Social, comfort, joy): `LEISURE_MARK`, or for an Unhappy or Miserable dwarf the need's own want
 * threshold, so an unhappy dwarf idles at the hearth sooner (`15` § Tiers and effects, T-1402).
 */
export function leisureMark(ctx: TickContext, id: EntityId, need: NeedName): number {
  return tierOf(ctx, id) <= UNHAPPY_TIER ? WANT[need] : LEISURE_MARK;
}

/** A dwarf's tier of happiness (`15` § Tiers and effects), Content without 15. */
function tierOf(ctx: TickContext, id: EntityId): number {
  return ctx.readers.has('15') ? ctx.readers.of<{ tier(id: EntityId): number }>('15').tier(id) : UNHAPPY_TIER + 1;
}

/** Whether a dwarf is Miserable, the lowest tier: one far from the hall then climbs home for company, comfort and joy after all (T-1808). */
export function isMiserable(ctx: TickContext, id: EntityId): boolean {
  return tierOf(ctx, id) < UNHAPPY_TIER;
}

function tile(ctx: TickContext, id: EntityId): TileIndex {
  return ctx.world.services.movement?.tileOf(id) ?? -1;
}

/** What the searches read of the world, outside a tick too. */
type Ground = Pick<TickContext, 'world' | 'readers'>;

function reachable(ctx: Ground, from: TileIndex, tile: TileIndex): boolean {
  if (from < 0 || tile < 0) return false;
  return ctx.readers.pathing.passable(tile, 'walker') && ctx.readers.pathing.reachable(from, tile, 'walker') &&
    !(ctx.readers.has('11') && ctx.readers.of<{ shutOff(from: TileIndex, to: TileIndex): boolean }>('11').shutOff(from, tile));
}

function distance(ctx: Ground, a: TileIndex, b: TileIndex): number {
  const m = ctx.world.map;
  if (!m.validIndex(a) || !m.validIndex(b)) return Number.POSITIVE_INFINITY;
  return Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b))) + Math.abs(m.zOf(a) - m.zOf(b)) * 4;
}

function buildings(ctx: TickContext): BuildingsReader | null {
  return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
}

function items(ctx: TickContext): ItemsReader | null {
  return ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
}

/**
 * § Eating and drinking, *Leftovers first*: of the food lying loose in one workshop, a dwarf that would take some takes a
 * stale one of its category (the lowest id), so that a kitchen's leftovers are eaten before they rot; else what it chose.
 */
function leftover(ctx: TickContext, its: ItemsReader, item: EntityId, target: TileIndex): EntityId {
  const chosen = its.get(item);
  const br = buildings(ctx);
  if (chosen === undefined || chosen.rotStage !== 0 || chosen.containerId !== 0 || br === null) return item;
  const at = br.at(target);
  if (at === 0 || !ctx.world.entities.has(at, C.Workshop)) return item;
  const category = its.categoryOf(chosen.type);
  const stale = (br.get(at)?.footprint ?? []).filter((t) => t !== target).concat(target).flatMap((t) => its.at(t)).filter((id) => {
    const it = its.get(id);
    return it !== undefined && it.rotStage === 1 && it.containerId === 0 && isAvailable(it.flags, it.occupantId, it.carriedBy)
      && its.def(it.type)?.edible === true && its.categoryOf(it.type) === category;
  });
  return stale.length === 0 ? item : Math.min(...stale);
}

function roomTier(ctx: TickContext, at: TileIndex): number {
  const b = buildings(ctx);
  if (b === null) return 0;
  let tier = 0;
  for (const zone of b.zonesAt(at)) tier = Math.max(tier, b.room(zone)?.tier ?? 0);
  return tier;
}

function nearest(ctx: Ground, from: TileIndex, choices: readonly TileIndex[]): TileIndex {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const to of choices) {
    if (to < 0) continue;
    const d = distance(ctx, from, to);
    if (d < bestDistance || (d === bestDistance && (best < 0 || to < best))) {
      best = to;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * 10 § Eating and drinking: of `choices`, ranked as the straight-line search ranks them, the index of the
 * one the dwarf reaches from `from` in the fewest legal steps: breadth first over the walker graph with
 * the dwarf's faction, within `NEED_PATH_NODE_LIMIT` tiles. Ties, and a search that reaches none of them,
 * go by that ranking (0).
 */
export function nearestByPath(ctx: Pick<TickContext, 'world' | 'readers'>, id: EntityId, from: TileIndex, choices: readonly TileIndex[]): number {
  if (choices.length <= 1 || from < 0) return 0;
  const wanted = new Map<TileIndex, number>();
  for (let k = choices.length - 1; k >= 0; k -= 1) if ((choices[k] as TileIndex) >= 0) wanted.set(choices[k] as TileIndex, k);
  const mover = { faction: ctx.world.entities.get(id, C.Creature)?.faction };
  // T-1395: the steps of `pathing.edges`, in its order, with each tile's answers asked once a search.
  const steps = ctx.readers.pathing.searchEdges('walker', mover);
  const seen = pathSeen;
  seen.clear(ctx.world.map.tileCount);
  seen.add(from);
  let frontier: TileIndex[] = [from];
  let next: TileIndex[] = [];
  let full = false;
  const visit = (to: TileIndex): void => {
    if (full || seen.has(to)) return;
    if (seen.size >= NEED_PATH_NODE_LIMIT) { full = true; return; }
    seen.add(to);
    next.push(to);
  };
  while (frontier.length > 0) {
    let best = -1;
    for (const at of frontier) {
      const k = wanted.get(at);
      if (k !== undefined && (best < 0 || k < best)) best = k;
    }
    if (best >= 0) return best;
    next = [];
    for (const at of frontier) {
      steps(at, visit);
      if (full) return 0;
    }
    frontier = next;
  }
  return 0;
}

/** {@link nearestByPath}'s tiles seen. */
const pathSeen = new TileMarks();

/**
 * `10` § Behavior selection, step 9, and § Social, comfort, joy: where a dwarf stands in the hearth hall
 * without a seat. It keeps the hall tile it stands on (no building on it) while no other creature stands
 * there, a dwarf of a higher id excepted; otherwise it takes the reachable hall tile with no building on it
 * that has the fewest creatures on it or heading to it, ties by the nearest to the hearth (to the dwarf
 * without one in the hall), then the lowest index, and only if that is fewer than it has. So the dwarves
 * who come in by one way gather round the hearth, each on a tile of its own, instead of all standing on
 * the hall's first tile. -1 without a hall tile to stand on.
 */
export function hallStand(ctx: Pick<TickContext, 'world' | 'readers'>, id: EntityId, allowed: (tile: TileIndex) => boolean = () => true): TileIndex {
  const movement = ctx.world.services.movement ?? null;
  const from = movement?.tileOf(id) ?? -1;
  if (movement === null || from < 0 || !ctx.readers.has('14')) return -1;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const hallTiles = buildings.hearthHallTiles();
  const hall = hallTiles.filter((tile) => buildings.at(tile) === 0 && allowed(tile) &&
    ctx.readers.pathing.passable(tile, 'walker') && ctx.readers.pathing.reachable(from, tile, 'walker'));
  const hearthView = buildings.get(buildings.hearth());
  const hearth = hearthView?.state === 'built' && hallTiles.includes(hearthView.origin) ? hearthView.origin : from;
  return standAmong(ctx, id, from, hall, hearth);
}

/**
 * `10` § Behavior selection, step 9: where an idle dwarf stands when the wagon is its idle goal (no
 * hearth hall it can reach, and the wagon not given up for the cold). The tiles round the wagon on its
 * level, within `WAGON_STAND_RADIUS` of its tile (horizontal Chebyshev distance), with no building on
 * them (the wagon's own footprint is one) that the dwarf can reach and stand on, chosen as a hall stand
 * is with the wagon's tile in the hearth's place: so the party waits round the wagon, each on a tile of
 * its own, instead of all standing inside it on its centre tile. -1 without such a tile.
 */
export function wagonStand(ctx: Pick<TickContext, 'world' | 'readers'>, id: EntityId, wagon: TileIndex): TileIndex {
  const movement = ctx.world.services.movement ?? null;
  const from = movement?.tileOf(id) ?? -1;
  const map = ctx.world.map;
  if (movement === null || from < 0 || wagon < 0 || !map.validIndex(wagon) || !ctx.readers.has('14')) return -1;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const wx = map.xOf(wagon);
  const wy = map.yOf(wagon);
  const wz = map.zOf(wagon);
  const tiles: TileIndex[] = [];
  for (let y = wy - WAGON_STAND_RADIUS; y <= wy + WAGON_STAND_RADIUS; y += 1) {
    for (let x = wx - WAGON_STAND_RADIUS; x <= wx + WAGON_STAND_RADIUS; x += 1) {
      if (!map.inBounds(x, y, wz)) continue;
      const tile = map.index(x, y, wz);
      if (buildings.at(tile) === 0 && ctx.readers.pathing.passable(tile, 'walker') && ctx.readers.pathing.reachable(from, tile, 'walker')) tiles.push(tile);
    }
  }
  return standAmong(ctx, id, from, tiles, wagon);
}

/**
 * The stand rule of `hallStand` and `wagonStand` over `area` (the tiles the dwarf may stand on, each
 * with no building on it, reachable), ties by the nearest to `centre`. -1 when `area` is empty.
 */
function standAmong(ctx: Pick<TickContext, 'world' | 'readers'>, id: EntityId, from: TileIndex, area: readonly TileIndex[], centre: TileIndex): TileIndex {
  const movement = ctx.world.services.movement ?? null;
  if (movement === null || area.length === 0) return -1;
  const map = ctx.world.map;
  const entities = ctx.world.entities;
  // Where a creature is going: an idle dwarf or one on an errand by its brain's goal (its walk may not have
  // started, and a walk it left for a nearer goal stays recorded), any other by its walk.
  const goalOf = (other: EntityId): TileIndex => {
    const brain = entities.get(other, C.Brain);
    return brain?.behavior === 'idle' || brain?.behavior === 'need' ? brain.targetTile : movement.walkTarget(other);
  };
  const standing = (other: EntityId): boolean => goalOf(other) < 0 || goalOf(other) === movement.tileOf(other);
  const creaturesOn = (tile: TileIndex): EntityId[] => ctx.readers.entities.at(tile).filter((other) => other !== id && entities.kind(other) === 'creature' && !isBodiless(entities, other));
  const inArea = new Set(area);
  if (inArea.has(from) && !creaturesOn(from).some((other) => standing(other) && !(entities.has(other, C.Brain) && other > id))) return from;
  const headed = new Map<TileIndex, number>();
  for (const other of [...entities.with(C.Brain), ...entities.with(C.Tame)]) {
    const target = other === id ? -1 : goalOf(other);
    if (target >= 0 && target !== movement.tileOf(other)) headed.set(target, (headed.get(target) ?? 0) + 1);
  }
  const count = (tile: TileIndex): number => creaturesOn(tile).length + (headed.get(tile) ?? 0);
  const far = (tile: TileIndex): number => Math.max(Math.abs(map.xOf(centre) - map.xOf(tile)), Math.abs(map.yOf(centre) - map.yOf(tile)));
  let best: TileIndex = -1;
  let bestCount = Infinity;
  let bestFar = Infinity;
  for (const tile of area) {
    if (tile === from) continue;
    const n = count(tile);
    const f = far(tile);
    if (n < bestCount || (n === bestCount && (f < bestFar || (f === bestFar && tile < best)))) {
      best = tile;
      bestCount = n;
      bestFar = f;
    }
  }
  if (!inArea.has(from)) return best;
  return best >= 0 && bestCount < count(from) ? best : from;
}

function hallTile(ctx: TickContext, from: TileIndex, wagon: TileIndex, allowed: (tile: TileIndex) => boolean = () => true): TileIndex {
  const hall = activityTargets(ctx).hall.filter((t) => reachable(ctx, from, t) && allowed(t));
  if (hall.length > 0) return nearest(ctx, from, hall);
  return wagon >= 0 && reachable(ctx, from, wagon) && allowed(wagon) ? wagon : -1;
}

/**
 * `10` § Social, comfort, joy: where a social errand goes. The nearest social place within a talk's reach of one of
 * `company` (the tiles of the dwarves to talk to), else the nearest of all.
 */
function socialTile(ctx: TickContext, from: TileIndex, allowed: (tile: TileIndex) => boolean, company: readonly TileIndex[]): TileIndex {
  const places = activityTargets(ctx).social.filter((t) => reachable(ctx, from, t) && allowed(t));
  const together = places.filter((t) => company.some((c) => inTalkReach(ctx, t, c)));
  return nearest(ctx, from, together.length > 0 ? together : places);
}

/** Every food but the good meals, by type. */
function plainFoodTypes(ctx: TickContext): readonly number[] {
  const itemTypes = ctx.registry.table<{ id: string; category: string }>('items');
  return itemTypes.where('plain-food', (row) => row.category.startsWith('food/') && !GOOD_MEAL_TYPES.includes(row.id)).map((row) => itemTypes.index(row.id));
}

/**
 * `10` § Eating and drinking: the filter of a drinkable plant, `plant_food` of a material tagged
 * `drinkable` (cactus pulp); null when the content has none.
 */
function drinkablePlantFilter(ctx: TickContext): ItemFilter | null {
  const itemTypes = ctx.registry.table('items');
  if (!itemTypes.has('plant_food')) return null;
  const materials = ctx.registry.table<{ id: string; tags?: readonly string[] }>('materials');
  const ids = materials.where('tag:drinkable', (row) => row.tags?.includes('drinkable') === true).map((row) => materials.index(row.id));
  return ids.length === 0 ? null : { type: itemTypes.index('plant_food'), materialIds: ids };
}

function plan(need: NeedName, target: TileIndex, extra: Partial<ActivityPlan> = {}): ActivityPlan {
  return { need, phase: 'travel', itemId: 0, partner: 0, target, until: 0, ownBed: false, roomTier: 0,
    startedRest: 0, atTable: false, ...extra };
}

/**
 * A dining chair (`dining`) or a comfort seat. With `byPath` (the meal of a want-level hunger, carried
 * from where it was taken) the dining chair is the one in `DINING_SEARCH_RADIUS` the fewest legal steps
 * away (`nearestByPath`, ranked nearest first by straight-line distance).
 */
function seat(ctx: TickContext, from: TileIndex, dining: boolean, allowed: (tile: TileIndex) => boolean = () => true, byPath?: EntityId): { tile: TileIndex; tier: number } | null {
  const b = buildings(ctx);
  if (b === null) return null;
  const choices = dining ? activityTargets(ctx).dining : activityTargets(ctx).comfort;
  if (dining && byPath !== undefined) {
    const free: { tile: TileIndex; tier: number; d: number }[] = [];
    for (const { tile: to, tier } of choices) {
      if (!reachable(ctx, from, to) || !allowed(to)) continue;
      const d = distance(ctx, from, to);
      if (d > DINING_SEARCH_RADIUS) continue;
      if (ctx.readers.entities.at(to).some((occupant) => ctx.world.entities.has(occupant, C.Brain))) continue;
      free.push({ tile: to, tier, d });
    }
    if (free.length === 0) return null;
    free.sort((x, y) => x.d - y.d || x.tile - y.tile);
    const pick = free[nearestByPath(ctx, byPath, from, free.map((x) => x.tile))] as { tile: TileIndex; tier: number };
    return { tile: pick.tile, tier: pick.tier };
  }
  let chosen: { tile: TileIndex; tier: number } | null = null;
  let chosenDistance = Number.POSITIVE_INFINITY;
  for (const { tile: to, tier } of choices) {
    if (!reachable(ctx, from, to) || !allowed(to)) continue;
    const d = distance(ctx, from, to);
    if (dining && d > DINING_SEARCH_RADIUS) continue;
    if (!dining && tier < 2) continue;
    if (ctx.readers.entities.at(to).some((occupant) => ctx.world.entities.has(occupant, C.Brain))) continue;
    if (chosen === null || (!dining && tier > chosen.tier) || (tier === chosen.tier && (d < chosenDistance || (d === chosenDistance && to < chosen.tile)))) {
      chosen = { tile: to, tier }; chosenDistance = d;
    }
  }
  return chosen;
}

function bed(ctx: TickContext, id: EntityId, from: TileIndex, wagon: TileIndex, allowed: (tile: TileIndex) => boolean): ActivityPlan {
  // Rest at NEED_MAX is an involuntary pass-out at the current tile.
  if ((ctx.world.entities.get(id, C.Needs)?.rest ?? 0) >= NEED_MAX) return plan('rest', from);
  const b = buildings(ctx);
  const ownZone = b?.bedroomOf(id) ?? 0;
  if (b !== null && ownZone !== 0) {
    for (const bid of b.byTag('sleep')) {
      const v = b.get(bid);
      if (v?.state === 'built' && (b.bedHolder(bid) === 0 || b.bedHolder(bid) === id) &&
          v.footprint.some((t) => b.zonesAt(t).includes(ownZone))) {
        if (reachable(ctx, from, v.origin) && allowed(v.origin)) {
          return plan('rest', v.origin, { ownBed: true, roomTier: b.room(ownZone)?.tier ?? 0, itemId: bid });
        }
      }
    }
  }
  const free = b?.freeBeds(id) ?? [];
  const reachableFree = free.filter((x) => {
    const orig = b?.get(x)?.origin ?? -1;
    return reachable(ctx, from, orig) && allowed(orig);
  });
  const goal = b === null ? -1 : nearest(ctx, from, reachableFree.map((x) => b.get(x)?.origin ?? -1));
  if (goal >= 0) return plan('rest', goal, { roomTier: roomTier(ctx, goal), itemId: reachableFree.find((x) => b?.get(x)?.origin === goal) ?? 0 });
  const floor = hallTile(ctx, from, wagon, allowed);
  return plan('rest', floor >= 0 ? floor : from);
}

/** {@link water}'s stand tiles judged. */
const standsJudged = new TileMarks();

/**
 * The nearest stand tile beside drinkable water (10 § Eating and drinking): the least
 * (horizontal Chebyshev distance + vertical distance × `Z_DISTANCE_WEIGHT`, stand tile index)
 * over the water tiles within `DRINK_SEARCH_RADIUS` and `levels` levels up or down (`DRINK_SEARCH_LEVELS`,
 * or every level of the map for the wide search). The scan reads the fluid bytes of each row
 * directly, so a search with no water in reach costs one pass over the bytes (T-416); the
 * pruning only drops tiles strictly farther than the best found, so the choice is the same in any
 * scan order. `keeps`, when given, says which water tiles count. Exported for its unit test.
 *
 * T-1395: `searched`, the levels up or down a search from the same tile, with the same `allowed`, has
 * already found no stand on this tick; they are not read again. A stand is reachable when it shares the
 * dwarf's walker label and is passable (`22` § Connectivity labels): the label, the cheaper test, is
 * read first, and a dwarf on a tile with no label reaches no stand at all. A chunk none of whose
 * components the dwarf reaches (`pathing.chunkReaches`) holds no stand it reaches: a level whose stands
 * would all lie in such chunks is not read, nor the stands of a water tile in them (a lake it cannot
 * get to).
 */
export function water(ctx: Ground, from: TileIndex, allowed: (tile: TileIndex) => boolean, levels: number = DRINK_SEARCH_LEVELS, searched = -1, keeps?: (water: TileIndex) => boolean): TileIndex {
  const m = ctx.world.map;
  if (!m.validIndex(from)) return -1;
  const pathing = ctx.readers.pathing;
  if (!pathing.reachable(from, from, 'walker')) return -1;
  // T-1395: a stand's verdict and distance are its own, whichever water tile it is beside, so each
  // stand is judged once a search (a lake's tile is beside up to sixteen).
  const judged = standsJudged;
  judged.clear(m.tileCount);
  const fx = m.xOf(from);
  const fy = m.yOf(from);
  const fz = m.zOf(from);
  const fluid = m.fluid;
  // Four fluid bytes at a time: a word with no drinkable byte is four tiles passed over at once.
  const words = (fluid.byteOffset & 3) === 0 ? new Uint32Array(fluid.buffer, fluid.byteOffset, fluid.length >>> 2) : null;
  const UNDRINKABLE = FLUID_TYPE_BIT | FLUID_FROZEN_BIT;
  const x0 = Math.max(0, fx - DRINK_SEARCH_RADIUS);
  const x1 = Math.min(m.w - 1, fx + DRINK_SEARCH_RADIUS);
  // Whether some tile of a chunk is reachable from `from`: 0 not yet asked, 1 yes, 2 no.
  const chunkReach = new Uint8Array(m.chunkCount);
  const reaches = (cx: number, cy: number, z: number): boolean => {
    const c = m.chunkAt(cx, cy, z);
    if (chunkReach[c] === 0) chunkReach[c] = pathing.chunkReaches(from, c, 'walker') ? 1 : 2;
    return chunkReach[c] === 1;
  };
  // Whether a stand on these columns, rows and levels may be reachable.
  const mayReach = (xa: number, xb: number, ya: number, yb: number, za: number, zb: number): boolean => {
    for (let z = za; z <= Math.min(zb, m.d - 1); z += 1) {
      for (let cy = Math.floor(Math.max(0, ya) / CHUNK_SIZE); cy <= Math.floor(Math.min(m.h - 1, yb) / CHUNK_SIZE); cy += 1) {
        for (let cx = Math.floor(Math.max(0, xa) / CHUNK_SIZE); cx <= Math.floor(Math.min(m.w - 1, xb) / CHUNK_SIZE); cx += 1) {
          if (reaches(cx, cy, z)) return true;
        }
      }
    }
    return false;
  };

  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;

  // Search level by level outward: dz = 0, -1, +1, -2, +2, ..., -levels, +levels
  const dzSequence: number[] = [0];
  for (let step = 1; step <= levels; step += 1) {
    dzSequence.push(-step, step);
  }

  for (const dz of dzSequence) {
    // A water tile is drunk from its own level or from the bank one level above it, so its stand
    // tile may be one level nearer the dwarf than the water itself.
    const near = dz < 0 ? Math.abs(dz) - 1 : Math.abs(dz);
    if ((Math.abs(dz) - 1) * Z_DISTANCE_WEIGHT > bestDistance) break;
    if (Math.abs(dz) <= searched) continue;
    const z = fz + dz;
    if (z < 0 || z >= m.d) continue;
    // The stands of this level's water are on it and the level above, within a tile of the search's square.
    if (!mayReach(x0 - 1, x1 + 1, fy - DRINK_SEARCH_RADIUS - 1, fy + DRINK_SEARCH_RADIUS + 1, z, z + 1)) continue;

    // T-1161: the rows nearest the dwarf first (dy = 0, -1, +1, ...), and of each row only the tiles the best found so
    // far leaves in reach; a farther row or tile could only be dropped by the pruning below.
    for (let k = 0; k <= 2 * DRINK_SEARCH_RADIUS; k += 1) {
      const dy = (k & 1) === 0 ? k >> 1 : -((k + 1) >> 1);
      if (Math.abs(dy) - 1 + near * Z_DISTANCE_WEIGHT > bestDistance) break;
      const wy = fy + dy;
      if (wy < 0 || wy >= m.h) continue;
      const row = m.index(0, wy, z);
      const reach = bestDistance + 1 - near * Z_DISTANCE_WEIGHT;
      const lo = reach < DRINK_SEARCH_RADIUS ? Math.max(x0, fx - reach) : x0;
      const hi = reach < DRINK_SEARCH_RADIUS ? Math.min(x1, fx + reach) : x1;
      for (let wx = lo; wx <= hi; wx += 1) {
        const at = row + wx;
        if (words !== null && (at & 3) === 0 && wx + 3 <= hi) {
          // T-1395: four tiles none of which holds drinkable water (no level, or magma, or ice), in one test: a
          // byte's bit 0 after the shifts is whether it has a level, and whether it is magma or frozen.
          const word = words[at >>> 2] as number;
          if (((word | (word >>> 1) | (word >>> 2)) & ~((word >>> 3) | (word >>> 6)) & 0x01010101) === 0) { wx += 3; continue; }
        }
        const f = fluid[at] as number;
        // Drinkable: level at least 1, water (not magma), not frozen.
        if ((f & FLUID_LEVEL_MASK) === 0 || (f & UNDRINKABLE) !== 0) continue;
        const dx = wx - fx;
        // Every standing tile is at most one cell closer than its water tile. Keep equal
        // distances so the original lowest-tile tie remains eligible.
        if (Math.max(Math.abs(dx), Math.abs(dy)) - 1 + near * Z_DISTANCE_WEIGHT > bestDistance) continue;
        if (keeps !== undefined && !keeps(at)) continue;

        // The bank one level up reaches the water only through open air over it (as fishing's bank, 09).
        const over = z + 1 < m.d ? m.index(wx, wy, z + 1) : -1;
        const fromAbove = over >= 0 && m.kindAt(over) === TileKind.Open && m.fluidLevelAt(over) === 0;
        if (!mayReach(wx - 1, wx + 1, wy - 1, wy + 1, z, fromAbove ? z + 1 : z)) continue;
        for (let sz = z, top = fromAbove ? z + 1 : z; sz <= top; sz += 1) {
          for (let sy = wy - 1; sy <= wy + 1; sy += 1) {
            if (sy < 0 || sy >= m.h) continue;
            for (let sx = wx - 1; sx <= wx + 1; sx += 1) {
              if (sx < 0 || sx >= m.w) continue;
              if (sx === wx && sy === wy) continue;
              const sTile = m.index(sx, sy, sz);
              const d = Math.max(Math.abs(sx - fx), Math.abs(sy - fy)) + Math.abs(sz - fz) * Z_DISTANCE_WEIGHT;
              if (d > bestDistance || (d === bestDistance && best >= 0 && sTile >= best)) continue;
              if (!judged.add(sTile)) continue;
              // A dwarf does not stay in water it would leave (§ Behavior selection, step 1).
              if (m.fluidLevelAt(sTile) >= FLUID_WADE_LEVEL || !pathing.reachable(from, sTile, 'walker') ||
                !pathing.passable(sTile, 'walker') || !allowed(sTile)) continue;
              if (d < bestDistance || (d === bestDistance && (best < 0 || sTile < best))) {
                best = sTile;
                bestDistance = d;
              }
            }
          }
        }
      }
    }
  }

  return best;
}

/** A tile of an area, and a drinkable water tile it may be drunk from: beside it, or beside it one level down under open air (a bank). */
type WaterStand = readonly [stand: TileIndex, water: TileIndex];

/** Every {@link WaterStand} of an area, but for the tiles in water a dwarf would leave. */
export function waterStands(map: Ground['world']['map'], area: ReadonlySet<TileIndex>): WaterStand[] {
  const drinkable = (i: TileIndex): boolean => {
    const f = map.fluid[i] as number;
    return (f & FLUID_LEVEL_MASK) !== 0 && (f & (FLUID_TYPE_BIT | FLUID_FROZEN_BIT)) === 0;
  };
  const found: WaterStand[] = [];
  for (const t of area) {
    if (map.fluidLevelAt(t) >= FLUID_WADE_LEVEL) continue;
    const [tx, ty, z] = [map.xOf(t), map.yOf(t), map.zOf(t)];
    for (let y = Math.max(0, ty - 1); y <= Math.min(map.h - 1, ty + 1); y += 1) {
      for (let x = Math.max(0, tx - 1); x <= Math.min(map.w - 1, tx + 1); x += 1) {
        if (x === tx && y === ty) continue;
        const beside = map.index(x, y, z);
        if (drinkable(beside)) found.push([t, beside]);
        if (z > 0 && drinkable(map.below(beside)) && map.kindAt(beside) === TileKind.Open && map.fluidLevelAt(beside) === 0) found.push([t, map.below(beside)]);
      }
    }
  }
  return found;
}

/** What {@link water} finds where `allowed` takes none but tiles of the area these are the stands of: the nearest of them, without going over the map (T-1796). */
export function waterAmong(ctx: Ground, from: TileIndex, stands: readonly WaterStand[], allowed: (tile: TileIndex) => boolean, levels: number = DRINK_SEARCH_LEVELS, searched = -1): TileIndex {
  const m = ctx.world.map;
  const { pathing } = ctx.readers;
  if (stands.length === 0 || !m.validIndex(from) || !pathing.reachable(from, from, 'walker')) return -1;
  const [fx, fy, fz] = [m.xOf(from), m.yOf(from), m.zOf(from)];
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [t, w] of stands) {
    const dz = Math.abs(m.zOf(w) - fz);
    if (dz > levels || dz <= searched || Math.abs(m.xOf(w) - fx) > DRINK_SEARCH_RADIUS || Math.abs(m.yOf(w) - fy) > DRINK_SEARCH_RADIUS) continue;
    const d = Math.max(Math.abs(m.xOf(t) - fx), Math.abs(m.yOf(t) - fy)) + Math.abs(m.zOf(t) - fz) * Z_DISTANCE_WEIGHT;
    if (d > bestDistance || (d === bestDistance && t >= best)) continue;
    if (!pathing.reachable(from, t, 'walker') || !pathing.passable(t, 'walker') || !allowed(t)) continue;
    best = t;
    bestDistance = d;
  }
  return best;
}

/**
 * Where a dwarf standing on `from` would drink water (10 § Eating and drinking): the nearest tile it reaches
 * beside a working well, else a stand tile by drinkable water, near or however deep; -1 for none. Reads only:
 * 24's drink line asks it of a hall short of drink, at most once a game hour. `inWinter`: only water that the
 * winter leaves (`freezesInWinter`) counts, a well's too.
 */
export function drinkingWater(ctx: Ground, from: TileIndex, inWinter = false): TileIndex {
  if (from < 0) return -1;
  const map = ctx.world.map;
  const br = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const keeps = inWinter ? (tile: TileIndex): boolean => !freezesInWinter(ctx, tile) : undefined;
  const wells = (br?.wells() ?? []).filter((id) => br?.wellWorking(id) === true).map((id) => br?.get(id)?.origin ?? -1)
    .filter((well) => keeps === undefined || keeps(waterUnder(map, well))).map((well) => standBeside(ctx, from, well));
  const well = nearest(ctx, from, wells);
  if (well >= 0) return well;
  const near = water(ctx, from, () => true, DRINK_SEARCH_LEVELS, -1, keeps);
  return near >= 0 ? near : water(ctx, from, () => true, map.d, DRINK_SEARCH_LEVELS, keeps);
}

/** The first tile with a fluid under a well, or the well's own with none. */
function waterUnder(map: Ground['world']['map'], well: TileIndex): TileIndex {
  const level = map.w * map.h;
  for (let t = well - level; t >= 0; t -= level) if (map.fluidLevelAt(t) > 0) return t;
  return well;
}

/**
 * Whether the winter's frost takes the water of a tile (04 § Freezing and thawing): water under the open sky that is no
 * warm spring, where the coldest hour of a clear winter day freezes it. Water under a roof or the ground never freezes.
 */
export function freezesInWinter(ctx: Ground, tile: TileIndex): boolean {
  if (!ctx.readers.has('05') || !ctx.world.map.hasFlag(tile, TileFlag.Outdoor)) return false;
  const materials = ctx.readers.of<MaterialsReader>('05');
  if (materials.isWarmSpring(tile)) return false;
  return materials.seasonTempRangeAt(tile, WINTER)[0] < FREEZE_C;
}

function standBeside(ctx: Ground, from: TileIndex, source: TileIndex): TileIndex {
  const map = ctx.world.map;
  if (source < 0) return -1;
  const choices: TileIndex[] = [];
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    if (dx === 0 && dy === 0) continue;
    const at = map.offset(source, dx, dy, 0);
    if (at >= 0 && reachable(ctx, from, at)) choices.push(at);
  }
  return nearest(ctx, from, choices);
}

/** Talk partners stand within Chebyshev distance 2 on one level. */
export function inTalkReach(ctx: TickContext, a: TileIndex, b: TileIndex): boolean {
  const m = ctx.world.map;
  return a >= 0 && b >= 0 && m.zOf(a) === m.zOf(b) &&
    Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b))) <= 2;
}

/** `10` § Tipsy: a drink's group, from its material's tag (`ale`, `wine`, `spirits`). */
export function drinkGroup(ctx: TickContext, material: number): 'ale' | 'wine' | 'spirits' {
  const tags = ctx.registry.table<{ id: string; tags?: readonly string[] }>('materials').byIndex(material)?.tags ?? [];
  return tags.includes('spirits') ? 'spirits' : tags.includes('wine') ? 'wine' : 'ale';
}

export class Activities {
  readonly plans = new Map<EntityId, ActivityPlan>();
  readonly retryUntil = new Map<EntityId, Map<NeedName, number>>();
  /** Talks in passing; each talk has an entry for both dwarves. */
  readonly talks = new Map<EntityId, { partner: EntityId; until: number }>();
  /** Ticks eaten, drunk and sat in the hearth hall toward the next hearth visit. */
  readonly hearthTicks = new Map<EntityId, number>();
  /** The tick before which a dwarf takes no hall errand before work. */
  readonly hallRetryUntil = new Map<EntityId, number>();
  /** `10` § Tipsy: the tick at which a dwarf who drank spirits stops being tipsy. */
  readonly tipsyUntil = new Map<EntityId, number>();

  /** Whether a dwarf is tipsy at `tick` (`10` § Tipsy). */
  isTipsy(id: EntityId, tick: number): boolean {
    return (this.tipsyUntil.get(id) ?? 0) > tick;
  }

  /** Forget every tipsy time that has run out or whose dwarf is gone. */
  soberUp(tick: number, alive: (id: EntityId) => boolean): void {
    for (const [id, until] of Array.from(this.tipsyUntil)) if (until <= tick || !alive(id)) this.tipsyUntil.delete(id);
  }

  serializeTalks(): [EntityId, EntityId, number][] {
    return Array.from(this.talks).filter(([id, talk]) => id < talk.partner)
      .map(([id, talk]) => [id, talk.partner, talk.until] as [EntityId, EntityId, number]).sort((a, b) => a[0] - b[0]);
  }

  private endTalk(id: EntityId): void {
    const talk = this.talks.get(id);
    if (talk === undefined) return;
    this.talks.delete(id);
    this.talks.delete(talk.partner);
  }

  /** § Mourning: called when a visit's hour is over. */
  satWith: ((ctx: TickContext, id: EntityId, dead: EntityId, tile: TileIndex) => void) | undefined;

  /** A dead dwarf keeps no talk and no hearth time. */
  forget(id: EntityId): void {
    this.endTalk(id);
    this.hearthTicks.delete(id);
    this.hallRetryUntil.delete(id);
    this.tipsyUntil.delete(id);
  }

  /**
   * `10` § Behavior selection step 6: one sit in the hearth hall for a dwarf with social, comfort or
   * joy at `LEISURE_MARK`. The seat is the nearest free chair on a hall tile, else a hall stand (`hallStand`).
   */
  startHallErrand(ctx: TickContext, id: EntityId, b: Brain, allowTarget?: (tile: TileIndex) => boolean, wake?: string): boolean {
    if (wake === undefined && ctx.tick < (this.hallRetryUntil.get(id) ?? 0)) return false;
    const target = this.hallSeat(ctx, id, allowTarget);
    if (target < 0) return false;
    this.plans.set(id, plan('comfort', target, { roomTier: roomTier(ctx, target), hall: true, ...(wake === undefined ? {} : { wake }) }));
    b.behavior = 'need'; b.activity = wake === undefined ? 'comfort' : 'wake';
    b.targetTile = target;
    return true;
  }

  /** § Mourning, The Night of Names: whether a reading still waits; those who came for it wait with it. */
  namesWait: () => boolean = () => false;

  /**
   * The free tile nearest to the hearth (its footprint, on its level; then the lowest index) that no one else stands on
   * or comes to for the names, of the hall and of the ground indoors within `NAMES_RADIUS` in sight of the fire, and
   * of those the dwarf `walker` can reach (0: anyone); -1 for none. With `cold`, round that hearth, which has no fire yet (14 § Carry the hearth).
   */
  hearthside(ctx: TickContext, walker: EntityId, cold: EntityId = 0): TileIndex {
    const b = buildings(ctx);
    const fire = b?.get(cold !== 0 ? cold : b.hearth());
    const hall = cold !== 0 ? [] : b?.hearthHallTiles() ?? [];
    if (b === null || fire === undefined || (cold === 0 && (fire.state !== 'built' || hall.length === 0))) return -1;
    const from = walker === 0 ? -1 : tile(ctx, walker);
    if (walker !== 0 && from < 0) return -1;
    const taken = new Set(Array.from(this.plans.values(), (p) => p.names === true || p.embers === true ? p.target : -1));
    const map = ctx.world.map;
    const far = (t: TileIndex): number => Math.min(...fire.footprint.map((f) => Math.max(Math.abs(map.xOf(t) - map.xOf(f)), Math.abs(map.yOf(t) - map.yOf(f)))));
    let best: TileIndex = -1;
    let bestFar = Infinity;
    const ground = new Set(hall);
    for (let dy = -NAMES_RADIUS; dy <= NAMES_RADIUS; dy += 1) for (let dx = -NAMES_RADIUS; dx <= NAMES_RADIUS; dx += 1) {
      const t = map.offset(fire.origin, dx, dy, 0);
      if (t >= 0 && !ground.has(t) && map.hasFlag(t, TileFlag.Discovered) && !map.hasFlag(t, TileFlag.Outdoor) && ctx.readers.pathing.lineOfSight(t, fire.origin)) ground.add(t);
    }
    for (const t of ground) {
      if (map.zOf(t) !== map.zOf(fire.origin) || b.at(t) !== 0 || taken.has(t)) continue;
      const d = far(t);
      if (d > bestFar || (d === bestFar && t >= best)) continue;
      // Who passes through is no matter; who stands there is.
      if (ctx.readers.entities.at(t).some((other) => other !== walker && ctx.world.entities.kind(other) === 'creature' && (ctx.world.services.movement?.walkTarget(other) ?? -1) < 0)) continue;
      if (!ctx.readers.pathing.passable(t, 'walker') || (walker !== 0 && !reachable(ctx, from, t))) continue;
      best = t;
      bestFar = d;
    }
    return best;
  }

  /** § Mourning, The Night of Names: sets out to stand by the hearth while the names are read. */
  startNames(ctx: TickContext, id: EntityId, b: Brain, target: TileIndex): boolean {
    this.plans.set(id, plan('comfort', target, { roomTier: roomTier(ctx, target), hall: true, names: true }));
    b.behavior = 'need'; b.activity = 'names';
    b.targetTile = target;
    return true;
  }

  /** 14 § Carry the hearth: whether the embers are still on their way; those who came for them wait with them. */
  embersWait: () => boolean = () => false;

  /** 14 § Carry the hearth: sets out to the old hearth for the embers. */
  startEmbers(ctx: TickContext, id: EntityId, b: Brain, target: TileIndex, activity: string): boolean {
    this.plans.set(id, plan('comfort', target, { roomTier: roomTier(ctx, target), hall: true, embers: true }));
    b.behavior = 'need'; b.activity = activity;
    b.targetTile = target;
    return true;
  }

  /** 14 § Carry the hearth: from the old hearth to a place by the new one. */
  goWithEmbers(ctx: TickContext, id: EntityId, target: TileIndex): boolean {
    const p = this.plans.get(id);
    const brain = ctx.world.entities.get(id, C.Brain);
    if (p?.embers !== true || brain === undefined) return false;
    this.plans.set(id, { ...p, phase: 'travel', target, until: 0, partner: 0, roomTier: roomTier(ctx, target) });
    ctx.world.entities.add(id, C.Brain, { ...brain, targetTile: target });
    return true;
  }

  /** The walk is over: those who came stand an hour more. */
  embersOver(tick: number): void {
    for (const [, p] of Array.from(this.plans).sort((a, b) => a[0] - b[0])) if (p.embers === true && p.phase === 'use') p.until = tick + TICKS_PER_HOUR;
  }

  /** The names are read: those who heard them stand an hour more. */
  namesRead(tick: number): void {
    for (const [, p] of Array.from(this.plans).sort((a, b) => a[0] - b[0])) if (p.names === true && p.phase === 'use') p.until = tick + TICKS_PER_HOUR;
  }

  /** § The midwinter feast: until when a guest who sits down now stays; a feast of an older save, an hour or two. */
  feastUntil: (tick: number) => number = (tick) => tick + SIT_TICKS;
  /** The good meals the hall keeps, for a midwinter feast that is called or a Thane who is to come, while there are no more of them than that takes; null for none. Set by `midwinter.ts`. */
  keepsMeals: (ctx: TickContext) => ReadonlySet<EntityId> | null = () => null;

  /** § The midwinter feast: sets out for a free seat at a table that nobody else is heading to, else a place in the hearth hall. `places`: those of the harvest evening instead. */
  startFeastErrand(ctx: TickContext, id: EntityId, b: Brain, places?: readonly TileIndex[]): boolean {
    const from = tile(ctx, id);
    if (from < 0) return false;
    const taken = new Set(Array.from(this.plans.values(), (p) => p.target));
    if (places !== undefined) {
      // § The harvest evening: the innermost place free round the fire, the nearest of those as near to it; else, and by the hearth, a place in the hall.
      const place = places.find((to) => !taken.has(to) && ctx.readers.pathing.passable(to, 'walker') && reachable(ctx, from, to)) ?? this.hallSeat(ctx, id);
      if (place < 0) return false;
      this.plans.set(id, plan('comfort', place, { roomTier: roomTier(ctx, place), hall: true, feast: true }));
      b.behavior = 'need'; b.activity = 'harvest';
      b.targetTile = place;
      return true;
    }
    const seats = activityTargets(ctx).dining.map((s) => s.tile).filter((to) => !taken.has(to) && reachable(ctx, from, to) &&
      !ctx.readers.entities.at(to).some((other) => other !== id && ctx.world.entities.has(other, C.Brain)));
    const target = seats.length > 0 ? nearest(ctx, from, seats) : this.hallSeat(ctx, id);
    if (target < 0) return false;
    this.plans.set(id, plan('comfort', target, { roomTier: roomTier(ctx, target), hall: true, feast: true }));
    b.behavior = 'need'; b.activity = 'feast';
    b.targetTile = target;
    return true;
  }

  /** § Mourning: whether the hearth hall has a place this dwarf can reach. */
  canStartHallErrand(ctx: TickContext, id: EntityId): boolean {
    return this.hallSeat(ctx, id) >= 0;
  }

  /** § Mourning: sets out to stand at `target`, beside the grave of the dead dwarf `dead`. */
  startVisit(id: EntityId, b: Brain, dead: EntityId, target: TileIndex): void {
    this.plans.set(id, plan('comfort', target, { visit: dead }));
    b.behavior = 'need'; b.activity = 'grave';
    b.targetTile = target;
  }

  /** § Social, comfort, joy, At the pyre: sets out to stand at `target`, in the ring round the fire. */
  startWatch(id: EntityId, b: Brain, pyreId: EntityId, target: TileIndex): void {
    this.plans.set(id, plan('joy', target, { fire: pyreId }));
    b.behavior = 'need'; b.activity = 'pyre';
    b.targetTile = target;
  }

  /** The nearest free chair on a hall tile, else a hall stand; -1 for none. */
  private hallSeat(ctx: TickContext, id: EntityId, allowTarget?: (tile: TileIndex) => boolean): TileIndex {
    const from = tile(ctx, id);
    if (from < 0) return -1;
    const allowed = allowTarget ?? (() => true);
    const targets = activityTargets(ctx);
    const usable = (to: TileIndex): boolean => reachable(ctx, from, to) && allowed(to);
    const free = (to: TileIndex): boolean => !ctx.readers.entities.at(to).some((occupant) => occupant !== id && ctx.world.entities.has(occupant, C.Brain));
    const chairs = targets.comfort.filter((s) => targets.hallSet.has(s.tile) && usable(s.tile) && free(s.tile)).map((s) => s.tile);
    return chairs.length > 0 ? nearest(ctx, from, chairs) : hallStand(ctx, id, allowed);
  }

  /** Conscious and not asleep. */
  private awake(ctx: TickContext, id: EntityId): boolean {
    if (ctx.readers.has('17') && !ctx.readers.of<{ isConscious(id: EntityId): boolean }>('17').isConscious(id)) return false;
    const p = this.plans.get(id);
    return p === undefined || p.need !== 'rest' || p.phase !== 'use';
  }

  /** Awake and not walking. */
  private canTalk(ctx: TickContext, id: EntityId): boolean {
    const entities = ctx.world.entities;
    if (!entities.alive(id) || !entities.has(id, C.Brain) || tile(ctx, id) < 0 || !this.awake(ctx, id)) return false;
    return (ctx.world.services.movement?.walkTarget(id) ?? -1) < 0;
  }

  /**
   * § Needs, joy: what a dwarf who sees a fall in its hall is doing: at its meal, on a seat, or there with nothing to
   * do; null for one who sleeps, walks or works.
   */
  atEase(ctx: TickContext, id: EntityId): 'ate' | 'sat' | 'stood' | null {
    const brain = ctx.world.entities.get(id, C.Brain);
    if (brain === undefined || !['idle', 'need', 'social'].includes(brain.behavior) || !this.canTalk(ctx, id)) return null;
    const p = this.plans.get(id);
    if (p?.need === 'hunger') return p.phase === 'use' ? 'ate' : null;
    return activityTargets(ctx).seats.has(tile(ctx, id)) ? 'sat' : 'stood';
  }

  /** A social errand finds its own partner; a stay for a talk in passing has no partner of its own. */
  private onSocialErrand(id: EntityId): boolean {
    const p = this.plans.get(id);
    return p !== undefined && p.need === 'social' && !(p.phase === 'use' && p.partner === 0);
  }

  /**
   * `10` § Social, comfort, joy, talks in passing. Every `TALK_CHECK_TICKS`: a talk whose two
   * dwarves no longer stand awake and still within reach ends without effect, a talk that has
   * lasted `TALK_TICKS` relieves both, and each still, awake dwarf over its social want threshold
   * starts one with a neighbour found through the spatial index.
   */
  passingTalks(ctx: TickContext, dwarves: readonly EntityId[]): void {
    if (ctx.tick % TALK_CHECK_TICKS !== 0) return;
    for (const id of Array.from(this.talks.keys()).sort((a, b) => a - b)) {
      const talk = this.talks.get(id);
      if (talk === undefined || id > talk.partner) continue;
      const together = this.canTalk(ctx, id) && this.canTalk(ctx, talk.partner) &&
        inTalkReach(ctx, tile(ctx, id), tile(ctx, talk.partner));
      if (together && ctx.tick < talk.until) continue;
      this.endTalk(id);
      if (together) this.talked(ctx, id, talk.partner);
    }
    if (!ctx.readers.has('spatial')) return;
    let all: Set<EntityId> | null = null;
    for (const id of dwarves) {
      if (this.talks.has(id) || this.onSocialErrand(id)) continue;
      if ((ctx.world.entities.get(id, C.Needs)?.social ?? 0) < WANT.social || !this.canTalk(ctx, id)) continue;
      all ??= new Set(dwarves);
      const at = tile(ctx, id);
      const friends = ctx.world.entities.get(id, C.Relationships)?.friends ?? [];
      let partner = 0;
      // Ascending ids from the index: the first friend, else the first other dwarf.
      for (const other of ctx.readers.spatial.inRadius(at, 2, 'creature')) {
        if (other === id || !all.has(other) || this.talks.has(other) || this.onSocialErrand(other)) continue;
        if (!inTalkReach(ctx, at, tile(ctx, other)) || !this.canTalk(ctx, other)) continue;
        if (friends.includes(other)) { partner = other; break; }
        if (partner === 0) partner = other;
      }
      if (partner === 0) continue;
      this.talks.set(id, { partner, until: ctx.tick + TALK_TICKS });
      this.talks.set(partner, { partner: id, until: ctx.tick + TALK_TICKS });
    }
  }

  /**
   * The partner of a dwarf seated on a hall errand whose social need is at its want threshold: as
   * on a social errand, any other dwarf within reach that is awake; a friend first, then by id.
   */
  private hallPartner(ctx: TickContext, id: EntityId, at: TileIndex): EntityId {
    if ((ctx.world.entities.get(id, C.Needs)?.social ?? 0) < WANT.social || !ctx.readers.has('spatial')) return 0;
    const friends = ctx.world.entities.get(id, C.Relationships)?.friends ?? [];
    let partner = 0;
    for (const other of ctx.readers.spatial.inRadius(at, 2, 'creature')) {
      if (other === id || !ctx.world.entities.alive(other) || !ctx.world.entities.has(other, C.Brain) || !ctx.world.entities.has(other, C.Needs)) continue;
      if (!inTalkReach(ctx, at, tile(ctx, other))) continue;
      if (!this.awake(ctx, other)) continue;
      if (friends.includes(other)) return other;
      if (partner === 0) partner = other;
    }
    return partner;
  }

  /** A dwarf in a talk in passing stays where it is until the talk ends. */
  linger(ctx: TickContext, id: EntityId, b: Brain): boolean {
    const talk = this.talks.get(id);
    const at = tile(ctx, id);
    if (talk === undefined || ctx.tick >= talk.until || at < 0) return false;
    this.plans.set(id, plan('social', at, { phase: 'use', until: talk.until }));
    b.behavior = 'need'; b.activity = 'social';
    b.targetTile = at;
    return true;
  }

  /**
   * `10` § Social, comfort, joy: two soldiers who spar are in company. A pair's training session
   * (16 § Training) is a talk between them, with its relief, its count toward friendship and `Talked`.
   */
  sparred(ctx: TickContext, a: EntityId, b: EntityId): void {
    const entities = ctx.world.entities;
    if (a === b || !entities.alive(a) || !entities.alive(b) || !entities.has(a, C.Needs) || !entities.has(b, C.Needs)) return;
    this.talked(ctx, a, b);
  }

  /** Both dwarves are relieved, their talk counts rise, and `Talked` is emitted. */
  private talked(ctx: TickContext, id: EntityId, partner: EntityId): void {
    const friends = (ctx.world.entities.get(id, C.Relationships)?.friends ?? []).includes(partner);
    const thane = this.thaneHall(ctx, id, partner);
    for (const [who, other] of [[id, partner], [partner, id]] as const) {
      const n = ctx.world.entities.get(who, C.Needs);
      if (n !== undefined) ctx.world.entities.add(who, C.Needs, { ...n, social: clamp(n.social - this.talkRelief(ctx, who, other, friends, thane)) });
    }
    // `10` § Relationships: closeness rises, and a close pair with room become friends (T-1264).
    talkedTogether(ctx.world.entities, id, partner);
    ctx.emit({ type: 'Talked', a: id, b: partner, friends });
  }

  /**
   * The social need one talk relieves for `who`, talking with `other` (T-1402): 40, or 60 between
   * friends (`10` § Social, comfort, joy); `THANE_SOCIAL_BONUS` more for a talk in the hearth hall
   * while the Thane stands there (`10` § Titles); `ECSTATIC_SOCIAL_BONUS` more while `who` is
   * Ecstatic (`15` § Tiers and effects); the sum scaled by the partner's Charm, × (150 + Charm) / 200,
   * rounded down, so Charm 50 keeps it (`10` § Attributes); and twice that while `who` is tipsy
   * (`10` § Tipsy).
   */
  talkRelief(ctx: TickContext, who: EntityId, other: EntityId, friends: boolean, thaneHall: boolean): number {
    const ecstatic = ctx.readers.has('15') && ctx.readers.of<{ tier(id: EntityId): number }>('15').tier(who) === ECSTATIC_TIER;
    const base = (friends ? 60 : 40) + (thaneHall ? THANE_SOCIAL_BONUS : 0) + (ecstatic ? ECSTATIC_SOCIAL_BONUS : 0);
    const charm = ctx.world.entities.get(other, C.Attributes)?.cha ?? ATTRIBUTE_BASELINE;
    return Math.floor(base * (150 + charm) / 200) * (this.isTipsy(who, ctx.tick) ? 2 : 1);
  }

  /**
   * `10` § Titles (T-1402): whether a talk between `a` and `b` is in the hearth hall (either stands
   * on a hearth-hall tile) while the living Thane stands on one.
   */
  private thaneHall(ctx: TickContext, a: EntityId, b: EntityId): boolean {
    if (!ctx.readers.has('10')) return false;
    const thane = ctx.readers.of<{ holder(title: 'thane'): EntityId }>('10').holder('thane');
    if (thane === 0 || !ctx.world.entities.alive(thane)) return false;
    const hall = activityTargets(ctx).hallSet;
    return hall.has(tile(ctx, thane)) && (hall.has(tile(ctx, a)) || hall.has(tile(ctx, b)));
  }

  isBlocked(id: EntityId, need: NeedName, tick: number): boolean {
    const dwarfMap = this.retryUntil.get(id);
    if (dwarfMap === undefined) return false;
    const until = dwarfMap.get(need);
    if (until === undefined) return false;
    if (tick < until) return true;
    dwarfMap.delete(need);
    return false;
  }

  setRetryUntil(id: EntityId, need: NeedName, until: number): void {
    let m = this.retryUntil.get(id);
    if (m === undefined) {
      m = new Map();
      this.retryUntil.set(id, m);
    }
    m.set(need, until);
  }

  serializeRetryUntil(): [EntityId, NeedName, number][] {
    const out: [EntityId, NeedName, number][] = [];
    const ids = Array.from(this.retryUntil.keys()).sort((a, b) => a - b);
    for (const id of ids) {
      const map = this.retryUntil.get(id);
      if (map === undefined) continue;
      const needs = Array.from(map.keys()).sort() as NeedName[];
      for (const need of needs) {
        const until = map.get(need);
        if (until !== undefined) {
          out.push([id, need, until]);
        }
      }
    }
    return out;
  }

  cancel(ctx: TickContext, id: EntityId): void {
    const p = this.plans.get(id);
    if (p?.itemId && (p.need === 'hunger' || p.need === 'thirst')) {
      const api = ctx.world.services.items;
      const item = items(ctx)?.get(p.itemId);
      if (api !== null && item !== undefined) {
        if (item.carriedBy === id) api.dropAt(p.itemId, tile(ctx, id));
        if (item.reservedBy === id) {
          api.release(p.itemId);
          ctx.emit({ type: 'ItemReleased', itemId: p.itemId, jobId: id });
        }
      }
    }
    this.plans.delete(id);
  }

  /**
   * What a dwarf on `from` would go to for its hunger or thirst, as {@link start} chooses it (10 § Eating
   * and drinking): an item (the whole stack, not yet split or reserved) with its tile, or, for thirst, the
   * stand tile beside a working well or drinkable water (`item` 0). Null when there is none. Reads only.
   * With `byPath`, the dwarf's id, a want-level need's: each kind of source in the order below is
   * the one of its kind the fewest legal steps away (`nearestByPath`): of the places of the
   * `NEED_PATH_CANDIDATES` nearest items by straight-line distance, and of the working wells. With `way`,
   * so too, of the sources it has a way to round the foe. With `area`, tiles outside which `allowed` takes none (a
   * shelter's), what does not lie in it, or water no tile of it stands beside, is not searched for (T-1796).
   */
  private source(ctx: TickContext, from: TileIndex, need: 'hunger' | 'thirst', allowed: (tile: TileIndex) => boolean,
    searchOptions: SearchOptions, byPath?: EntityId, way?: WayRoundFoe, area?: ReadonlySet<TileIndex>,
    stands: () => readonly WaterStand[] = () => waterStands(ctx.world.map, area as ReadonlySet<TileIndex>)): { item: EntityId; target: TileIndex; plant?: boolean } | null {
    const its = items(ctx);
    const stocked = its !== null && ctx.world.services.items !== null ? its : null;
    const pick = (choices: readonly TileIndex[]): number => (choices.length === 0 ? -1 : way !== undefined ? way.nearest(choices)
      : byPath === undefined ? 0 : nearestByPath(ctx, byPath, from, choices));
    // Food and drink across forbidden tiles are no use to it: it would set out for the nearest again and again.
    const side = ctx.readers.has('11') ? ctx.readers.of<{ sideOf(from: TileIndex): ((tile: TileIndex) => boolean) | null }>('11').sideOf(from) : null;
    const find = (filter: ItemFilter, asked: SearchOptions): EntityId => {
      const inside = asked.allowedTile;
      const opts = side === null ? asked : { ...asked, allowedTile: (t: TileIndex): boolean => (inside === undefined || inside(t)) && side(t) };
      if (stocked === null || (area !== undefined && !stocked.foundWithin(filter, 1, false, from, area))) return 0;
      if (byPath === undefined) return stocked.findItem(filter, from, 'walker', opts);
      // The places of the nearest items, one item each, nearest first: an item of a place already taken is skipped.
      const ids = stocked.findItems(filter, NEED_PATH_CANDIDATES, from, 'walker', { ...opts, onePerTile: true });
      return ids[pick(ids.map((id) => stocked.tileOf(id)))] ?? 0;
    };
    const placed = (item: EntityId, plant = false): { item: EntityId; target: TileIndex; plant?: boolean } | null => {
      if (item === 0 || stocked === null) return null;
      const target = stocked.tileOf(item);
      return target < 0 ? null : plant ? { item, target, plant } : { item, target };
    };
    if (need === 'hunger') {
      if (stocked === null) return null;
      // A feast's serving is taken before any other meal (10 § Eating and drinking, Feasts).
      const kept = this.keepsMeals(ctx);
      if (kept !== null) {
        // Kept for the midwinter feast that is called: anything else that feeds comes first, a meal that would not keep till then among it (10 § The midwinter feast).
        const other = find({ edible: true, category: 'food/meal', excludeIds: Array.from(kept) }, searchOptions) || find({ edible: true, types: plainFoodTypes(ctx) }, searchOptions);
        if (other !== 0) return placed(other);
      }
      const feast = stocked.available(FEAST) > 0 ? find({ edible: true, category: FEAST_CATEGORY }, searchOptions) : 0;
      return placed(feast
        || find({ edible: true, category: 'food/meal' }, searchOptions)
        || find({ edible: true }, searchOptions));
    }
    if (stocked !== null) {
      // A barrel on a stockpile, else one standing anywhere else (10 § Eating and drinking).
      const barrelled = { ...searchOptions, stockpiledContainerClass: 'barrel' };
      const drink = placed(find({ drinkable: true }, barrelled)
        || find({ drinkable: true }, { ...barrelled, anywhere: true }));
      if (drink !== null) return drink;
    }
    const br = buildings(ctx);
    if (br !== null) {
      const wells = activityTargets(ctx).wells.filter((x) => br.wellWorking(x));
      const wellStands = wells.map((x) => standBeside(ctx, from, br.get(x)?.origin ?? -1)).filter((t) => t >= 0 && reachable(ctx, from, t) && allowed(t));
      const ranked = byPath === undefined ? wellStands
        : [...wellStands].sort((x, y) => distance(ctx, from, x) - distance(ctx, from, y) || x - y);
      const target = ranked.length === 0 ? -1 : byPath === undefined ? nearest(ctx, from, ranked) : ranked[pick(ranked)] ?? -1;
      if (target >= 0) return { item: 0, target };
    }
    const banks = area === undefined ? null : stands();
    const drinkAt = (levels?: number, searched?: number): TileIndex => (banks === null ? water(ctx, from, allowed, levels, searched) : waterAmong(ctx, from, banks, allowed, levels, searched));
    const w = drinkAt();
    if (w >= 0 && (way === undefined || pick([w]) === 0)) return { item: 0, target: w };
    // D-120: alcohol out of any barrel is still drinkable when no barrel, well or water exists.
    const any = stocked === null ? null : placed(find({ drinkable: true }, searchOptions));
    if (any !== null) return any;
    // 10 § Eating and drinking: with no drink in the near search, any water the dwarf can reach, however deep
    // (a cavern lake under a dry site), before a plant. The near search's levels held none (T-1395).
    const deep = drinkAt(ctx.world.map.d, DRINK_SEARCH_LEVELS);
    if (deep >= 0 && (way === undefined || pick([deep]) === 0)) return { item: 0, target: deep };
    if (stocked === null) return null;
    // 10 § Eating and drinking: after every drink source, a plant whose material is `drinkable` (a cactus).
    const plantFood = drinkablePlantFilter(ctx);
    return plantFood === null ? null : placed(find(plantFood, searchOptions), true);
  }

  /** {@link foeGround}'s answer this tick. Derived; not saved. */
  private foes: { readonly tick: number; readonly ground: ReadonlySet<TileIndex> | null; readonly party: boolean } = { tick: -1, ground: null, party: false };

  /**
   * § Eating and drinking, *While a party is on the map*: the ground of the hostiles of the parties on the map that are
   * not hidden or caged: the tiles within `THREAT_RADIUS` of one on its level that it can walk to; and that of the beasts
   * a cavern is kept out of for (18). Null while there is no such hostile.
   */
  foeGround(ctx: TickContext): ReadonlySet<TileIndex> | null {
    if (this.foes.tick === ctx.tick) return this.foes.ground;
    const ground = foeGroundOf(ctx);
    this.foes = { tick: ctx.tick, ground, party: ground !== null && partyAbout(ctx) };
    return ground;
  }

  /** Whether some of the {@link foeGround} is a party's, so that food and drink are looked for indoors first. */
  partyAbout(ctx: TickContext): boolean {
    return this.foeGround(ctx) !== null && this.foes.party;
  }

  /** Whether the dwarf's errand goes to a place on the foe's ground, or that no way leads to but over it. */
  goesPast(ctx: TickContext, id: EntityId): boolean {
    const p = this.plans.get(id);
    const from = tile(ctx, id);
    return p !== undefined && from >= 0 && !this.clearWay(ctx, id, from, p.target);
  }

  /** Whether a way leads to a tile that does not cross the foe's ground; for a dwarf that stands on it already, any does. */
  private clearWay(ctx: TickContext, id: EntityId, from: TileIndex, to: TileIndex): boolean {
    const foe = this.foeGround(ctx);
    return foe === null || foe.has(from) || (!foe.has(to) && new WayRoundFoe(ctx, id, from, foe).nearest([to]) >= 0);
  }

  /**
   * § Eating and drinking, *While a party is on the map*: what the dwarf goes to for its hunger or thirst past `foe`:
   * the nearest by the walk off the foe's ground, with a way there that does not cross it, indoors first; at a critical
   * need else what it would take in peace, indoors first; not with `clearOnly`. A dwarf on that ground already is not kept
   * from crossing it. With no party, but a beast that a cavern is kept out of for, indoors is no better than under the sky.
   */
  private sourceInRaid(ctx: TickContext, id: EntityId, from: TileIndex, need: 'hunger' | 'thirst', foe: ReadonlySet<TileIndex>,
    allowTarget: ((tile: TileIndex) => boolean) | undefined, critical: boolean, clearOnly: boolean): { item: EntityId; target: TileIndex; plant?: boolean } | null {
    const area = (allowTarget as ShelterArea | undefined)?.tiles;
    const hall = activityTargets(ctx).hallSet;
    const party = this.partyAbout(ctx);
    // Looked at once for the searches one after another here.
    let banks: readonly WaterStand[] | undefined;
    const stands = (): readonly WaterStand[] => (banks ??= waterStands(ctx.world.map, area as ReadonlySet<TileIndex>));
    const indoors = (t: TileIndex): boolean => !party || !ctx.world.map.hasFlag(t, TileFlag.Outdoor) || hall.has(t);
    const within = (test: (t: TileIndex) => boolean, way?: WayRoundFoe): { item: EntityId; target: TileIndex; plant?: boolean } | null => {
      const allowed = (t: TileIndex): boolean => t >= 0 && (allowTarget === undefined || allowTarget(t)) && test(t);
      return this.source(ctx, from, need, allowed, { reservable: true, allowedTile: allowed }, way === undefined && critical ? undefined : id, way, area, stands);
    };
    const inIt = foe.has(from);
    const way = inIt ? undefined : new WayRoundFoe(ctx, id, from, foe);
    const clear = (t: TileIndex): boolean => inIt || !foe.has(t);
    const found = within((t) => indoors(t) && clear(t), way) ?? (party ? within(clear, way) : null);
    return found !== null || !critical || inIt || clearOnly ? found : within(indoors) ?? within(() => true);
  }

  /**
   * Whether the dwarf could start its errand for hunger or thirst now, by {@link start}'s search with no
   * target filter. A sleeper whose critical hunger or thirst nothing can serve sleeps on (10 § Sleeping).
   * Reads only.
   */
  canServe(ctx: TickContext, id: EntityId, need: 'hunger' | 'thirst'): boolean {
    if (this.isBlocked(id, need, ctx.tick)) return false;
    const from = tile(ctx, id);
    return from >= 0 && this.source(ctx, from, need, () => true, { reservable: true }) !== null;
  }

  /** Begins the errand for a need, to a place that `allowTarget` takes; with `clearOnly`, to one with a way there round the foe. */
  start(ctx: TickContext, id: EntityId, need: NeedName, b: Brain, wagon: TileIndex, dwarves: readonly EntityId[], allowTarget?: (tile: TileIndex) => boolean, clearOnly = false): boolean {
    if (this.isBlocked(id, need, ctx.tick)) return false;
    const from = tile(ctx, id);
    if (from < 0) return false;
    const allowed = allowTarget ?? (() => true);
    const searchOptions = { reservable: true, ...(allowTarget === undefined ? {} : { allowedTile: allowTarget }) };
    let p: ActivityPlan | null = null;
    if (need === 'hunger' || need === 'thirst') {
      // A want-level hunger or thirst takes the source the fewest steps away; a critical one the nearest in a straight line.
      const level = ctx.world.entities.get(id, C.Needs)?.[need] ?? 0;
      const critical = level >= (CRITICAL[need] as number);
      const foe = this.foeGround(ctx);
      const found = foe !== null ? this.sourceInRaid(ctx, id, from, need, foe, allowTarget, critical, clearOnly)
        : this.source(ctx, from, need, allowed, searchOptions, critical ? undefined : id, undefined, (allowTarget as ShelterArea | undefined)?.tiles);
      // Nothing it may go to past the foe: it looks again in an hour.
      if (found === null && foe !== null && !critical && allowTarget === undefined) this.setRetryUntil(id, need, ctx.tick + NEED_RETRY_TICKS);
      const its = items(ctx);
      if (found !== null && found.item === 0) p = plan(need, found.target);
      else if (found !== null && its !== null && ctx.world.services.items !== null) {
        const eaten = need === 'hunger' ? leftover(ctx, its, found.item, found.target) : found.item;
        const record = its.get(eaten);
        const one = record !== undefined && record.count > 1 ? ctx.world.services.items.split(eaten, 1) : eaten;
        ctx.world.services.items.reserve(one, id);
        p = plan(need, eaten === found.item ? found.target : its.tileOf(eaten), { itemId: one, ...(found.plant === true ? { plant: true } : {}) });
      }
    } else if (need === 'rest') {
      p = bed(ctx, id, from, wagon, allowed);
      if (clearOnly && p !== null && !this.clearWay(ctx, id, from, p.target)) return false;
    }
    else if (need === 'social') {
      if (!dwarves.some((x) => x !== id && ctx.world.entities.alive(x))) return false;
      const target = socialTile(ctx, from, allowed, dwarves.filter((x) => x !== id && this.canTalk(ctx, x)).map((x) => tile(ctx, x)));
      if (target >= 0) p = plan(need, target);
    } else if (need === 'comfort') {
      const s = seat(ctx, from, false, allowed);
      const target = s?.tile ?? hallStand(ctx, id, allowed);
      if (target >= 0) p = plan(need, target, { roomTier: s?.tier ?? 0 });
    } else if (need === 'joy') {
      const target = hallStand(ctx, id, allowed);
      if (target >= 0) p = plan(need, target);
    }
    if (p === null || !allowed(p.target)) return false;
    p.walked = 0; p.walkTile = from;
    this.plans.set(id, p);
    b.behavior = 'need'; b.activity = need === 'rest' ? 'sleep' : need;
    b.targetTile = p.target;
    return true;
  }

  /**
   * 27 § The muster, *Who waits*: a meal or a drink of the hall's stock is brought out to one of a raid's party, who has
   * it where it stands. False when there is none.
   */
  startFromPack(ctx: TickContext, id: EntityId, need: 'hunger' | 'thirst', b: Brain): boolean {
    const api = ctx.world.services.items;
    const from = tile(ctx, id);
    if (from < 0 || api === null || this.isBlocked(id, need, ctx.tick)) return false;
    const found = this.source(ctx, from, need, () => true, { reservable: true });
    if (found === null || found.item === 0) {
      this.setRetryUntil(id, need, ctx.tick + NEED_RETRY_TICKS);
      return false;
    }
    const one = (items(ctx)?.get(found.item)?.count ?? 1) > 1 ? api.split(found.item, 1) : found.item;
    api.reserve(one, id);
    api.attachToCarrier(one, id);
    // Its place is where it stands: `seat` goes on to the meal without looking for a chair.
    this.plans.set(id, { ...plan(need, from, { itemId: one, ...(found.plant === true ? { plant: true } : {}) }), phase: 'seat', walked: 0, walkTile: from });
    b.behavior = 'need';
    b.activity = need;
    b.targetTile = from;
    return true;
  }

  /**
   * 10 § Sleeping: the percent a dwarf on the sleep errand rests at, read live: the bed it holds
   * (`buildings.restPercent`, 110 for a made-up bed), or `FLOOR_REST_PERCENT` on the floor; 100 when
   * it is on no sleep errand.
   */
  restPercent(ctx: TickContext, id: EntityId): number {
    const p = this.plans.get(id);
    if (p === undefined || p.need !== 'rest') return 100;
    if (p.itemId === 0) return FLOOR_REST_PERCENT;
    const rest = buildings(ctx)?.restPercent(p.itemId) ?? 0;
    return rest > 0 ? rest : FLOOR_REST_PERCENT;
  }

  /** Returns true when the activity finished or became impossible. */
  step(ctx: TickContext, id: EntityId, b: Brain): boolean {
    const p = this.plans.get(id);
    if (p === undefined) return true;
    if (p.need === 'rest' && p.itemId !== 0 && buildings(ctx)?.bedHolder(p.itemId) !== id) {
      this.cancel(ctx, id);
      return true;
    }
    if (p.itemId !== 0 && (p.need === 'hunger' || p.need === 'thirst')) {
      const reader = items(ctx);
      const item = reader?.get(p.itemId);
      const def = item === undefined ? undefined : reader?.def(item.type);
      if (item === undefined || item.reservedBy !== id || item.rotStage >= 2 ||
          !(p.need === 'hunger' ? def?.edible : (p.plant === true || def?.drinkable))) {
        this.cancel(ctx, id);
        return true;
      }
    }
    const movement = ctx.world.services.movement;
    const at = tile(ctx, id);
    if (p.need === 'social' && p.phase === 'use' && p.partner === 0) {
      // Staying for a talk in passing: `passingTalks` ends it and relieves both.
      if (this.talks.has(id) && ctx.tick < p.until) return false;
      this.plans.delete(id);
      return true;
    }
    if (p.phase !== 'use' && at >= 0 && at !== p.walkTile) {
      // The tiles walked on the way, which the meal, drink and sleep events carry (`walked`).
      if (p.walkTile !== undefined) p.walked = (p.walked ?? 0) + 1;
      p.walkTile = at;
    }
    if (p.phase !== 'use') {
      if (p.target < 0) { this.cancel(ctx, id); return true; }
      if (at !== p.target) {
        const result = movement?.walkTo(id, p.target, 'need', ctx);
        if (result === 'unreachable') {
          this.setRetryUntil(id, p.need as NeedName, ctx.tick + NEED_RETRY_TICKS);
          this.cancel(ctx, id);
          return true;
        }
        return false;
      }
      if (p.need === 'social') {
        if (p.until === 0) p.until = ctx.tick + SOCIAL_WAIT_TICKS;
        const m = ctx.world.map;
        const ax = m.xOf(at);
        const ay = m.yOf(at);
        const az = m.zOf(at);
        const rel = ctx.world.entities.get(id, C.Relationships);
        const candidates: EntityId[] = [];
        for (const cid of ctx.world.entities.with(C.Brain, C.Creature)) {
          if (cid === id || !ctx.world.entities.alive(cid)) continue;
          const ctile = tile(ctx, cid);
          if (ctile < 0 || m.zOf(ctile) !== az) continue;
          if (Math.max(Math.abs(m.xOf(ctile) - ax), Math.abs(m.yOf(ctile) - ay)) > 2) continue;
          if (!this.awake(ctx, cid)) continue;
          candidates.push(cid);
        }
        candidates.sort((c1, c2) => {
          const f1 = rel?.friends.includes(c1) ? 0 : 1;
          const f2 = rel?.friends.includes(c2) ? 0 : 1;
          return f1 - f2 || c1 - c2;
        });
        const partner = candidates[0] ?? 0;
        if (partner !== 0) {
          p.partner = partner;
          p.phase = 'use';
          p.until = ctx.tick + TALK_TICKS;
          return false;
        }
        if (ctx.tick >= p.until) {
          // Nobody came: other wants and work have their turn before it looks for company again.
          this.setRetryUntil(id, 'social', ctx.tick + LEISURE_RETRY_TICKS);
          this.cancel(ctx, id);
          return true;
        }
        return false;
      }
      if (p.need === 'hunger' && p.phase === 'travel') {
        const api = ctx.world.services.items;
        if (api === null || items(ctx)?.get(p.itemId) === undefined) { this.cancel(ctx, id); return true; }
        api.attachToCarrier(p.itemId, id);
        const threat = ctx.readers.has('10') ? ctx.readers.of<{ avoidedThreatTile?(id: EntityId): TileIndex }>('10').avoidedThreatTile?.(id) ?? -1 : -1;
        const critical = (ctx.world.entities.get(id, C.Needs)?.hunger ?? 0) >= (CRITICAL.hunger as number);
        const m = ctx.world.map;
        const foe = this.foeGround(ctx);
        const s = seat(ctx, at, true, (to) => foe?.has(to) !== true && (critical || threat < 0 || m.zOf(to) !== m.zOf(threat) ||
          Math.max(Math.abs(m.xOf(to) - m.xOf(threat)), Math.abs(m.yOf(to) - m.yOf(threat))) > THREAT_RADIUS), critical ? undefined : id);
        if (s !== null) { p.target = s.tile; p.roomTier = s.tier; p.phase = 'seat'; p.atTable = true; b.targetTile = s.tile; return false; }
      }
      p.phase = 'use';
      // 22 § Crowding: eating and drinking take longer on a crowded tile.
      const slowed = (ticks: number): number => crowdTicks(ticks, ctx.world.services.movement?.crowdPercentAt(at) ?? 100);
      p.until = ctx.tick + (p.need === 'hunger' ? slowed(EAT_TICKS) : p.need === 'thirst' ? slowed(DRINK_TICKS)
        : p.visit !== undefined ? GRAVE_VISIT_TICKS : p.feast === true ? Math.max(1, this.feastUntil(ctx.tick) - ctx.tick) : p.need === 'comfort' ? SIT_TICKS
        : p.need === 'joy' ? HEARTH_VISIT_TICKS : Math.floor(SLEEP_HOURS * TICKS_PER_HOUR * 100 / this.restPercent(ctx, id)));
      p.startedRest = ctx.world.entities.get(id, C.Needs)?.rest ?? 0;
    }
    if (p.need === 'rest' && (ctx.world.entities.get(id, C.Needs)?.rest ?? 0) <= 0) p.until = ctx.tick;
    if (p.hall === true && p.partner === 0 && ctx.tick % TALK_CHECK_TICKS === 0 && !this.talks.has(id)) p.partner = this.hallPartner(ctx, id, at);
    if (ctx.tick < p.until || (p.names === true && this.namesWait()) || (p.embers === true && this.embersWait())) return false;
    if (p.visit !== undefined) {
      this.plans.delete(id);
      this.satWith?.(ctx, id, p.visit, at);
      return true;
    }
    const n = ctx.world.entities.get(id, C.Needs);
    if (n === undefined) { this.cancel(ctx, id); return true; }
    const change = (name: NeedName, relief: number): void => {
      const cur = ctx.world.entities.get(id, C.Needs) ?? n;
      ctx.world.entities.add(id, C.Needs, { ...cur, [name]: clamp(cur[name] - relief) } as Needs);
    };
    // Eating, drinking and sitting in the hearth hall add up to a hearth visit.
    const hearthTime = (ticks: number): void => {
      if (!activityTargets(ctx).hallSet.has(at)) return;
      const total = (this.hearthTicks.get(id) ?? 0) + ticks;
      if (total < HEARTH_VISIT_TICKS) { this.hearthTicks.set(id, total); return; }
      this.hearthTicks.delete(id);
      change('joy', 30); ctx.emit({ type: 'HearthVisited', id });
    };
    const its = items(ctx);
    if (p.need === 'hunger') {
      const item = its?.get(p.itemId);
      if (item !== undefined) {
        const def = its?.def(item.type);
        const meal = def?.category.startsWith('food/meal') ?? false;
        ctx.world.services.items?.consume(p.itemId, 1);
        change('hunger', meal ? 100 : 70);
        // `12` § Operation: `seasoned`, the seasonings' material ids (only when there are any), for 15's thoughts.
        const materials = ctx.registry.table('materials');
        const seasoned = (item.seasoned ?? []).map((m) => materials.byIndex(m)?.id ?? '').filter((m) => m !== '');
        // 14 § Candle stands and lanterns: a meal at a table on a comfort-lit tile is eaten by candlelight.
        const candlelit = p.atTable && (buildings(ctx)?.comfortLightAt(at) ?? false);
        // 14 § Mugs at the table: a seat whose table holds its mug; a feast's serving (§ Feasts).
        const b14 = buildings(ctx);
        const mug = p.atTable && b14 !== null && b14.seatHasMug(b14.at(at));
        const feast = def?.category === FEAST_CATEGORY;
        ctx.emit({ type: 'MealEaten', id, quality: item.quality, atTable: p.atTable, roomTier: p.roomTier,
          stage: item.rotStage, kind: meal ? 'meal' : 'raw', mealType: def?.id ?? '', ...(seasoned.length > 0 ? { seasoned } : {}),
          ...(candlelit ? { candlelit: true } : {}), ...(feast ? { feast: true } : {}), ...(mug ? { mug: true } : {}),
          // 15 § Likes: the chair eaten at, whose table a dwarf may like.
          ...(p.atTable && b14 !== null && b14.at(at) !== 0 ? { seat: b14.at(at) } : {}), walked: p.walked ?? 0 });
        // `10` § Needs: a fine meal relieves joy: a meal of fine quality or better, or a fine or lavish
        // meal or a feast's serving of any quality (T-1404).
        if (meal && (item.quality >= FINE_MEAL_QUALITY || FINE_MEAL_CATEGORIES.includes(def?.category ?? ''))) change('joy', FINE_MEAL_JOY);
        if (p.atTable) {
          // A meal at a table is also a sit in that room.
          const relief = p.roomTier >= 2 ? 40 : activityTargets(ctx).hallSet.has(at) ? 20 : 0;
          if (relief > 0) { change('comfort', relief); ctx.emit({ type: 'Sat', id, roomTier: p.roomTier }); }
        }
        hearthTime(EAT_TICKS);
      }
    } else if (p.need === 'thirst') {
      if (p.itemId !== 0 && p.plant === true) {
        // A cactus eaten for its water: half a drink, and hunger is not relieved.
        const item = its?.get(p.itemId);
        if (item !== undefined) {
          ctx.world.services.items?.consume(p.itemId, 1); change('thirst', CACTUS_THIRST_RELIEF);
          ctx.emit({ type: 'DrankFromPlant', id, material: item.material, walked: p.walked ?? 0 });
        }
      } else if (p.itemId !== 0) {
        const item = its?.get(p.itemId);
        if (item !== undefined) {
          ctx.world.services.items?.consume(p.itemId, 1); change('thirst', 100);
          const group = drinkGroup(ctx, item.material);
          ctx.emit({ type: 'DrankAlcohol', id, material: item.material, quality: item.quality, group, aged: item.age ?? 0, walked: p.walked ?? 0 });
          // `10` § Tipsy: spirits make a dwarf tipsy for `TIPSY_TICKS`; another drink restarts the time.
          if (group === 'spirits') this.tipsyUntil.set(id, ctx.tick + TIPSY_TICKS);
          hearthTime(DRINK_TICKS);
        }
      } else {
        change('thirst', 80);
        ctx.emit({ type: 'DrankWater', id, outdoors: ctx.world.map.hasFlag(at, TileFlag.Outdoor), walked: p.walked ?? 0 });
        hearthTime(DRINK_TICKS);
      }
    } else if (p.need === 'rest') {
      change('rest', n.rest);
      const bed = p.itemId === 0 ? undefined : buildings(ctx)?.get(p.itemId);
      const bedItem = bed?.itemId ?? 0;
      // 10 § Sleeping: the percent slept at, what the bed was made up with, and the bed's type (15's thoughts).
      ctx.emit({ type: 'Slept', id, bedQuality: its?.get(bedItem)?.quality ?? 0, roomTier: p.roomTier,
        onFloor: p.itemId === 0, outdoors: ctx.world.map.hasFlag(at, TileFlag.Outdoor), ownBed: p.ownBed,
        restored: p.startedRest - n.rest, rest: this.restPercent(ctx, id),
        bedding: p.itemId === 0 ? 'none' : (buildings(ctx)?.bedding(p.itemId) ?? 'none'), bedType: bed?.typeId ?? '', walked: p.walked ?? 0 });
    } else if (p.need === 'social') {
      const partner = p.partner;
      if (partner !== 0 && ctx.world.entities.alive(partner) && this.awake(ctx, partner)) this.talked(ctx, id, partner);
    } else if (p.need === 'comfort') {
      change('comfort', p.roomTier >= 2 ? 40 : 20);
      ctx.emit({ type: 'Sat', id, roomTier: p.roomTier, ...(p.wake === undefined ? {} : { wake: p.wake }), ...(p.embers === true ? { embers: true } : {}) });
      hearthTime(SIT_TICKS);
      // The sit was also the talk, with the partner found from the seat, as on a social errand.
      if (p.hall === true && p.partner !== 0 && !this.talks.has(id) && ctx.world.entities.alive(p.partner) && this.awake(ctx, p.partner)) this.talked(ctx, id, p.partner);
      if (p.hall === true && !this.talks.has(id)) {
        // The sit could not relieve everything (nobody to talk to): do not come straight back.
        const after = ctx.world.entities.get(id, C.Needs);
        if (after !== undefined && (['social', 'comfort', 'joy'] as const).some((need) => after[need] >= leisureMark(ctx, id, need))) {
          this.hallRetryUntil.set(id, ctx.tick + LEISURE_RETRY_TICKS);
        }
      }
    } else if (p.need === 'joy') {
      if (p.fire === undefined) {
        change('joy', 30); ctx.emit({ type: 'HearthVisited', id });
      } else if (ctx.readers.of<BuildingsReader>('14').pyresBurning().includes(p.fire)) {
        // Who comes when it has burnt out has seen nothing, and may come to the next.
        change('joy', 30); ctx.emit({ type: 'PyreWatched', id, buildingId: p.fire, tile: at });
      }
    }
    this.plans.delete(id);
    // A talk in passing that began over the meal, the drink or the seat is finished before leaving.
    if (p.need !== 'rest' && p.need !== 'social' && this.linger(ctx, id, b)) return false;
    return true;
  }
}
