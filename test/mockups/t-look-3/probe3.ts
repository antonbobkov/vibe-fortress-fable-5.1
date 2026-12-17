/** Mock-up probes (not for master): where the magma lies in the rock playground; the save's hour. */
import { readFileSync } from 'node:fs';
import { HeadlessGame } from '@app/headless';
import { Playground } from '@app/playground';
import { contentRegistry } from '@content/loader';
import { FLUID_LEVEL_MASK, FLUID_TYPE_BIT } from '@core/map3d';

export async function magma(): Promise<unknown> {
  const registry = contentRegistry();
  const pg = new Playground('rock', registry);
  const host = (pg as unknown as { game: HeadlessGame }).game;
  const map = host.world.readers.map;
  const out: Record<number, { n: number; x: number; y: number }> = {};
  for (let z = 0; z < map.d; z += 1) {
    let n = 0;
    let sx = 0;
    let sy = 0;
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
      const f = map.fluidAt(map.index(x, y, z));
      if ((f & FLUID_LEVEL_MASK) > 0 && (f & FLUID_TYPE_BIT) !== 0) { n += 1; sx += x; sy += y; }
    }
    if (n > 0) out[z] = { n, x: Math.round(sx / n), y: Math.round(sy / n) };
  }
  return { w: map.w, h: map.h, d: map.d, start: pg.start(), out };
}

export function keys(o: object): string[] {
  return Object.keys(o);
}

