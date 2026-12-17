/** Mock-up probe (not for master): the discovered blocks at the map's edge below the surface. */
import { readFileSync } from 'node:fs';
import { InProcessHost } from '@app/sim-host';
import { contentRegistry } from '@content/loader';
import { TileFlag, TileKind } from '@core/map3d';

export async function edge(file: string): Promise<unknown> {
  const registry = contentRegistry();
  const host = new InProcessHost(registry);
  await host.load(new Uint8Array(readFileSync(file)));
  const map = host.readers.map;
  const mats = registry.table('materials');
  const out: string[] = [`w ${map.w} h ${map.h} d ${map.d}`];
  const edges: [number, number][] = [];
  for (let x = 0; x < map.w; x += 1) { edges.push([x, 0]); edges.push([x, map.h - 1]); }
  for (let y = 1; y < map.h - 1; y += 1) { edges.push([0, y]); edges.push([map.w - 1, y]); }
  for (const [x, y] of edges) {
    const surf = map.columnSurfaceZ(x, y);
    const found: string[] = [];
    for (let z = surf - 2; z >= Math.max(0, surf - 8); z -= 1) {
      const i = map.index(x, y, z);
      const d = (map.flagsAt(i) & TileFlag.Discovered) !== 0;
      if (d) found.push(`z${z}:${TileKind[map.kindAt(i)]}:${map.materialAt(i)}`);
    }
    if (found.length > 0) out.push(`(${x},${y}) surf ${surf}: ${found.join(' ')}`);
  }
  return out.join('\n');
}
