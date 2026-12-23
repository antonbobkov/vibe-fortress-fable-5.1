/**
 * Stage 10a', the barrows of a `barrow_downs` map: `03-terrain-and-mining.md` § Local map
 * generation, stage 10a, and § Barrows; `algorithms/local-map-generation.md`. Run after the sealed
 * vaults and before the ruins, on its own stream (`terrain.barrows`), which no other map draws: only
 * the barrows' own ground changes.
 *
 * A barrow is a mound of soil 5×5 and one level high with a slope all round it, a stone standing on
 * its top, and under its middle, one level below the ground, a chamber 3×3. The mound is wider than
 * the chamber because everything beside open ground is seen from the start (stage 11): two tiles of
 * soil keep the chamber out of sight. What lies in it is drawn here and laid only when it is opened
 * (03's `openBarrow`), so the goods are on no list of the fortress's while it stays shut.
 */

import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import {
  BARROW_APART,
  BARROW_CHAMBER_REACH,
  BARROW_EDGE,
  BARROW_MIDDLE,
  BARROW_MOUND_REACH,
  BARROW_QUALITY_MAX,
  BARROW_QUALITY_MIN,
  BARROWS_MAX,
  BARROWS_MIN,
} from '../constants';
import { COL_LAKE, COL_RIVER, hasTrait, materialIndex, stageStream, type LocalGen, type SpawnEntry } from './common';

/** The trait whose map has the barrows. */
export const BARROW_DOWNS = 'barrow_downs';
/** The metal of a barrow's arms, and of its ring. */
export const BARROW_ARMS_METAL = 'bronze';
export const BARROW_RING_METAL = 'gold';
/** What a dead chief wore, one of the two. */
export const BARROW_ARMOR: readonly string[] = ['helm', 'shield'];

/** One grave good, laid on its tile when the barrow opens. */
export interface BarrowGood {
  readonly type: string;
  readonly material: string;
  readonly quality: number;
  readonly tile: TileIndex;
}

/** A barrow as generation leaves it. */
export interface BarrowRecord {
  /** The chamber's middle floor tile, where its keeper lies. */
  readonly centre: TileIndex;
  /** The tile of the stone on its top. */
  readonly stone: TileIndex;
  readonly goods: readonly BarrowGood[];
  /** An ended fortress of this site had already opened it (02 § Ruins); absent: sealed. */
  readonly opened?: true;
}

const CARDINALS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** The ground a mound may be raised on. */
const GROUND: readonly TileKind[] = [TileKind.Floor, TileKind.Ramp, TileKind.Tree, TileKind.Sapling, TileKind.Shrub, TileKind.Boulder];

/** The arms a chief is laid with: the `weapons` rows made of metal that throw nothing, in table order, but the miner's pick. */
export function barrowWeapons(registry: Registry): string[] {
  const items = registry.table<{ id: string; category?: string }>('items');
  const weapons = registry.table<{ id: string; materials?: readonly string[]; launcher?: unknown }>('weapons');
  return weapons.ids().filter((id) => {
    const row = weapons.byId(id);
    return (row?.materials ?? []).includes('metal') && row?.launcher === undefined && items.byId(id)?.category !== 'tool/pick';
  });
}

const PLANTS: readonly TileKind[] = [TileKind.Tree, TileKind.Sapling, TileKind.Shrub];

/** The soil a column's surface is of: its floor's, or that under it (a plant's tile names the plant); -1 on bare rock. */
function soilOf(g: LocalGen, x: number, y: number): number {
  const materials = g.registry.table<{ id: string; class: string }>('materials');
  const z = g.heights[y * g.w + x] as number;
  const i = g.map.index(x, y, z);
  for (const m of PLANTS.includes(g.map.kindAt(i)) ? [g.map.materialAt(g.map.below(i))] : [g.map.materialAt(i), g.map.materialAt(g.map.below(i))]) {
    if (materials.byIndex(m)?.class === 'soil') return m;
  }
  return -1;
}

/**
 * Whether a barrow fits at a column. Its mound's columns are dry soil at one level (a tree or shrub
 * stands on soil), with natural rock or soil for two levels under them; the ring round the mound is dry natural ground of the same
 * level, or with `loose` of a level more or less, so on hilly land it stands on a slope.
 */
