/**
 * 14 § Constructions, A span of floor: a floor over open space (a bridge over a river or a channel)
 * that ends at a grown tree leads nowhere until the tree is felled. Placing such a floor says so,
 * and the Jobs panel's no-path help names the bridge when the job lies past it (`panels.md` § Jobs).
 */

import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { MapReader, ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { Registry } from '@core/registry';

/** The four same-level directions, in the order the landing is looked for. */
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** A floor over open space whose way off it is a tree: the floor, the tree and the tree's name ("willow"). */
export interface TreeLanding {
  readonly floor: TileIndex;
  readonly tree: TileIndex;
  readonly name: string;
}

/** A tile a walker comes onto the span from: one of the span, ground or a built way, or a construction planned on open space. */
function crossable(map: MapReader, span: ReadonlySet<TileIndex>, t: TileIndex): boolean {
  if (span.has(t)) return true;
  const kind = map.kindAt(t);
  if (kind === TileKind.Open) return map.buildingAt(t) !== 0;
  return kind === TileKind.Floor || kind === TileKind.Ramp || kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown;
}

export function treeName(registry: Registry, map: MapReader, tree: TileIndex): string {
  return registry.table<{ id: string; name?: string }>('materials').byIndex(map.materialAt(tree))?.name ?? '';
}

/**
 * The first tree a span of floor over open space lands on: a grown tree beside one of the span's
 * tiles, on the same level, with a way onto the span straight across from it (the near bank, or the
 * span going on). `span` is the floors' tiles, planned (still open) or built (a floor with open space
 * under it); the others are ignored. Null when none does.
 */
export function treeLanding(registry: Registry, map: MapReader, span: readonly TileIndex[]): TreeLanding | null {
  const tiles = new Set(span);
  for (const floor of span) {
    const { x, y, z } = map.unpack(floor);
    for (const [dx, dy] of SIDES) {
      if (!map.inBounds(x + dx, y + dy, z) || !map.inBounds(x - dx, y - dy, z)) continue;
      const tree = map.index(x + dx, y + dy, z);
      if (map.kindAt(tree) !== TileKind.Tree || !crossable(map, tiles, map.index(x - dx, y - dy, z))) continue;
      return { floor, tree, name: treeName(registry, map, tree) };
    }
  }
  return null;
}

/**
 * Whether a tile is a built floor over open space (a bridge's floor): a floor over open air, or over
 * water (a river's bed, its water in it). Ground is a floor over rock, and a cavern's own floor over a hollow is none (T-1807).
 */
function bridgeFloor(map: MapReader, t: TileIndex, x: number, y: number, z: number): boolean {
  if (map.kindAt(t) !== TileKind.Floor || z === 0 || (map.flagsAt(t) & TileFlag.Constructed) === 0) return false;
  const below = map.index(x, y, z - 1);
  const under = map.kindAt(below);
  return under === TileKind.Open || (under === TileKind.Floor && map.fluidLevelAt(below) > 0);
}

/** The built bridges' tree landings, read once per connectivity revision. */
const landings = new WeakMap<MapReader, { revision: number; found: TreeLanding[] }>();

function builtTreeLandings(registry: Registry, readers: ReaderSet): TreeLanding[] {
  const map = readers.map;
  const revision = readers.pathing.connectivityRevision();
  const cached = landings.get(map);
  if (cached !== undefined && cached.revision === revision) return cached.found;
  const found: TreeLanding[] = [];
  for (let z = 1; z < map.d; z += 1) {
    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        const t = map.index(x, y, z);
        if (!bridgeFloor(map, t, x, y, z)) continue;
        // A bridge's floors run on beside it: the whole span counts as the way across.
        const span = [t];
        for (const [dx, dy] of SIDES) {
          if (!map.inBounds(x + dx, y + dy, z)) continue;
          const n = map.index(x + dx, y + dy, z);
          if (bridgeFloor(map, n, x + dx, y + dy, z)) span.push(n);
        }
        const landing = treeLanding(registry, map, span);
        if (landing !== null && landing.floor === t) found.push(landing);
      }
    }
  }
  landings.set(map, { revision, found });
  return found;
}

/** The walker labels of a tile and its 26 neighbours that a walker stands on, or of those on its own level (`rise` 0). */
function labelsAround(readers: ReaderSet, tile: TileIndex, skip?: TileIndex, rise = 1): Set<number> {
  const map = readers.map;
  const out = new Set<number>();
  const { x, y, z } = map.unpack(tile);
  for (let dz = -rise; dz <= rise; dz += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!map.inBounds(x + dx, y + dy, z + dz)) continue;
        const n = map.index(x + dx, y + dy, z + dz);
        if (n === skip) continue;
        const label = readers.pathing.labelOf(n, 'walker');
        if (label !== 0) out.add(label);
      }
    }
  }
  return out;
}

/** The walker label where most of the dwarves stand, which is the hall's; 0 when nobody stands anywhere. */
function hallLabel(readers: ReaderSet): number {
  const count = new Map<number, number>();
  for (const id of readers.entities.with(C.Labors)) {
    const p = readers.entities.get(id, C.Position);
    const label = p === undefined ? 0 : readers.pathing.labelOf(readers.map.index(p.x, p.y, p.z), 'walker');
    if (label !== 0) count.set(label, (count.get(label) ?? 0) + 1);
  }
  let best = 0;
  count.forEach((n, label) => { if (n > (count.get(best) ?? 0) || (n === count.get(best) && label < best)) best = label; });
  return best;
}

/** Whether the ground round a job's place is joined to where most of the dwarves are: a walk there failed for something the labels do not see. */
export function joinedToHall(readers: ReaderSet, tile: TileIndex): boolean {
  if (!readers.has('pathing') || tile < 0) return false;
  const home = hallLabel(readers);
  return home !== 0 && labelsAround(readers, tile, undefined, 0).has(home);
}

/**
 * The built bridge whose tree landing stands between the fortress and `tile` (a job's place): the
 * hall walks onto the bridge's floor and not to the job, and the tree's other side (its neighbours
 * but that floor) is walked to from where the job is. Null when none is (T-1807).
 */
export function bridgeBlocking(registry: Registry, readers: ReaderSet, tile: TileIndex): TreeLanding | null {
  const map = readers.map;
  if (!readers.has('pathing') || tile < 0 || tile >= map.w * map.h * map.d) return null;
  const at = labelsAround(readers, tile);
  const home = hallLabel(readers);
  if (at.size === 0 || joinedToHall(readers, tile)) return null;
  for (const landing of builtTreeLandings(registry, readers)) {
    if (readers.pathing.labelOf(landing.floor, 'walker') !== home) continue;
    const beyond = labelsAround(readers, landing.tree, landing.floor);
    beyond.delete(readers.pathing.labelOf(landing.floor, 'walker'));
    for (const label of beyond) if (at.has(label)) return landing;
  }
  return null;
}
