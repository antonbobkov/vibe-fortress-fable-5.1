/**
 * Magma loose: `02-systems/04-fluids.md` § Magma where dwarves walk. The step names the floors magma has
 * just come onto; this says of which outbreak each is, and what of it the player is still to be told.
 */

import { C } from '@core/components';
import { TileFlag, TileKind, isFluidKind, type Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { Tick, TileIndex } from '@core/types';
import { cavernOver } from '@systems/terrain/api';
import { MAGMA_LOOSE_NEAR, MAGMA_LOOSE_TICKS } from './constants';

/** What a line names: the floor of a cavern, any other floor, a corridor or a stair. */
export type MagmaWay = 'cavern_1' | 'cavern_2' | 'cavern_3' | 'floor' | 'corridor' | 'stair';

/** One running out of magma: where it was first seen, when it last came onto a new floor, and what has been told of it. */
export interface Outbreak {
  readonly tile: TileIndex;
  last: Tick;
  readonly told: ('floor' | 'corridor' | 'stair')[];
}

const rock = (map: Map3D, x: number, y: number, z: number): boolean => !map.inBounds(x, y, z) || !isFluidKind(map.kindAt(map.index(x, y, z)));

/** What lies under the magma on tile `i`. A corridor has rock at two opposite sides, none at the others, and a roof; a cavern's own ground has its air over it. */
export function wayOf(map: Map3D, i: TileIndex): MagmaWay {
  const kind = map.kindAt(i);
  if (kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown) return 'stair';
  const { x, y, z } = map.unpack(i);
  const above = map.above(i);
  if (above >= 0 && map.kindAt(above) === TileKind.Open) {
    const cavern = cavernOver(map, i);
    return cavern === 0 ? 'floor' : `cavern_${cavern as 1 | 2 | 3}`;
  }
  const [w, e, n, s] = [rock(map, x - 1, y, z), rock(map, x + 1, y, z), rock(map, x, y - 1, z), rock(map, x, y + 1, z)];
  return (w && e && !n && !s) || (n && s && !w && !e) ? 'corridor' : 'floor';
}

const near = (map: Map3D, a: TileIndex, b: TileIndex): boolean => {
  const p = map.unpack(a);
  const q = map.unpack(b);
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z)) <= MAGMA_LOOSE_NEAR;
};

/**
 * Emits `MagmaLoose { tile, way }` for the floors in `tiles` (dry before this tick) that the player has seen and a
 * dwarf could walk to: the first of an outbreak, then its first corridor and its first stair. An outbreak that begins
 * on a corridor or a stair is told by that line alone.
 */
export function tellOutbreaks(outbreaks: Outbreak[], tiles: readonly TileIndex[], ctx: TickContext): void {
  const { map, entities } = ctx.world;
  for (let k = outbreaks.length - 1; k >= 0; k -= 1) if (ctx.tick - (outbreaks[k] as Outbreak).last > MAGMA_LOOSE_TICKS) outbreaks.splice(k, 1);
  if (tiles.length === 0 || !ctx.readers.has('pathing')) return;
  const pathing = ctx.readers.pathing;
  let halls: Set<number> | null = null;
  const walked = (t: TileIndex): boolean => {
    // 22's labels are the start of the tick's, before the magma came.
    const label = pathing.labelOf(t, 'walker');
    if (label === 0) return false;
    if (halls === null) {
      halls = new Set();
      for (const id of entities.with(C.Brain)) {
        const at = entities.get(id, C.Position);
        if (at !== undefined && entities.get(id, C.Creature)?.faction === 'fortress') halls.add(pathing.labelOf(map.index(at.x, at.y, at.z), 'walker'));
      }
    }
    return halls.has(label);
  };
  const rank = (t: TileIndex): number => ({ stair: 0, corridor: 1 } as Partial<Record<MagmaWay, number>>)[wayOf(map, t)] ?? 2;
  for (const t of Array.from(new Set(tiles)).sort((a, b) => rank(a) - rank(b) || a - b)) {
    let of = outbreaks.find((o) => near(map, o.tile, t));
    if (of !== undefined) of.last = ctx.tick;
    if (of !== undefined && of.told.length === 3) continue;
    if (!map.hasFlag(t, TileFlag.Discovered) || !walked(t)) continue;
    const way = wayOf(map, t);
    const part = way === 'stair' || way === 'corridor' ? way : 'floor';
    if (of === undefined) {
      of = { tile: t, last: ctx.tick, told: part === 'floor' ? [] : ['floor'] };
      outbreaks.push(of);
    }
    if (of.told.includes(part)) continue;
    of.told.push(part);
    ctx.emit({ type: 'MagmaLoose', tile: t, way });
  }
}
