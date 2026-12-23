/**
 * `03-terrain-and-mining.md` § Barrows, Opening: which tiles of an order would open a shut barrow,
 * for the UI's dialog and status line (24 § Confirmations).
 */

import type { Command } from '@core/commands';
import { Designation } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { TileIndex } from '@core/types';
import { cubeSize, LINE_STEP } from './blast';
import { blastChargeOf, designationOf } from './commands';
import { BARROW_CHAMBER_REACH, BLAST_CAP_KEGS, BURST_RUNE_LENGTH, OIL_KEGS } from './constants';

/** The box of tiles that change when a tile is worked: offsets from it. */
interface Cut { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }

const level = (z0: number, z1: number): Cut => ({ x0: 0, x1: 0, y0: 0, y1: 0, z0, z1 });

/** The kinds that cut ground. A channel changes the tile under it too, and a ramp the one over it (§ Tile transitions). */
const CUTS: Readonly<Partial<Record<Designation, Cut>>> = {
  [Designation.Dig]: level(0, 0), [Designation.StairsUp]: level(0, 0), [Designation.StairsDown]: level(0, 0),
  [Designation.StairsUpDown]: level(0, 0), [Designation.Channel]: level(-1, 0), [Designation.Ramp]: level(0, 1),
};

/** What a tile of the command cuts; null for a kind that cuts nothing. */
function cutOf(kind: Designation, cmd: Command): Cut | null {
  if (kind !== Designation.Blast) return CUTS[kind] ?? null;
  const parsed = blastChargeOf(cmd);
  if (parsed === null) return null;
  const { count, charge } = parsed;
  if (charge?.charge === 'rune') {
    const [dx, dy] = LINE_STEP[charge.dir];
    const run = BURST_RUNE_LENGTH - 1;
    return { x0: Math.min(0, dx * run), x1: Math.max(0, dx * run), y0: Math.min(0, dy * run), y1: Math.max(0, dy * run), z0: 0, z1: 0 };
  }
  const { width, height } = cubeSize(charge === undefined ? count : Math.min(BLAST_CAP_KEGS, count * OIL_KEGS));
  const half = (width - 1) >> 1;
  return { x0: -half, x1: half, y0: -half, y1: half, z0: 0, z1: height - 1 };
}

/**
 * The tiles of a `Designate` or `DesignateStairwell` whose work would open a shut barrow, each with
 * the barrows it would open. A tile that is cut shows the 26 about it (§ Discovery), so whatever is cut
 * within a tile of a chamber opens it: the mound's own walls, the ground beside and under the chamber,
 * and every tile of a blast.
 */
export function barrowsOpenedBy(
  map: Pick<MapReader, 'unpack' | 'index'>,
  barrows: readonly { readonly centre: TileIndex; readonly opened: boolean }[],
  cmd: Command,
): Map<TileIndex, number[]> {
  const out = new Map<TileIndex, number[]>();
  if (!barrows.some((b) => !b.opened)) return out;
  let tiles: readonly TileIndex[] = [];
  let cut: Cut | null = null;
  if (cmd.type === 'Designate') {
    const kind = designationOf(cmd['kind']);
    cut = kind === null ? null : cutOf(kind, cmd);
    tiles = (cmd['tiles'] as readonly TileIndex[] | undefined) ?? [];
  } else if (cmd.type === 'DesignateStairwell') {
    const [x, y, top, bottom] = [Number(cmd['x']), Number(cmd['y']), Number(cmd['zTop']), Number(cmd['zBottom'])];
    cut = level(0, 0);
    tiles = Array.from({ length: Math.max(0, top - bottom + 1) }, (_, k) => map.index(x, y, top - k));
  }
  if (cut === null) return out;
  const { x0, x1, y0, y1, z0, z1 } = cut;
  const side = BARROW_CHAMBER_REACH + 1;
  const middles = barrows.map((b) => map.unpack(b.centre));
  for (const tile of tiles) {
    const t = map.unpack(tile);
    const opens = barrows.flatMap((b, k) => {
      const c = middles[k] as { x: number; y: number; z: number };
      return !b.opened && t.x + x1 >= c.x - side && t.x + x0 <= c.x + side && t.y + y1 >= c.y - side && t.y + y0 <= c.y + side &&
        t.z + z1 >= c.z - 1 && t.z + z0 <= c.z + 1 ? [k] : [];
    });
    if (opens.length > 0) out.set(tile, opens);
  }
  return out;
}