function fits(g: LocalGen, x: number, y: number, loose: boolean): boolean {
  const { map } = g;
  const z = g.heights[y * g.w + x] as number;
  if (z < 3 || z + 2 >= g.d) return false;
  if (soilOf(g, x, y) < 0) return false;
  const reach = BARROW_MOUND_REACH + 1;
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      const c = (y + dy) * g.w + x + dx;
      const inMound = Math.max(Math.abs(dx), Math.abs(dy)) <= BARROW_MOUND_REACH;
      const top = g.heights[c] as number;
      if (((g.colFlags[c] as number) & (COL_RIVER | COL_LAKE)) !== 0) return false;
      if (inMound || !loose ? top !== z : Math.abs(top - z) > 1) return false;
      const i = map.index(x + dx, y + dy, top);
      if (!GROUND.includes(map.kindAt(i)) || map.fluidLevelAt(i) > 0 || map.hasFlag(i, TileFlag.Constructed)) return false;
      if (!inMound) continue;
      if (map.kindAt(i + map.w * map.h) !== TileKind.Open) return false;
      if (!PLANTS.includes(map.kindAt(i)) && soilOf(g, x + dx, y + dy) < 0) return false;
      for (let k = z - 2; k < z; k += 1) if (map.kindAt(map.index(x + dx, y + dy, k)) !== TileKind.Wall) return false;
    }
  }
  return true;
}

/** The columns a barrow fits at, in column order: `BARROW_EDGE` from every edge and `BARROW_MIDDLE` from the map's middle. */
function sites(g: LocalGen, loose: boolean): number[] {
  const out: number[] = [];
  for (let y = BARROW_EDGE; y < g.h - BARROW_EDGE; y += 1) {
    for (let x = BARROW_EDGE; x < g.w - BARROW_EDGE; x += 1) {
      if (Math.max(Math.abs(x - (g.w >> 1)), Math.abs(y - (g.h >> 1))) < BARROW_MIDDLE) continue;
      if (fits(g, x, y, loose)) out.push(y * g.w + x);
    }
  }
  return out;
}

/** What lies in a barrow: a bronze weapon, a bronze helm or shield, and a gold ring, each of its own quality on a tile of its own round the middle. */
function drawGoods(st: RngStream, weapons: readonly string[], tiles: TileIndex[]): BarrowGood[] {
  const lay = (type: string, material: string): BarrowGood => ({
    type, material, quality: st.int(BARROW_QUALITY_MIN, BARROW_QUALITY_MAX), tile: tiles.splice(st.int(0, tiles.length - 1), 1)[0] as TileIndex,
  });
  return [lay(st.pick(weapons), BARROW_ARMS_METAL), lay(st.pick(BARROW_ARMOR), BARROW_ARMS_METAL), lay('ring', BARROW_RING_METAL)];
}

/** Raise the mound, dig the chamber and stand the stone; the chamber's floor tiles but the middle are returned. */
function raise(g: LocalGen, x: number, y: number): { centre: TileIndex; stone: TileIndex; round: TileIndex[] } {
  const { map } = g;
  const z = g.heights[y * g.w + x] as number;
  const round: TileIndex[] = [];
  // The mound is of the soil round it; where a thin soil's plants hide it, of the middle's.
  const middle = soilOf(g, x, y);
  const own = (cx: number, cy: number): number => { const m = soilOf(g, cx, cy); return m < 0 ? middle : m; };
  // Green where the ground is: a tree or shrub stands on ground whose grass is not written.
  let grassed = 0;
  const each = (reach: number, f: (cx: number, cy: number) => void): void => {
    for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) f(x + dx, y + dy);
  };
  each(BARROW_MOUND_REACH + 1, (cx, cy) => { if (map.hasFlag(map.index(cx, cy, g.heights[cy * g.w + cx] as number), TileFlag.Grass)) grassed += 1; });
  each(BARROW_MOUND_REACH, (cx, cy) => {
    const ground = map.index(cx, cy, z);
    const top = map.index(cx, cy, z + 1);
    const soil = own(cx, cy);
    const snow = (map.flags[ground] as number) & TileFlag.Snow;
    map.setKind(ground, TileKind.Wall, soil);
    map.flags[ground] = 0;
    map.setKind(top, TileKind.Floor, soil);
    map.flags[top] = snow | (grassed > 0 ? TileFlag.Grass : 0);
    g.heights[cy * g.w + cx] = z + 1;
  });
  each(BARROW_CHAMBER_REACH, (cx, cy) => {
    const i = map.index(cx, cy, z - 1);
    map.setKind(i, TileKind.Floor, map.materialAt(i));
    map.flags[i] = 0;
    if (cx !== x || cy !== y) round.push(i);
  });
  // The slope round it: ramps of the ground's own soil, as stage 9 lays beside any step of one level.
  for (let k = -BARROW_MOUND_REACH; k <= BARROW_MOUND_REACH; k += 1) {
    for (const [dx, dy] of CARDINALS) {
      const cx = x + dx * (BARROW_MOUND_REACH + 1) + (dx === 0 ? k : 0);
      const cy = y + dy * (BARROW_MOUND_REACH + 1) + (dy === 0 ? k : 0);
      if (g.heights[cy * g.w + cx] !== z) continue;
      const i = map.index(cx, cy, z);
      map.setKind(i, TileKind.Ramp, own(cx, cy));
      map.flags[i] = (map.flags[i] as number) & ~TileFlag.Grass;
    }
  }
  const stone = map.index(x, y, z + 1);
  const rock = g.stack.length > 0 ? materialIndex(g, (g.stack[0] as { material: string }).material) : map.materialAt(stone);
  map.setKind(stone, TileKind.Boulder, rock);
  map.flags[stone] = (map.flags[stone] as number) & ~TileFlag.Grass;
  return { centre: map.index(x, y, z - 1), stone, round };
}

