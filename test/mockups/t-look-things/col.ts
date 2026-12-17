/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up probe, not for master */
// Probe (not for master): the columns of some tiles.
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { TileFlag, TileKind } from '@core/map3d';
export async function col(file: string, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): Promise<string> {
  const registry = contentRegistry();
  const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
  const map = (game.world as any).map;
  const names: Record<number, string> = Object.fromEntries(Object.entries(TileKind).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
  const out: string[] = [];
  for (let z = z1; z >= z0; z -= 1) {
    out.push(`z${z}`);
    for (let y = y0; y <= y1; y += 1) {
      let line = `${String(y).padStart(3)} `;
      for (let x = x0; x <= x1; x += 1) {
        const a = map.index(x, y, z);
        const k = map.kindAt(a);
        const f = map.flagsAt(a);
        const c = k === TileKind.Wall ? ((f & TileFlag.Engraved) ? 'E' : (f & TileFlag.Smoothed) ? 'S' : '#') : k === TileKind.Floor ? '.' : k === TileKind.Open ? ' ' : (names[k] ?? '?')[0];
        line += c;
      }
      out.push(line);
    }
  }
  return out.join('\n');
}
