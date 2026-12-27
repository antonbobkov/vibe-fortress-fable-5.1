/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823, mock-up code: a level as text, for choosing the place. */
import { TileKind, TileFlag } from '@core/map3d';
import { flowerTile } from '@core/flowers';
import { C, type Stage } from './mock';
const SIGN: Record<number, string> = { [TileKind.Floor]: '.', [TileKind.Tree]: 'T', [TileKind.Sapling]: 't', [TileKind.Shrub]: 's', [TileKind.Boulder]: 'O', [TileKind.Ramp]: '/', [TileKind.Stair]: '>' };
export function plan(s: Stage, z: number, x0: number, y0: number, x1: number, y1: number, share = 12): string {
  const m = s.map; const b = new Set<number>(); for (const id of s.e.with(C.Building)) for (const t of s.e.get(id, C.Building).footprint) b.add(t);
  let out = `z${z}   ` + Array.from({ length: x1 - x0 + 1 }, (_, k) => String((x0 + k) % 10)).join('') + ` from ${x0}\n`;
  for (let y = y0; y <= y1; y++) { let r = `${String(y).padStart(4)}  `; for (let x = x0; x <= x1; x++) { const i = m.index(x, y, z); const k = m.kindAt(i); const f = m.flagsAt(i); let c = SIGN[k] ?? (k === TileKind.Wall ? '#' : k === 0 ? ' ' : '?'); if ((f & TileFlag.Discovered) === 0) c = '~'; else if (b.has(i)) c = 'B'; else if (c === '.' && (f & TileFlag.Grass) !== 0) c = flowerTile(share, x, y, z) ? '*' : ','; if ((m.fluid[i] & 7) > 0) c = 'w'; r += c; } out += r + '\n'; }
  return out;
}