/**
 * Stage 10a, `barrow_downs`: `BARROWS_MIN`–`BARROWS_MAX` barrows, each drawn uniformly among the
 * places that fit (on level ground, and where fewer than the drawn number fit, on slopes too),
 * `BARROW_APART` or more from the last ones; fewer where no more fit. Each draws, in order, its
 * place and its three goods.
 */
export function stageBarrows(g: LocalGen): void {
  if (!hasTrait(g, BARROW_DOWNS)) return;
  const { map } = g;
  const st = stageStream(g.s, 'terrain.barrows');
  const count = st.int(BARROWS_MIN, BARROWS_MAX);
  const weapons = barrowWeapons(g.registry);
  let free = sites(g, false);
  let loose = false;
  const laid: { x: number; y: number }[] = [];
  const apart = (list: number[]): number[] => list.filter((c) => laid.every((b) => Math.max(Math.abs(b.x - (c % g.w)), Math.abs(b.y - Math.floor(c / g.w))) >= BARROW_APART));
  while (laid.length < count) {
    free = apart(free);
    if (free.length === 0 && !loose) {
      loose = true;
      free = apart(sites(g, true));
    }
    if (free.length === 0) break;
    const c = free[st.int(0, free.length - 1)] as number;
    const x = c % g.w;
    const y = Math.floor(c / g.w);
    laid.push({ x, y });
    const { centre, stone, round } = raise(g, x, y);
    g.barrows.push({ centre, stone, goods: drawGoods(st, weapons, round) });
  }
  // What another trait left on the ground the mounds took lies on their tops.
  for (let k = 0; k < g.spawns.length; k += 1) {
    const s = g.spawns[k] as SpawnEntry;
    const b = barrowIndexAt(g.barrows, map, s.tile);
    if (b >= 0) g.spawns[k] = { ...s, tile: map.index(map.xOf(s.tile), map.yOf(s.tile), g.heights[map.yOf(s.tile) * g.w + map.xOf(s.tile)] as number) };
  }
}

/** Whether the tile is one of the barrow's chamber tiles. */
export function inBarrowChamber(map: Map3D, b: { readonly centre: TileIndex }, i: TileIndex): boolean {
  return map.zOf(i) === map.zOf(b.centre) && Math.abs(map.xOf(i) - map.xOf(b.centre)) <= BARROW_CHAMBER_REACH &&
    Math.abs(map.yOf(i) - map.yOf(b.centre)) <= BARROW_CHAMBER_REACH;
}

/** The barrow whose ground holds the tile: its mound's columns from the chamber's level up to the mound's top; or -1. */
export function barrowIndexAt(barrows: readonly { readonly centre: TileIndex }[], map: Map3D, i: TileIndex): number {
  const x = map.xOf(i);
  const y = map.yOf(i);
  const z = map.zOf(i);
  return barrows.findIndex(({ centre }) => {
    const up = z - map.zOf(centre);
    return up >= 0 && up <= 2 && Math.abs(x - map.xOf(centre)) <= BARROW_MOUND_REACH && Math.abs(y - map.yOf(centre)) <= BARROW_MOUND_REACH;
  });
}

/**
 * After the ruins and the first light: a barrow whose chamber is seen from the start was dug by the
 * fortress that ended here. It is open and holds nothing; what it held went with that fortress.
 */
export function robbedBarrows(g: LocalGen): void {
  const { map } = g;
  for (let k = 0; k < g.barrows.length; k += 1) {
    const b = g.barrows[k] as BarrowRecord;
    const seen = [b.centre, ...map.neighbors26(b.centre)].some((i) => inBarrowChamber(map, b, i) && map.hasFlag(i, TileFlag.Discovered));
    if (seen) g.barrows[k] = { ...b, goods: [], opened: true };
  }
}
