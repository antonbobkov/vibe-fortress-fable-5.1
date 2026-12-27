/**
 * `03` § Discovery, ore signs (T-1795): a miner who digs in rock near a vein nobody has seen notices it, and says what
 * it is and which way it lies. Read only at the cut of a tile, within the miner's reach; it draws nothing.
 */
import { CAVERN_1_Z_MAX } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Tick, TileIndex } from '@core/types';
import { isRock, type TerrainCore } from './api';
import {
  ORE_SIGN_EVERY_LEVEL, ORE_SIGN_NEAR, ORE_SIGN_REACH, ORE_SIGN_REACH_LEVELS, ORE_SIGN_REACH_MOST, ORE_SIGN_REST, ORE_SIGN_REST_OTHER, ORE_SIGN_VEIN_TILES,
} from './constants';

/** A vein a miner has told of. */
export interface OreSign {
  /** The tile it was last noticed at, marked on the map; -1 once a tile of the vein has been seen. */
  tile: TileIndex;
  /** The vein, by its lowest tile. */
  readonly vein: TileIndex;
  /** The tile of the vein nearest the mark. */
  to: TileIndex;
  /** Told with its tiles: there is nothing more to say of it. */
  plain: boolean;
  /** When it was last told of. */
  tick: Tick;
}

/** How far a miner notices ore, in tiles any way. */
export function oreSignReach(level: number): number {
  return Math.min(ORE_SIGN_REACH_MOST, ORE_SIGN_REACH + Math.floor(level / ORE_SIGN_REACH_LEVELS));
}

/** The steps from one tile to another: east, south and up. */
export function stepsTo(map: Pick<Map3D, 'xOf' | 'yOf' | 'zOf'>, from: TileIndex, to: TileIndex): { readonly dx: number; readonly dy: number; readonly dz: number } {
  return { dx: map.xOf(to) - map.xOf(from), dy: map.yOf(to) - map.yOf(from), dz: map.zOf(to) - map.zOf(from) };
}

/** The tiles of the vein a mineral tile belongs to, as `TerrainCore.veinKey` counts them, and whether any has been seen. */
function veinOf(map: Map3D, from: TileIndex, limit = 4096): { readonly tiles: ReadonlySet<TileIndex>; readonly key: TileIndex; readonly seen: boolean } {
  const material = map.materialAt(from);
  const tiles = new Set<TileIndex>([from]);
  let key = from;
  let seen = false;
  for (const t of tiles) {
    if (t < key) key = t;
    seen ||= map.hasFlag(t, TileFlag.Discovered);
    if (tiles.size >= limit) continue;
    for (const n of map.neighbors6(t)) {
      if (tiles.has(n) || map.materialAt(n) !== material) continue;
      const kind = map.kindAt(n);
      if (kind !== TileKind.Open && kind !== TileKind.Tree && kind !== TileKind.Sapling && kind !== TileKind.Shrub) tiles.add(n);
    }
  }
  return { tiles, key, seen };
}

/** Whether nothing but rock and dry ground lies between two tiles: no open air and no water or magma, which carry no sign. */
function throughRock(map: Map3D, a: TileIndex, b: TileIndex): boolean {
  const [ax, ay, az] = [map.xOf(a), map.yOf(a), map.zOf(a)];
  const [dx, dy, dz] = [map.xOf(b) - ax, map.yOf(b) - ay, map.zOf(b) - az];
  const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  for (let k = 1; k < steps; k += 1) {
    const t = map.index(ax + Math.round((dx * k) / steps), ay + Math.round((dy * k) / steps), az + Math.round((dz * k) / steps));
    if (map.kindAt(t) === TileKind.Open || map.fluidLevelAt(t) > 0) return false;
  }
  return true;
}

