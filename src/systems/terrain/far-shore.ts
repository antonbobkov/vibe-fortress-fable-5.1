/**
 * `03` § Discovery, the far shore (T-1785): lakes and rock cut a cavern's ground into pieces, and the hall comes down to
 * one. Where another piece is nearest, and what it would take to reach it. Reads only, draws nothing.
 */
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { PathingReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { CAVERN_BANDS, CAVERN_GROUND_BELOW, cavernOver } from './api';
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
  const pieces = cavernGround(map, pathing, cavern);
  if (!pieces.has(hall)) return null;
  const level = map.w * map.h;
  const [low] = CAVERN_BANDS[cavern] as readonly [number, number];
  const from = new Map<TileIndex, TileIndex>();
  const cost = new Map<TileIndex, number>();
  for (let t = Math.max(0, low - CAVERN_GROUND_BELOW) * level; t < low * level; t += 1) {
    if (map.kindAt(t) === TileKind.Floor && pathing.labelOf(t, 'walker') === hall && onCavernGround(map, t, cavern)) cost.set(t, 0);
  }
  const seen = (t: TileIndex): boolean => map.hasFlag(t, TileFlag.Discovered);
  for (const [t, d] of cost) {
    const [n, w, e, so] = [t - map.w, t - 1, t + 1, t + map.w];
    // The way may go cornerwise as a walk does (22 § Edges), past no rock.
    const past = (a: TileIndex, b: TileIndex): boolean => clear(map, a) && clear(map, b);
    for (const to of [n, w, e, so, ...(past(n, w) ? [n - 1] : []), ...(past(n, e) ? [n + 1] : []), ...(past(so, w) ? [so - 1] : []), ...(past(so, e) ? [so + 1] : [])]) {
      if (!map.validIndex(to) || cost.has(to)) continue;
      const label = pathing.labelOf(to, 'walker');
      if (d > 0 && label !== hall && (pieces.get(label) ?? 0) >= FAR_SHORE_LEAST && seen(to) && onCavernGround(map, to, cavern)) {
        let [at, floors, rock] = [t, 0, 0];
        for (let s = t; (cost.get(s) as number) > 0; s = from.get(s) as TileIndex) {
          at = s;
          if (map.kindAt(s) === TileKind.Open) floors += 1;
          else rock += 1;
        }
        return { cavern, at, shore: to, floors, rock };
      }
      if (d >= FAR_SHORE_MOST || !crossable(map, to, cavern)) continue;
      cost.set(to, d + 1);
      from.set(to, t);
    }
  }
  return null;
}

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
