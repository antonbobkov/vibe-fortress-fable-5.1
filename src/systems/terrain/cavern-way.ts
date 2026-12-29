/**
 * `03` § Discovery, a cavern open or shut (T-1766): whether the hall and a cavern's own ground are one walk, asked of
 * the map as it stands. A shelf up a cavern's wall is no ground: nothing comes up from it. Reads only, draws nothing.
 */
import { TileKind, type Map3D } from '@core/map3d';
import type { PathingReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import { CAVERN_BANDS, CAVERN_GROUND_BELOW, cavernOver } from './api';
import { CAVERN_GROUND_LEAST } from './constants';

/** What the questions read of the world: the map, its walks, and where the fortress's dwarves stand. */
export interface HallView {
  readonly map: Map3D;
  readonly pathing: PathingReader;
  readonly dwarves: () => readonly EntityId[];
  readonly tileOf: (id: EntityId) => TileIndex;
}

/**
 * Whether a tile is a cavern's own ground: a floor under its band with two levels of the cavern's air over it. Worldgen
 * lays a cavern's floor one level under its band; a floor within the band is a shelf in its wall.
 */
export function onCavernGround(map: Map3D, tile: TileIndex, cavern: number): boolean {
  const level = map.w * map.h;
  return map.kindAt(tile) === TileKind.Floor && tile + 2 * level < map.tileCount && map.kindAt(tile + level) === TileKind.Open
    && map.kindAt(tile + 2 * level) === TileKind.Open && map.zOf(tile) < (CAVERN_BANDS[cavern] as readonly [number, number])[0] && cavernOver(map, tile) === cavern;
}

/**
 * The pieces of a cavern's ground: the walker labels with `CAVERN_GROUND_LEAST` tiles of it or more (a nook between two
 * walls is none), each with its tiles counted. Lakes and rock cut a cavern into four to eleven of them (T-1782).
 */
export function cavernGround(map: Map3D, pathing: PathingReader, cavern: number, visit?: (tile: TileIndex, label: number) => void): ReadonlyMap<number, number> {
  const level = map.w * map.h;
  const [low] = CAVERN_BANDS[cavern] as readonly [number, number];
  const count = new Map<number, number>();
  for (let t = Math.max(0, low - CAVERN_GROUND_BELOW) * level; t < low * level; t += 1) {
    if (map.kindAt(t) !== TileKind.Floor) continue;
    const label = pathing.labelOf(t, 'walker');
    if (label === 0 || !onCavernGround(map, t, cavern)) continue;
    count.set(label, (count.get(label) ?? 0) + 1);
    visit?.(t, label);
  }
  for (const [label, n] of count) if (n < CAVERN_GROUND_LEAST) count.delete(label);
  return count;
}

/** What of the largest piece of open air in a cavern's band another must hold to be the cavern's too: a two-storey hall that the fortress dug at that depth is none. */
const CAVERN_AIR_SHARE = 4;

/**
 * The floors that lie under a cavern's own air (T-1821), ascending: its ground and the ledges up its walls, and nothing
 * the fortress dug into the rock beside it, which has rock over it. The air is the largest piece of open tiles, side by
 * side or one over the other, in the band and the levels of the ground under it, and every piece a quarter as large.
 */
export function cavernFloors(map: Map3D, cavern: number): TileIndex[] {
  const level = map.w * map.h;
  const [low, high] = CAVERN_BANDS[cavern] as readonly [number, number];
  const from = Math.max(0, low - CAVERN_GROUND_BELOW) * level;
  const to = Math.min(map.d, high + 2) * level;
  const piece = new Int32Array(Math.max(0, to - from));
  const size = [0];
  const stack: TileIndex[] = [];
  const visit = (t: TileIndex, id: number): void => {
    if (t < from || t >= to || piece[t - from] !== 0 || map.kindAt(t) !== TileKind.Open) return;
    piece[t - from] = id;
    stack.push(t);
  };
  for (let t = from; t < to; t += 1) {
    if (piece[t - from] !== 0 || map.kindAt(t) !== TileKind.Open) continue;
    const id = size.length;
    let n = 0;
    visit(t, id);
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      n += 1;
      const [x, y] = [at % map.w, Math.floor((at % level) / map.w)];
      if (x > 0) visit(at - 1, id);
      if (x < map.w - 1) visit(at + 1, id);
      if (y > 0) visit(at - map.w, id);
      if (y < map.h - 1) visit(at + map.w, id);
      visit(at - level, id);
      visit(at + level, id);
    }
    size.push(n);
  }
  const least = Math.max(1, size.reduce((a, b) => Math.max(a, b), 0) / CAVERN_AIR_SHARE);
  const out: TileIndex[] = [];
  for (let t = from; t < Math.min(to, (high + 1) * level); t += 1) {
    if (map.kindAt(t) === TileKind.Floor && t + level < to && (size[piece[t + level - from] as number] as number) >= least) out.push(t);
  }
  return out;
}

