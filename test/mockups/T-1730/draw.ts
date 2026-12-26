/**
 * Draws T-1730's pictures from saves: `draw.ts <views.json> <folder of saves> <out dir>`, each view a save, a rectangle
 * and the options to draw it with, and `until` the species to run the save on to.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { loadGame } from '@app/game-save';
import { encodePng, gameGlyphMasks, mapCells, rasterize, viewAround } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { compositorOf } from './options';

interface View { name: string; save: string; until?: string; x?: number; y?: number; z?: number; on?: string; cols: number; rows: number; scale?: number; options: string[] }

export async function main([views, saves, out]: string[]): Promise<void> {
  const registry = contentRegistry();
  const masks = gameGlyphMasks(new Uint8Array(readFileSync(new URL('../../../src/assets/unscii-8.ttf', import.meta.url))), registry);
  const all = JSON.parse(readFileSync(views as string, 'utf8')) as View[];
  for (const save of new Set(all.map((v) => `${v.save}|${v.until ?? ''}`))) {
    const [file, until] = save.split('|') as [string, string];
    const { game } = await loadGame(new Uint8Array(readFileSync(join(saves as string, file))), { registry });
    // Run on to a species' coming (the restless dead rise at dusk), four days at most.
    const comes = until === '' ? -1 : registry.table('creatures').index(until);
    const here = (): boolean => game.world.readers.entities.with(C.Creature).some((id) => game.world.readers.entities.get(id, C.Creature)?.species === comes);
    if (comes >= 0) for (let n = 0; n < 960 && !here(); n += 1) game.world.run(50);
    if (comes >= 0) console.log(file, 'hour', game.world.calendar.hour, 'tick', game.world.calendar.tick, here());
    const r = game.world.readers;
    for (const v of all.filter((w) => `${w.save}|${w.until ?? ''}` === save)) {
      let { x, y, z } = v as { x: number; y: number; z: number };
      if (v.on !== undefined) {
        const species = registry.table('creatures').index(v.on);
        const found = r.entities.with(C.Creature).filter((id) => r.entities.get(id, C.Creature)?.species === species).map((id) => r.entities.get(id, C.Position)!);
        console.log(v.name, v.on, found.map((p) => `${p.x},${p.y},${p.z}`).join(' '));
        if (found[0] === undefined) continue;
        ({ x, y, z } = found[0]);
      }
      const view = viewAround(r, x, y, z, v.cols, v.rows);
      console.log(v.name, JSON.stringify(view));
      for (const option of v.options) {
        const cells = mapCells(r, registry, view, compositorOf(r, registry, option));
        writeFileSync(join(out as string, `${v.name}-${option}.png`), encodePng(rasterize(cells, masks, v.scale ?? 2), (d) => deflateSync(d)));
      }
    }
  }
}
