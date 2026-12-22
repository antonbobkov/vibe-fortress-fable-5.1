/**
 * 14 § Constructions, A span of floor: a floor over open space (a bridge over a river or a channel)
 * that ends at a grown tree leads nowhere until the tree is felled. Placing such a floor says so,
 * and the Jobs panel's no-path help names the bridge when the job lies past it (`panels.md` § Jobs).
 */

import { TileKind } from '@core/map3d';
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

function treeName(registry: Registry, map: MapReader, tree: TileIndex): string {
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
 * water (a river's bed, its water in it). Ground is a floor over rock.
 */
function bridgeFloor(map: MapReader, t: TileIndex, x: number, y: number, z: number): boolean {
  if (map.kindAt(t) !== TileKind.Floor || z === 0) return false;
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

/** The walker labels of a tile and its 26 neighbours that a walker stands on. */
function labelsAround(readers: ReaderSet, tile: TileIndex, skip?: TileIndex): Set<number> {
  const map = readers.map;
  const out = new Set<number>();
  const { x, y, z } = map.unpack(tile);
  for (let dz = -1; dz <= 1; dz += 1) {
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

/**
 * The built bridge whose tree landing stands between the fortress and `tile` (a job's place): the
 * tree's other side (its neighbours but the bridge's floor) is walked to from where the job is, and
 * the bridge's floor is not. Null when none is.
 */
export function bridgeBlocking(registry: Registry, readers: ReaderSet, tile: TileIndex): TreeLanding | null {
  const map = readers.map;
  if (!readers.has('pathing') || tile < 0 || tile >= map.w * map.h * map.d) return null;
  const at = labelsAround(readers, tile);
  if (at.size === 0) return null;
  for (const landing of builtTreeLandings(registry, readers)) {
    if (at.has(readers.pathing.labelOf(landing.floor, 'walker'))) continue;
    const beyond = labelsAround(readers, landing.tree, landing.floor);
    beyond.delete(readers.pathing.labelOf(landing.floor, 'walker'));
    for (const label of beyond) if (at.has(label)) return landing;
  }
  return null;
}
