/**
 * What ore the hall knows of (03 § Discovery, The last of an ore): the ore still in the rock on tiles it has seen, and what
 * its miners have told of. It is told when the last of a metal's ore is dug, and an order that waits for an ore nobody knows of says so.
 */

import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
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
  const { map } = readers;
  if (!ores.has(map.materialAt(i))) return false;
  const kind = map.kindAt(i);
  return (kind === TileKind.Wall || kind === TileKind.Boulder) && (map.flagsAt(i) & (TileFlag.Discovered | TileFlag.Constructed)) === TileFlag.Discovered;
}

/** Whether a miner has told of a vein of these ores that nobody has seen. */
function toldOf(readers: ReaderSet, ores: ReadonlySet<number>): boolean {
  return readers.of<Partial<TerrainReader>>('03').oreSigns?.().some((sign) => ores.has(sign.material)) === true;
}

/** Of each game and ore, the tile it was last known by, or -1 and the tick when none was found: the map is large, and a panel asks each frame. */
const lastKnown = new WeakMap<ReaderSet, Map<string, { readonly tile: TileIndex; readonly tick: number }>>();

/** Whether the hall knows of this ore, in the rock or in a boulder. That it knows of none is looked over again once an hour. */
export function oreKnown(readers: ReaderSet, registry: Registry, material: string): boolean {
  const ores = new Set([registry.table('materials').index(material)]);
  if (toldOf(readers, ores)) return true;
  let kept = lastKnown.get(readers);
  if (kept === undefined) lastKnown.set(readers, kept = new Map());
  const { tick } = readers.calendar;
  const last = kept.get(material);
  if (last !== undefined && (last.tile >= 0 ? oreAt(readers, ores, last.tile) : tick >= last.tick && tick < last.tick + TICKS_PER_HOUR)) return last.tile >= 0;
  const { map } = readers;
  const n = map.w * map.h * map.d;
  let tile = -1;
  for (let i = 0; i < n && tile < 0; i += 1) if (oreAt(readers, ores, i)) tile = i;
  kept.set(material, { tile, tick });
  return tile >= 0;
}

/** Whether an input is an ore found by digging of which the hall knows none: an order waits for it in vain. Its name in the rock ("limonite"), else null. */
export function unknownOre(env: { readonly readers: ReaderSet; readonly registry: Registry }, input: { readonly match: string; readonly material?: string }): string | null {
  if (input.match !== 'ore' || input.material === undefined || !env.readers.has('03') || oreRow(env.registry, input.material) === undefined || oreKnown(env.readers, env.registry, input.material)) return null;
  return oreName(env.registry, input.material);
}

function oreName(registry: Registry, id: string): string {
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
