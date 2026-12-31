import { C } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import { isBodiless } from '@core/species-flags';
import type { InitContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { hatchCrossed } from '@systems/buildings/gate-sides';
import { isShelterBarrier } from '@systems/dwarves/shelter';
import { RETREAT_SEARCH_LIMIT } from './constants';

const NO_FIRE = (): boolean => false;
const NOT_TAKEN = (): boolean => false;
/** A sort key of (distance, tile index) in one number: above every tile index of a map (2^30). */
const TILE_KEY = 2 ** 30;

/**
 * The ground {@link shelterTile} searches, by tile: which of its six face neighbours a walker may stand on (a bit each, in the
 * order of `Map3D.neighbors`, and `BESIDE_KNOWN`), and the search that last came to it. `steps`: from a tile to each of the six.
 */
interface Ground {
  writes: number;
  readonly beside: Uint8Array;
  readonly seen: Uint32Array;
  readonly steps: readonly number[];
  search: number;
}
const BESIDE_KNOWN = 0x80;

/**
 * By map, kept while its `wayWrites` stand: at the start of an alarm every dwarf of a hall whose hearth hall is full searches the
 * same ground, in one tick. Derived, never saved.
 */
const grounds = new WeakMap<Map3D, Ground>();

function groundOf(map: Map3D): Ground {
  let ground = grounds.get(map);
  if (ground === undefined) grounds.set(map, (ground = {
    writes: map.wayWrites, beside: new Uint8Array(map.tileCount), seen: new Uint32Array(map.tileCount), steps: [-1, 1, -map.w, map.w, -map.w * map.h, map.w * map.h], search: 0,
  }));
  if (ground.writes !== map.wayWrites) {
    ground.beside.fill(0);
    ground.writes = map.wayWrites;
  }
  ground.search += 1;
  return ground;
}

/** The hearth hall's tiles on which no creature stands that holds its tile (`free`), and, of the others, those with one alone, by who it is. */
interface HallPlaces { readonly key: string; readonly hall: readonly TileIndex[]; readonly free: readonly TileIndex[]; readonly own: ReadonlyMap<EntityId, TileIndex> }

/** By map, kept while no creature moves, comes, goes or changes and the hall is the same: a full hall is asked by every dwarf who shelters elsewhere. Derived, never saved. */
const places = new WeakMap<Map3D, HallPlaces>();

function hallPlaces(ctx: InitContext, hall: readonly TileIndex[]): HallPlaces {
  const { entities, map } = ctx.world;
  const key = `${entities.revision(C.Position)}|${entities.revision(C.Creature)}`;
  const kept = places.get(map);
  if (kept?.key === key && kept.hall.length === hall.length && kept.hall.every((t, k) => t === hall[k])) return kept;
  const free: TileIndex[] = [];
  const own = new Map<EntityId, TileIndex>();
  for (const tile of hall) {
    let who = 0;
    let n = 0;
    ctx.readers.spatial.eachAt(tile, (id) => {
      if (!entities.has(id, C.Creature) || isBodiless(entities, id)) return;
      who = id;
      n += 1;
    });
    if (n === 0) free.push(tile);
    else if (n === 1) own.set(who, tile);
  }
  const found = { key, hall, free, own };
  places.set(map, found);
  return found;
}

/**
 * The tile a civilian shelters at (19 § Hearth alert retreat). `kept` is the tile it sheltered at
 * so far: with no hall reachable it is kept while the dwarf still reaches it. A tile `underFire` (in a
 * hostile shooter's line of fire) is taken only when no shelter out of the fire is found. `taken` says
 * whether another dwarf shelters at a tile.
 */
export function retreatTile(ctx: InitContext, dwarfId: EntityId, kept: TileIndex = -1, underFire: (tile: TileIndex) => boolean = NO_FIRE,
  taken: (tile: TileIndex) => boolean = NOT_TAKEN): TileIndex {
  const safe = shelterTile(ctx, dwarfId, kept, underFire, taken);
  return safe >= 0 || underFire === NO_FIRE ? safe : shelterTile(ctx, dwarfId, kept, NO_FIRE, taken);
}

function shelterTile(ctx: InitContext, dwarfId: EntityId, kept: TileIndex, underFire: (tile: TileIndex) => boolean, taken: (tile: TileIndex) => boolean): TileIndex {
  const pos = ctx.world.entities.get(dwarfId, C.Position);
  if (pos === undefined || !ctx.readers.has('14')) return -1;
  const map = ctx.world.map;
  const from = map.index(pos.x, pos.y, pos.z);
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const path = ctx.readers.pathing;
  const distance = (a: TileIndex): number => Math.max(Math.abs(map.xOf(a) - pos.x), Math.abs(map.yOf(a) - pos.y)) + 6 * Math.abs(map.zOf(a) - pos.z);
  // The nearest hall tile (ties by index) that is out of the fire, reached, and held by no other creature:
  // the tiles in that order, the first that passes (T-1434; the tests are the costly part).
  const hall = buildings.hearthHallTiles();
  const { free, own } = hallPlaces(ctx, hall);
  const mineAlone = own.get(dwarfId);
  const open = mineAlone === undefined ? free : [...free, mineAlone];
  const order = Float64Array.from(open, (tile) => distance(tile) * TILE_KEY + tile);
  order.sort();
  for (const key of order) {
    const tile = key % TILE_KEY;
    if (!underFire(tile) && path.passable(tile, 'walker') && path.reachable(from, tile, 'walker')) return tile;
  }
  if (kept >= 0 && map.validIndex(kept) && !underFire(kept) && path.passable(kept, 'walker') && !map.hasFlag(kept, TileFlag.Outdoor) &&
    !isShelterBarrier(buildings, kept) && path.reachable(from, kept, 'walker')) return kept;
  const ground = groundOf(map);
  const { beside, seen, steps, search } = ground;
  seen[from] = search;
  const queue: TileIndex[] = [from];
  const doorsTo: number[] = [0];
  let best = -1;
  let bestDistance = Infinity;
  // The hall is reached but has no tile for the dwarf, shot into from end to end or full: a tile near it out of
  // the fire shelters, with no door between too, one no other dwarf shelters at before one that has company.
  const hallReached = hall.some((tile) => path.passable(tile, 'walker') && path.reachable(from, tile, 'walker'));
  let near = -1;
  let nearKey = Infinity;
  // A shelter is never farther out from the hearth than the dwarf, counted in the alert's doors: those doors are
  // about to lock, and once sent every dwarf of a hall under fire out to the cavern side of one, where it shut them.
  // Looked up only once a tile passes every other test (one search a tick, 14's).
  let layers: ReadonlyMap<TileIndex, number> | null | undefined;
  let mine = Infinity;
  const layerOf = (tile: TileIndex): number => layers?.get(tile) ?? Infinity;
  const notFartherOut = (tile: TileIndex): boolean => {
    if (layers === undefined) {
      layers = buildings.alertLayers();
      // In an alert door's own doorway the dwarf has the inner side's count.
      mine = buildings.doorAt(from) ? Math.min(...map.neighbors(from).map(layerOf)) : layerOf(from);
    }
    return layers === null || layerOf(tile) <= mine;
  };
  // The search steps between face neighbours, through a floor or a roof as well as by stairs, so a tile it
  // finds is taken only when a walker reaches it: a dwarf shut out by a locked gate found the halls under
  // its feet and stood outside the gate "Retreating" toward them, sheltered by nothing (T-883). A dwarf on a
  // tile with no walker region (one walled in on it, or dug out this tick and not yet labelled) is not
  // judged by it.
  const region = path.labelOf(from, 'walker');
  // A hatch that locks with the alert is a door between two levels.
  const lids = new Set(buildings.alertHatches());
  const through = (a: TileIndex, b: TileIndex): boolean => buildings.doorAt(b) || (lids.size > 0 && lids.has(hatchCrossed(map, a, b)));
  for (let cursor = 0; cursor < queue.length && cursor < RETREAT_SEARCH_LIMIT; cursor += 1) {
    const at = queue[cursor] as TileIndex;
    const doors = doorsTo[cursor] as number;
    // The costly tests are made only of a tile that would be nearer than the one found (company puts a tile off, never forward).
    const d = distance(at);
    const nearer = doors > 0 && at !== from && (d < bestDistance || (d === bestDistance && at < best));
    if ((nearer || (hallReached && (d < nearKey || (d === nearKey && at < near)))) && !map.hasFlag(at, TileFlag.Outdoor) && !isShelterBarrier(buildings, at) &&
        !underFire(at) && (region === 0 || path.labelOf(at, 'walker') === region) && notFartherOut(at)) {
      if (nearer) { best = at; bestDistance = d; }
      const key = (taken(at) ? 2 ** 20 : 0) + d;
      if (hallReached && (key < nearKey || (key === nearKey && at < near))) { near = at; nearKey = key; }
    }
    let open = beside[at] as number;
    if (open === 0) {
      open = BESIDE_KNOWN;
      for (const tile of map.neighbors(at)) if (path.passable(tile, 'walker') && map.kindAt(tile) !== TileKind.Open) open |= 1 << steps.indexOf(tile - at);
      beside[at] = open;
    }
    for (let k = 0; k < 6; k += 1) {
      const tile = at + (steps[k] as number);
      if ((open & (1 << k)) === 0 || seen[tile] === search) continue;
      seen[tile] = search;
      queue.push(tile);
      doorsTo.push(doors + (through(at, tile) ? 1 : 0));
    }
  }
  if (best >= 0) return best;
  if (near >= 0) return near;
  if (!underFire(from) && shutRoom(ctx, buildings, from)) return from;
  const bedroom = buildings.bedroomOf(dwarfId);
  const zone = bedroom === 0 ? undefined : buildings.zone(bedroom);
  const tiles = zone?.tiles.filter((tile) => !underFire(tile) && path.reachable(from, tile, 'walker')) ?? [];
  tiles.sort((a, b) => distance(a) - distance(b) || a - b);
  return tiles[0] ?? -1;
}

/**
 * Whether a dwarf already stands in a room the alert shuts (19 § Hearth alert retreat, step 2): its tile
 * is not `outdoor` and not a door, hatch, floodgate or drawbridge tile, and the indoor tiles it walks to
 * from there without passing one of those (within `RETREAT_SEARCH_LIMIT` tiles) reach at least one door,
 * every door they reach is `lock_on_alert` or `locked` (a hatch that locks with the alert is such a door), and none of them steps straight onto an `outdoor`
 * tile. A hatch shuts only the stair or ramp under it: a dwarf walks over it on its level, and so do raiders.
 * A room with a door that never locks, or an open way out, is not shut, and the dwarf keeps the
 * freedom of one with no shelter.
 */
function shutRoom(ctx: InitContext, buildings: BuildingsReader, from: TileIndex): boolean {
  const map = ctx.world.map;
  const path = ctx.readers.pathing;
  if (map.hasFlag(from, TileFlag.Outdoor) || isShelterBarrier(buildings, from)) return false;
  const seen = new Set<TileIndex>([from]);
  const queue: TileIndex[] = [from];
  const lids = new Set(buildings.alertHatches());
  const hatches = new Set(buildings.byTag('hatch').flatMap((id) => { const b = buildings.get(id); return b?.state === 'built' ? [b.origin] : []; }));
  let doors = 0;
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    if (cursor >= RETREAT_SEARCH_LIMIT) return false;
    const at = queue[cursor] as TileIndex;
    // The doors beside it, and the lids over it and under it: a locked one is no step at all.
    for (const tile of map.neighbors(at)) {
      const crossed = hatchCrossed(map, at, tile);
      if (crossed >= 0) {
        if (lids.has(crossed)) doors += 1;
      } else if (buildings.doorAt(tile)) {
        // A door counts whether or not the alert has locked it yet; the alert locks only `lock_on_alert`.
        const mode = buildings.mechanismState(buildings.at(tile));
        if (mode !== 'lock_on_alert' && mode !== 'locked') return false;
        doors += 1;
      } else if (lids.has(tile) && map.kindAt(tile) === TileKind.Open) {
        // Over a ramp the hatch lies on the hole itself, which nobody walks over: a step to it is the way down.
        doors += 1;
      }
    }
    for (const [tile] of path.edges(at, 'walker')) {
      if (seen.has(tile) || hatches.has(hatchCrossed(map, at, tile))) continue;
      if (!hatches.has(tile) && isShelterBarrier(buildings, tile)) continue;
      if (map.hasFlag(tile, TileFlag.Outdoor)) return false;
      seen.add(tile);
      queue.push(tile);
    }
  }
  return doors > 0;
}
