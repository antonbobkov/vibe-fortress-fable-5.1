/**
 * Where a brook can be shut from bank to bank: `02-systems/08-animals-and-domestication.md` § Habits,
 * works_terrain, *The row*. A row is a run of beds, each touching the next by a side or a corner, whose ends
 * touch the ground of two banks; what is laid on it stands at the banks' level, so whoever comes to one end can step along
 * it to the other. Two banks are two when no ground joins them within `DAM_ROUND_TILES` of the row.
 */

import { TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { DAM_ROUND_TILES } from './constants';

export interface RowHost {
  readonly map: Map3D;
  /** A walker can stand on the tile. */
  walks(tile: TileIndex): boolean;
  /** The column is ground: neither water nor a dam. */
  ground(x: number, y: number): boolean;
  /** The bed holds a whole tile of dam. */
  laid(bed: TileIndex): boolean;
}

export interface Row {
  /** The beds from one bank to the other. */
  readonly beds: readonly TileIndex[];
  /** Those with no dam yet, in the same order. */
  readonly open: readonly TileIndex[];
}

/**
 * Every bed of `beds` that a row can start from, with its best row of at most `most` beds: the fewest open beds, then
 * the fewest beds.
 */
export function rowsOf(host: RowHost, beds: readonly TileIndex[], most: number): Row[] {
  const { map } = host;
  const may = new Set(beds);
  const ends = new Map<TileIndex, readonly TileIndex[]>();
  const endsOf = (bed: TileIndex): readonly TileIndex[] => {
    let e = ends.get(bed);
    if (e === undefined) {
      const top = map.above(bed);
      e = top < 0 ? [] : map.neighbors8(top).filter((t) => host.ground(map.xOf(t), map.yOf(t)) && host.walks(t) && !cutsCorner(map, top, t));
      ends.set(bed, e);
    }
    return e;
  };
  const rows: Row[] = [];
  for (const start of Array.from(may)) {
    const from = endsOf(start);
    if (from.length === 0) continue;
    const bank = banksAround(host, start);
    const near = from.map(bank);
    const other = (bed: TileIndex): boolean => endsOf(bed).some((t) => { const b = bank(t); return b !== 0 && near.some((a) => a !== 0 && a !== b); });
    // The fewest open beds on a run of exactly `n` beds from the start to each bed.
    let runs = new Map<TileIndex, Run>([[start, { bed: start, open: host.laid(start) ? 0 : 1, before: null }]]);
    let best: Run | null = null;
    for (let n = 1; n <= most && runs.size > 0; n += 1) {
      for (const run of Array.from(runs.values())) if ((best === null || run.open < best.open) && other(run.bed)) best = run;
      const next = new Map<TileIndex, Run>();
      for (const run of Array.from(runs.values())) {
        const top = map.above(run.bed);
        for (const bed of map.neighbors8(run.bed)) {
          if (!may.has(bed) || cutsCorner(map, top, map.above(bed))) continue;
          const open = run.open + (host.laid(bed) ? 0 : 1);
          if ((best !== null && open >= best.open) || open >= (next.get(bed)?.open ?? Infinity)) continue;
          next.set(bed, { bed, open, before: run });
        }
      }
      runs = next;
    }
    if (best === null) continue;
    const row: TileIndex[] = [];
    for (let run: Run | null = best; run !== null; run = run.before) row.unshift(run.bed);
    rows.push({ beds: row, open: row.filter((b) => !host.laid(b)) });
  }
  return rows;
}

interface Run {
  readonly bed: TileIndex;
  readonly open: number;
  readonly before: Run | null;
}

/** Whether a step between two neighbours on one level is a diagonal past something solid (22 § Edges). */
function cutsCorner(map: Map3D, a: TileIndex, b: TileIndex): boolean {
  if (map.xOf(a) === map.xOf(b) || map.yOf(a) === map.yOf(b)) return false;
  const z = map.zOf(a);
  return solid(map.kindAt(map.index(map.xOf(b), map.yOf(a), z))) || solid(map.kindAt(map.index(map.xOf(a), map.yOf(b), z)));
}

function solid(kind: TileKind): boolean {
  return kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

/** The number of the bank a tile lies on, the ground joined side by side within `DAM_ROUND_TILES` of `centre`; 0 for no ground. */
function banksAround(host: RowHost, centre: TileIndex): (tile: TileIndex) => number {
  const { map } = host;
  const x0 = Math.max(0, map.xOf(centre) - DAM_ROUND_TILES);
  const y0 = Math.max(0, map.yOf(centre) - DAM_ROUND_TILES);
  const w = Math.min(map.w - 1, map.xOf(centre) + DAM_ROUND_TILES) - x0 + 1;
  const h = Math.min(map.h - 1, map.yOf(centre) + DAM_ROUND_TILES) - y0 + 1;
  const bank = new Uint8Array(w * h);
  let banks = 0;
  for (let first = 0; first < bank.length; first += 1) {
    if (bank[first] !== 0 || !host.ground(x0 + (first % w), y0 + Math.floor(first / w))) continue;
    banks += 1;
    bank[first] = banks;
    const queue = [first];
    for (let c = queue.pop(); c !== undefined; c = queue.pop()) {
      const x = c % w;
      const y = Math.floor(c / w);
      for (const [i, j] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (i < 0 || j < 0 || i >= w || j >= h || bank[j * w + i] !== 0 || !host.ground(x0 + i, y0 + j)) continue;
        bank[j * w + i] = banks;
        queue.push(j * w + i);
      }
    }
  }
  return (tile) => {
    const x = map.xOf(tile) - x0;
    const y = map.yOf(tile) - y0;
    return x < 0 || y < 0 || x >= w || y >= h ? 0 : (bank[y * w + x] ?? 0);
  };
}
