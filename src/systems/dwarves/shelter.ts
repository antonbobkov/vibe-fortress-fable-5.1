/**
 * The shelter of a civilian under a `hearth` alert (10 § Behavior selection, step 2), shared by the
 * dwarf brain (10) and the job board (11) so that both read one area.
 */
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { RETREAT_SEARCH_LIMIT } from '@systems/defense/constants';
import { COLD_INJURY_C } from '@systems/materials/constants';
import { CIVILIAN_FLEE_NODE_LIMIT, COLD_SHELTER_C } from './constants';

/** Whether a door, hatch, floodgate or drawbridge stands on the tile: the shelter ends there. */
export function isShelterBarrier(buildings: BuildingsReader | undefined, tile: TileIndex): boolean {
  if (buildings === undefined) return false;
  if (buildings.doorAt(tile)) return true;
  const id = buildings.at(tile);
  if (id === 0) return false;
  const state = buildings.mechanismState(id);
  return state !== '' && state !== 'on' && state !== 'off';
}

/**
 * A shelter's area as a test of tiles. `shared`: the hearth hall's, one function for every civilian
 * sheltering in the same hall, so 11 may key what it works out for one of them by it (T-1467). `tiles`: the
 * tiles it answers true for, which never change, so that 13 may look only where they lie (T-1796).
 */
export type ShelterArea = ((tile: TileIndex) => boolean) & { shared?: true; tiles?: ReadonlySet<TileIndex> };

/** Made here, apart from the search: a function made there would keep the whole world that was searched, and the last one is kept. */
function areaOf(tiles: ReadonlySet<TileIndex>): ShelterArea {
  return (tile) => tiles.has(tile);
}

/** The last hearth hall's area, by its tiles: the same tiles give the same function. Derived; not saved. */
let hallMemo: { tiles: readonly TileIndex[]; set: ReadonlySet<TileIndex>; inside: ShelterArea } | null = null;

/**
 * The areas round the shelters outside the hearth hall, by their tiles, while the map's `wayWrites` stand: a dwarf in one asks
 * each tick. `rooms`: by each of its tiles, an area that ends before the limit: it is the same from all of them, since
 * every step in it can be taken back. Derived; not saved.
 */
const areas = new WeakMap<Map3D, { writes: number; readonly byShelter: Map<TileIndex, ShelterArea>; readonly rooms: Map<TileIndex, ShelterArea> }>();

/**
 * The tiles a civilian sheltering at `shelter` is sheltered by: the hearth hall when `shelter` is
 * one of its tiles, else the indoor tiles around `shelter` that a dwarf walks to along the walker
 * graph (a level changes only by stairs or a ramp) without passing a door, hatch, floodgate or
 * drawbridge, within `CIVILIAN_FLEE_NODE_LIMIT` tiles.
 */
export function shelterArea(map: Map3D, readers: ReaderSetLike, shelter: TileIndex): ShelterArea {
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : undefined;
  const hallTiles = buildings?.hearthHallTiles() ?? [];
  const known = hallMemo;
  if (known !== null && known.tiles.length === hallTiles.length && known.tiles.every((t, k) => t === hallTiles[k])) {
    if (known.set.has(shelter)) return known.inside;
  } else {
    const set = new Set<TileIndex>(hallTiles);
    const inside = areaOf(set);
    inside.shared = true;
    inside.tiles = set;
    hallMemo = { tiles: hallTiles, set, inside };
    if (set.has(shelter)) return inside;
  }
  let kept = areas.get(map);
  if (kept === undefined || kept.writes !== map.wayWrites) areas.set(map, (kept = { writes: map.wayWrites, byShelter: new Map(), rooms: new Map() }));
  const before = kept.byShelter.get(shelter) ?? kept.rooms.get(shelter);
  if (before !== undefined) return before;
  const barrier = (tile: TileIndex): boolean => isShelterBarrier(buildings, tile);
  const area = new Set<TileIndex>([shelter]);
  const queue = [shelter];
  const steps = readers.pathing.searchEdges('walker');
  const visit = (next: TileIndex): void => {
    if (area.has(next) || map.hasFlag(next, TileFlag.Outdoor) || barrier(next)) return;
    area.add(next);
    queue.push(next);
  };
  for (let cursor = 0; cursor < queue.length && area.size < CIVILIAN_FLEE_NODE_LIMIT; cursor += 1) steps(queue[cursor] as TileIndex, visit);
  const inside = areaOf(area);
  inside.tiles = area;
  kept.byShelter.set(shelter, inside);
  // A shelter that is itself no such tile (under the sky, a doorway, one that nobody may step onto) is in its own area alone.
  if (area.size < CIVILIAN_FLEE_NODE_LIMIT && !map.hasFlag(shelter, TileFlag.Outdoor) && !barrier(shelter) && readers.pathing.passable(shelter, 'walker')) {
    for (const tile of area) kept.rooms.set(tile, inside);
  }
  return inside;
}

/**
 * 10 § Behavior selection, step 9, *Out of the cold*: the tile a dwarf idles and sleeps on the floor
 * at in place of the wagon while the wagon's tile is colder than `COLD_SHELTER_C`, which keeps a night
 * out of 17's frostbite (below `COLD_INJURY_C`, ten degrees colder): the
 * first covered floor tile with no building on it that a walker reaches from the wagon, breadth first
 * along the walker graph by step count, within `RETREAT_SEARCH_LIMIT` tiles. The wagon itself while it
 * is warmer, and when no such tile is found.
 */
export function wagonOutOfCold(map: Map3D, readers: ReaderSetLike, wagon: TileIndex): TileIndex {
  if (wagon < 0 || !map.validIndex(wagon) || !readers.has('05')) return wagon;
  if (!map.hasFlag(wagon, TileFlag.Outdoor)) return wagon;
  if (readers.of<{ temperatureAt(i: TileIndex): number }>('05').temperatureAt(wagon) >= COLD_SHELTER_C) return wagon;
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : undefined;
  const seen = new Set<TileIndex>([wagon]);
  const queue = [wagon];
  for (let cursor = 0; cursor < queue.length && cursor < RETREAT_SEARCH_LIMIT; cursor += 1) {
    const tile = queue[cursor] as TileIndex;
    if (tile !== wagon && !map.hasFlag(tile, TileFlag.Outdoor) && map.kindAt(tile) === TileKind.Floor && (buildings?.at(tile) ?? 0) === 0) return tile;
    for (const [next] of readers.pathing.edges(tile, 'walker')) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return wagon;
}

/** 10 § Behavior selection, step 7, *Warming up*: whether a tile is out in a cold that bites: outdoors, and below 17's `COLD_INJURY_C`. */
export function bitingCold(map: Map3D, readers: ReaderSetLike, tile: TileIndex): boolean {
  if (tile < 0 || !map.hasFlag(tile, TileFlag.Outdoor) || !readers.has('05')) return false;
  return readers.of<{ temperatureAt(i: TileIndex): number }>('05').temperatureAt(tile) < COLD_INJURY_C;
}
