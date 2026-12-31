/**
 * What ore the hall knows of (03 § Discovery, The last of an ore): the ore still in the rock on tiles it has seen, and what
 * its miners have told of. It is told when the last of a metal's ore is dug, an order that waits for an ore nobody knows of says so,
 * and one that waits for an ore seen and not marked to be dug says where it lies.
 */

import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Designation, FLUID_LEVEL_MASK, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';

interface OreRow { readonly id: string; readonly count?: number; readonly yields?: readonly { readonly metal?: string }[] }

/** Ore that is found by digging: not a gem or a bone, nor what lies in one place alone (deepsilver, star iron). */
function oreRow(registry: Registry, id: string): OreRow | undefined {
  const row = registry.table<OreRow>('minerals').byId(id);
  return row !== undefined && (row.count ?? 0) > 0 && registry.table<{ id: string; class?: string }>('materials').byId(id)?.class === 'ore' ? row : undefined;
}

/** The ores that give a metal this one gives, and itself, by material index. */
function sameMetal(registry: Registry, row: OreRow): number[] {
  const minerals = registry.table<OreRow>('minerals');
  const metals = new Set((row.yields ?? []).map((y) => y.metal));
  return minerals.ids().filter((id) => id === row.id || minerals.byId(id)?.yields?.some((y) => metals.has(y.metal)) === true).map((id) => registry.table('materials').index(id));
}

/** Seen, and still ore to dig: rock or a boulder, not a wall somebody built of it. */
function oreAt(readers: ReaderSet, ores: ReadonlySet<number>, i: TileIndex): boolean {
  return ores.has(readers.map.materialAt(i)) && oreLies(readers, i);
}

function oreLies({ map }: ReaderSet, i: TileIndex): boolean {
  const kind = map.kindAt(i);
  return (kind === TileKind.Wall || kind === TileKind.Boulder) && (map.flagsAt(i) & (TileFlag.Discovered | TileFlag.Constructed)) === TileFlag.Discovered;
}

/** Whether a miner has told of a vein of these ores that nobody has seen. */
function toldOf(readers: ReaderSet, ores: ReadonlySet<number>): boolean {
  return readers.of<Partial<TerrainReader>>('03').oreSigns?.().some((sign) => ores.has(sign.material)) === true;
}

/** What the hall sees of each ore, by material index: its tiles, and of them the nearest to dig to, looked for among `of` tiles at `nearTick`. */
interface OreSeen { readonly tiles: TileIndex[]; near: TileIndex; nearTick: number; of: number }

/** Of each game, its ore as last looked over: the map is large, and a panel asks each frame. */
const lastSeen = new WeakMap<ReaderSet, { tick: number; readonly byOre: Map<number, OreSeen> }>();

/** The tiles of an ore that the hall sees now, in the rock or as boulders. The whole map is looked over for all ores at once, once an hour. */
function seenTiles(readers: ReaderSet, registry: Registry, material: number): { readonly seen: OreSeen; readonly left: TileIndex[] } {
  const { tick } = readers.calendar;
  let kept = lastSeen.get(readers);
  if (kept === undefined) lastSeen.set(readers, kept = { tick: -Infinity, byOre: new Map() });
  if (tick < kept.tick || tick >= kept.tick + TICKS_PER_HOUR) {
    const { map } = readers;
    const materials = registry.table('materials');
    const isOre = new Uint8Array(materials.ids().length);
    for (const id of registry.table<OreRow>('minerals').ids()) if (oreRow(registry, id) !== undefined) isOre[materials.index(id)] = 1;
    for (const row of kept.byOre.values()) row.tiles.length = 0;
    const n = map.w * map.h * map.d;
    for (let i = 0; i < n; i += 1) {
      const m = map.materialAt(i);
      if (isOre[m] !== 1 || !oreLies(readers, i)) continue;
      const row = kept.byOre.get(m);
      if (row === undefined) kept.byOre.set(m, { tiles: [i], near: -1, nearTick: -Infinity, of: 0 });
      else row.tiles.push(i);
    }
    kept.tick = tick;
  }
  const seen = kept.byOre.get(material) ?? { tiles: [], near: -1, nearTick: -Infinity, of: 0 };
  return { seen, left: seen.tiles.filter((i) => readers.map.materialAt(i) === material && oreLies(readers, i)) };
}

/** Whether the hall knows of this ore, in the rock or in a boulder. */
export function oreKnown(readers: ReaderSet, registry: Registry, material: string): boolean {
  const index = registry.table('materials').index(material);
  return toldOf(readers, new Set([index])) || seenTiles(readers, registry, index).left.length > 0;
}

/** Whether an input is an ore found by digging of which the hall knows none: an order waits for it in vain. Its name in the rock ("limonite"), else null. */
export function unknownOre(env: { readonly readers: ReaderSet; readonly registry: Registry }, input: { readonly match: string; readonly material?: string }): string | null {
  if (input.match !== 'ore' || input.material === undefined || !env.readers.has('03') || oreRow(env.registry, input.material) === undefined || oreKnown(env.readers, env.registry, input.material)) return null;
  return oreName(env.registry, input.material);
}