/** The ledges of a cavern: its floors ({@link cavernFloors}) within the band, up its walls, where a walker can stand, dry; no vault's. */
export function cavernLedges(map: Map3D, pathing: PathingReader, cavern: number): TileIndex[] {
  const low = (CAVERN_BANDS[cavern] as readonly [number, number])[0] * map.w * map.h;
  return cavernFloors(map, cavern).filter((t) => t >= low && map.fluidLevelAt(t) === 0 && !map.isVaultStoneAt(t) && pathing.passable(t, 'walker'));
}

/** The hall, as a walk: the walker label most of the dwarves stand on (the first met of equals), 0 with none. */
export function hallLabel(view: HallView): number {
  const count = new Map<number, number>();
  for (const id of view.dwarves()) {
    const at = view.tileOf(id);
    const label = at < 0 ? 0 : view.pathing.labelOf(at, 'walker');
    if (label !== 0) count.set(label, (count.get(label) ?? 0) + 1);
  }
  let best = 0;
  let most = 0;
  for (const [label, n] of count) if (n > most) { best = label; most = n; }
  return best;
}

/**
 * Where a cavern lies open: the first of its ground that a walk from the hall comes to, or -1 while none does. The labels
 * are asked first; the way is walked only once they say that there is one, from a dwarf who does not stand in the cavern.
 */
export function cavernWay(view: HallView, cavern: number): TileIndex {
  const { map, pathing } = view;
  const hall = hallLabel(view);
  if (hall === 0 || !cavernGround(map, pathing, cavern).has(hall)) return -1;
  return firstMet(view, hall, cavern, (t) => onCavernGround(map, t, cavern));
}

/** Where a cavern lies open on a ledge up its wall (T-1821): the first floor under its air ({@link cavernFloors}) that a walk from the hall comes to, or -1 with none. */
export function cavernLedgeWay(view: HallView, cavern: number): TileIndex {
  const hall = hallLabel(view);
  if (hall === 0) return -1;
  const floors = new Set(cavernFloors(view.map, cavern).filter((t) => view.pathing.labelOf(t, 'walker') === hall));
  return floors.size === 0 ? -1 : firstMet(view, hall, cavern, (t) => floors.has(t));
}

/** The first tile that `is` holds for on a walk from a dwarf of the hall, one who does not stand in the cavern if there is one; -1 with none. */
function firstMet(view: HallView, hall: number, cavern: number, is: (t: TileIndex) => boolean): TileIndex {
  const { map, pathing } = view;
  const there = view.dwarves().map((id) => view.tileOf(id)).filter((t) => t >= 0 && pathing.labelOf(t, 'walker') === hall);
  const from = there.find((t) => cavernOver(map, t) !== cavern) ?? there[0];
  if (from === undefined) return -1;
  const steps = pathing.searchEdges('walker');
  const met = new Set<TileIndex>([from]);
  for (const t of met) {
    if (is(t)) return t;
    steps(t, (to) => { met.add(to); });
  }
  return -1;
}

/** The dwarves on a cavern's ground, or in what was dug from it, whom no walk brings to the hall, ascending. */
export function cavernStranded(view: HallView, cavern: number): EntityId[] {
  const hall = hallLabel(view);
  const cut = view.dwarves().filter((id) => {
    const at = view.tileOf(id);
    const label = at < 0 ? 0 : view.pathing.labelOf(at, 'walker');
    return label !== 0 && label !== hall;
  });
  if (cut.length === 0) return [];
  const ground = cavernGround(view.map, view.pathing, cavern);
  return cut.filter((id) => ground.has(view.pathing.labelOf(view.tileOf(id), 'walker'))).sort((a, b) => a - b);
}
