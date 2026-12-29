/**
 * `03` § Discovery, the far shore (T-1785): lakes and rock cut a cavern's ground into pieces, and the hall comes down to
 * one. Where another piece is nearest, and what it would take to reach it. Reads only, draws nothing.
 */
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { PathingReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { cavernOver } from './api';
import { cavernGround, onCavernGround } from './cavern-way';
import { FAR_SHORE_LANDING, FAR_SHORE_LEAST, FAR_SHORE_MOST } from './constants';

/** A way that could be made to another piece of a cavern: its first tile, the ground it leads to, and the floors to lay and tiles of rock to dig. */
export interface FarShore {
  readonly cavern: number;
  readonly at: TileIndex;
  readonly shore: TileIndex;
  readonly floors: number;
  readonly rock: number;
}

/**
 * The nearest other piece of a cavern's ground, `FAR_SHORE_LEAST` tiles of it or more, that the player can see, from the
 * piece the hall stands on (`hall`, a walker label): over water and through natural rock on the level of the ground, at
 * most `FAR_SHORE_MOST` tiles. Null with none.
 */
export function farShoreOf(map: Map3D, pathing: PathingReader, cavern: number, hall: number): FarShore | null {
  const ways: Way[] = [];
  const pieces = cavernGround(map, pathing, cavern, (tile, label) => { if (label === hall) ways.push({ tile, from: null, steps: 0 }); });
  if (!pieces.has(hall) || ![...pieces].some(([label, tiles]) => label !== hall && tiles >= FAR_SHORE_LEAST)) return null;
  // The hall walks this every hour that somebody is down there: marks of bytes, and nothing asked twice.
  const met = new Uint8Array(map.tileCount);
  for (const { tile } of ways) met[tile] = 1;
  const { w } = map;
  const beside = [-w, -1, 1, w, -w - 1, -w + 1, w - 1, w + 1];
  const passes = [true, true, true, true];
  for (let k = 0; k < ways.length; k += 1) {
    const way = ways[k] as Way;
    for (let side = 0; side < beside.length; side += 1) {
      const to = way.tile + (beside[side] as number);
      if (side < 4) passes[side] = clear(map, to);
      // The way may go cornerwise as a walk does (22 § Edges), past no rock.
      else if (!passes[side < 6 ? 0 : 3] || !passes[side % 2 === 0 ? 1 : 2]) continue;
      if (!map.validIndex(to) || met[to] === 1) continue;
      if (way.steps > 0) {
        const label = pathing.labelOf(to, 'walker');
        if (label !== hall && (pieces.get(label) ?? 0) >= FAR_SHORE_LEAST && map.hasFlag(to, TileFlag.Discovered) && onCavernGround(map, to, cavern)) {
          let [at, floors, rock] = [way.tile, 0, 0];
          for (let s: Way = way; s.from !== null; s = s.from) {
            at = s.tile;
            if (map.kindAt(s.tile) === TileKind.Open) floors += 1;
            else rock += 1;
          }
          return { cavern, at, shore: to, floors, rock };
        }
      }
      if (way.steps >= FAR_SHORE_MOST || !crossable(map, to, cavern)) continue;
      met[to] = 1;
      ways.push({ tile: to, from: way, steps: way.steps + 1 });
    }
  }
  return null;
}

/** A tile come to from the hall's ground, and the one before it. */
interface Way { readonly tile: TileIndex; readonly from: Way | null; readonly steps: number }

/** Whether a tile lies on the far shore named: natural ground of the cavern, no more than `FAR_SHORE_LANDING` steps of such ground from where the way comes to it. */
export function onFarShore(map: Map3D, far: Pick<FarShore, 'cavern' | 'shore'>, tile: TileIndex): boolean {
  if (map.zOf(tile) !== map.zOf(far.shore) || Math.max(Math.abs(map.xOf(tile) - map.xOf(far.shore)), Math.abs(map.yOf(tile) - map.yOf(far.shore))) > FAR_SHORE_LANDING) return false;
  const land = (t: TileIndex): boolean => map.validIndex(t) && onCavernGround(map, t, far.cavern) && !map.hasFlag(t, TileFlag.Constructed);
  if (!land(tile)) return false;
  const steps = new Map<TileIndex, number>([[far.shore, 0]]);
  for (const [t, d] of steps) {
    if (t === tile) return true;
    if (d < FAR_SHORE_LANDING) for (const n of map.neighbors8(t)) if (!steps.has(n) && land(n)) steps.set(n, d + 1);
  }
  return false;
}

/**
 * Whether the far shore is joined to the ground the way to it starts from, whatever door stands shut between that and the
 * hall: the price is paid. The way's first tile lies on, or beside, ground of one walk alone, the shore's.
 */
export function farShoreJoined(map: Map3D, pathing: PathingReader, far: Pick<FarShore, 'at' | 'shore'>): boolean {
  const there = pathing.labelOf(far.shore, 'walker');
  const labels = new Set([far.at, ...map.neighbors8(far.at).filter((n) => n >= 0)].map((t) => pathing.labelOf(t, 'walker')));
  labels.delete(0);
  return labels.size === 1 && labels.has(there);
}

/** Whether a step cornerwise may go past a tile. */
function clear(map: Map3D, t: TileIndex): boolean {
  const kind = map.validIndex(t) ? map.kindAt(t) : TileKind.Wall;
  return kind !== TileKind.Wall && kind !== TileKind.Tree && kind !== TileKind.Boulder && kind !== TileKind.Fortification;
}

/** A tile that a floor could be laid over, the cavern's air over its lake, or natural rock that a miner could dig. */
function crossable(map: Map3D, t: TileIndex, cavern: number): boolean {
  if (map.xOf(t) < 1 || map.yOf(t) < 1 || map.xOf(t) > map.w - 2 || map.yOf(t) > map.h - 2) return false;
  const kind = map.kindAt(t);
  if (kind === TileKind.Open) return map.fluidLevelAt(t) === 0 && map.hasFlag(t, TileFlag.Discovered) && cavernOver(map, t) === cavern;
  return kind === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed) && !map.isVaultStoneAt(t);
}