/**
 * The tile of an ore the hall has seen and nobody has marked to be dug, the nearest to where the hall walks by the tiles to
 * dig, or -1: none is seen, some of it is marked already, or none can be dug to.
 */
export function oreToMark(readers: ReaderSet, registry: Registry, material: string): TileIndex {
  if (!readers.has('03') || oreRow(registry, material) === undefined) return -1;
  const { map } = readers;
  const { tick } = readers.calendar;
  const { seen, left } = seenTiles(readers, registry, registry.table('materials').index(material));
  if (left.length === 0 || left.some((i) => map.designationAt(i) !== Designation.None)) return -1;
  if (tick < seen.nearTick || tick >= seen.nearTick + TICKS_PER_DAY || (seen.near >= 0 ? !left.includes(seen.near) : left.length !== seen.of)) {
    seen.near = nearestToDig(readers, left);
    seen.nearTick = tick;
    seen.of = left.length;
  }
  return seen.near;
}

/** Of these tiles in the rock, the one with the fewest tiles to dig between it and where the hall walks, or -1. What nobody has seen counts as rock. */
function nearestToDig(readers: ReaderSet, tiles: readonly TileIndex[]): TileIndex {
  const { map, pathing } = readers;
  const hall = readers.of<Partial<TerrainReader>>('03').hallWalk?.() ?? 0;
  if (hall === 0) return -1;
  const level = map.w * map.h;
  const n = level * map.d;
  /** The ore each tile was come to from, plus one, and the tiles in the order they were come to: outward from all of the ore at once. */
  const from = new Int32Array(n);
  const order = new Int32Array(n);
  let end = 0;
  for (const i of tiles) { from[i] = i + 1; order[end] = i; end += 1; }
  const through = (i: TileIndex): boolean => {
    const flags = map.flagsAt(i);
    if ((flags & TileFlag.Discovered) === 0) return true;
    return (flags & TileFlag.Constructed) === 0 && map.kindAt(i) !== TileKind.Open && (map.fluidAt(i) & FLUID_LEVEL_MASK) === 0;
  };
  for (let k = 0; k < end; k += 1) {
    const i = order[k] as TileIndex;
    const ore = from[i] as number;
    const x = i % map.w;
    const y = Math.floor(i / map.w) % map.h;
    for (let way = 0; way < 6; way += 1) {
      const to = way === 0 ? (x > 0 ? i - 1 : -1) : way === 1 ? (x < map.w - 1 ? i + 1 : -1) : way === 2 ? (y > 0 ? i - map.w : -1)
        : way === 3 ? (y < map.h - 1 ? i + map.w : -1) : way === 4 ? i - level : i + level;
      if (to < 0 || to >= n || from[to] !== 0) continue;
      if (pathing.labelOf(to, 'walker') === hall) return ore - 1;
      if (!through(to)) continue;
      from[to] = ore;
      order[end] = to;
      end += 1;
    }
  }
  return -1;
}

/** An ore as the hall speaks of it: "limonite". */
export function oreName(registry: Registry, id: string): string {
  return (registry.table<{ id: string; name: string }>('materials').byId(id)?.name ?? id).toLowerCase();
}

/**
 * The ores of which these events took the last tile the hall knew of, with no other ore of the same metal known either.
 * A boulder on the open ground was never a vein: with nothing else of its metal dug, it is no news.
 */
export function workedOut(events: readonly GameEvent[], readers: ReaderSet, registry: Registry): { readonly ore: string; readonly tile: TileIndex }[] {
  const mined = new Map<string, { readonly id: string; readonly tile: TileIndex; readonly ores: ReadonlySet<number> }>();
  for (const event of events) {
    if (event.type !== 'MineralMined') continue;
    const row = oreRow(registry, String(event['material']));
    if (row === undefined) continue;
    const ores = sameMetal(registry, row);
    mined.set(ores.join(), { id: row.id, tile: Number(event['tile']), ores: new Set(ores) });
  }
  const out: { ore: string; tile: TileIndex }[] = [];
  const { map } = readers;
  const n = map.w * map.h * map.d;
  for (const { id, tile, ores } of mined.values()) {
    if (toldOf(readers, ores)) continue;
    const boulder = (map.flagsAt(tile) & TileFlag.Outdoor) !== 0;
    let known = false;
    let dug = !boulder;
    for (let i = 0; i < n && !known; i += 1) {
      known = oreAt(readers, ores, i);
      if (!dug && i !== tile && ores.has(map.materialAt(i)) && (map.flagsAt(i) & (TileFlag.Discovered | TileFlag.Outdoor | TileFlag.Constructed)) === TileFlag.Discovered) dug = true;
    }
    if (!known && dug) out.push({ ore: oreName(registry, id), tile });
  }
  return out;
}
