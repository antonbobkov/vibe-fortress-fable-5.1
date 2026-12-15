// Probe (not for master): the zones of a save, with their tiles' bounds.
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';

export async function probe(file: string): Promise<string> {
  const registry = contentRegistry();
  const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
  const rr = game.world.readers as unknown as { of<T>(id: string): T; map: any };
  const r = { map: rr.map, buildings: rr.of<any>("14") } as unknown as { buildings: { zonesOfType(t: string): number[]; zone(id: number): { type: string; tiles: readonly number[] } | undefined }; map: { w: number; h: number; coords?: (i: number) => unknown } };
  const map = r.map;
  const out: string[] = [`map ${map.w}x${map.h}`];
  for (const type of ['stockpile', 'farm_plot', 'meeting_area', 'pasture', 'garbage_dump']) {
    for (const id of r.buildings.zonesOfType(type)) {
      const z = r.buildings.zone(id);
      if (z === undefined) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, zz = -1;
      for (const i of z.tiles) {
        const x = i % map.w; const y = Math.floor(i / map.w) % map.h; zz = Math.floor(i / (map.w * map.h));
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      out.push(`${type} #${id}: ${z.tiles.length} tiles x ${x0}-${x1} y ${y0}-${y1} z ${zz}`);
    }
  }
  return out.join('\n');
}