/**
 * What a miner of a mining level notices at a tile just cut, recorded in `core.oreSigns`; null for nothing new. The metals a
 * hall needs first before anything else, of those what lies above the caverns before what lies among them, then the
 * nearest; other ores and gems from half as far, but for those an order waits for (`waited`), which are told as the first metals
 * are. A vein is told of once, with its side and its level, and once
 * more, with its tiles, when a miner comes within `ORE_SIGN_NEAR`; one near at first, or told of by a miner of
 * `ORE_SIGN_EVERY_LEVEL`, has its tiles at once. A new vein waits until `ORE_SIGN_REST`
 * after the last word, one of another ore or a gem `ORE_SIGN_REST_OTHER`.
 */
export function noticeOre(core: TerrainCore, at: TileIndex, level: number, tick: Tick, waited: () => ReadonlySet<number> = () => new Set()): OreSign | null {
  const { map, facts } = core.host;
  const reach = oreSignReach(level);
  const master = level >= ORE_SIGN_EVERY_LEVEL;
  // By rank: the metals a hall needs first are told of sooner after the last word than the rest.
  const since = core.oreSigns.reduce((n, s) => Math.min(n, tick - s.tick), Infinity);
  const rests = [false, since < ORE_SIGN_REST, since < ORE_SIGN_REST_OTHER];
  const [x, y, z] = [map.xOf(at), map.yOf(at), map.zOf(at)];
  let asked: ReadonlySet<number> | undefined;
  const found: { readonly t: TileIndex; readonly rank: number; readonly deep: number; readonly far: number; readonly steps: number }[] = [];
  for (let k = Math.max(0, z - reach); k <= Math.min(map.d - 1, z + reach); k += 1) {
    for (let j = Math.max(0, y - reach); j <= Math.min(map.h - 1, y + reach); j += 1) {
      let t = map.index(Math.max(0, x - reach), j, k);
      for (let i = Math.max(0, x - reach); i <= Math.min(map.w - 1, x + reach); i += 1, t += 1) {
        const material = map.materialAt(t);
        const own = facts.oreRank(material);
        if (own === 0 || !isRock(map.kindAt(t)) || map.hasFlag(t, TileFlag.Constructed)) continue;
        // The orders are asked only once there is an ore to ask of.
        const rank = own > 1 && (asked ??= waited()).has(material) ? 1 : own;
        if (rank > 1 && !master) continue;
        const [dx, dy, dz] = [Math.abs(i - x), Math.abs(j - y), Math.abs(k - z)];
        const far = Math.max(dx, dy, dz);
        if (rank === 1 || far * 2 <= reach) found.push({ t, rank, deep: z > CAVERN_1_Z_MAX && k <= CAVERN_1_Z_MAX ? 1 : 0, far, steps: dx + dy + dz });
      }
    }
  }
  if (found.length === 0) return null;
  found.sort((a, b) => a.rank - b.rank || a.deep - b.deep || a.far - b.far || a.steps - b.steps || a.t - b.t);
  const silent = new Set<TileIndex>();
  for (const { t, rank, far } of found) {
    if (silent.has(t)) continue;
    const vein = veinOf(map, t);
    const sign = core.oreSigns.find((s) => s.vein === vein.key);
    const plain = master || far <= ORE_SIGN_NEAR;
    if (vein.seen || vein.tiles.size < ORE_SIGN_VEIN_TILES || (sign === undefined ? rests[rank] === true : sign.plain || !plain)) {
      for (const n of vein.tiles) silent.add(n);
      continue;
    }
    if (!throughRock(map, at, t)) continue;
    const told: OreSign = sign ?? { tile: at, vein: vein.key, to: t, plain, tick };
    Object.assign(told, { tile: at, to: t, plain, tick });
    if (sign === undefined) core.oreSigns.push(told);
    return told;
  }
  return null;
}

/** Newly discovered tiles: a vein one of them belongs to has been seen, and its mark is taken off the map. */
export function closeOreSigns(core: TerrainCore, tiles: readonly TileIndex[]): void {
  const { map, facts } = core.host;
  for (const t of tiles) {
    if (!core.oreSigns.some((s) => s.tile >= 0)) return;
    if (facts.oreRank(map.materialAt(t)) === 0 || map.kindAt(t) === TileKind.Open) continue;
    const key = core.veinKey(t);
    for (const s of core.oreSigns) if (s.vein === key) s.tile = -1;
  }
}
