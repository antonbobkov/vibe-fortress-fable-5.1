/**
 * T-935: the picture goldens of the graphical map (`01-architecture/graphical-mode.md` § Testing).
 * Each `iso-*.json` names a fixture, the ticks played, a setup and its views; each view's hash is
 * the sha256 of the RGBA buffer the raster backend draws. `npm run golden:update -- iso-<name>`
 * rewrites the hashes and writes each view's PNG to `out/golden-iso/<name>-<n>.png`; a view whose
 * hash does not match writes its PNG there too, to look at.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawView, hashOf, type IsoGolden, isoFixture, writePng } from './iso-harness';

const dir = fileURLToPath(new URL('.', import.meta.url));
const names = readdirSync(dir).filter((f) => /^iso-.*\.json$/.test(f)).map((f) => f.replace(/\.json$/, '')).sort();

function updating(name: string): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === name || v === `iso/${name}` || v === 'all';
}

describe('T-935 the iso picture goldens', () => {
  for (const name of names) {
    it(`${name} matches test/golden/iso/${name}.json`, async () => {
      const file = `${dir}${name}.json`;
      const golden = JSON.parse(readFileSync(file, 'utf8')) as IsoGolden;
      const game = await isoFixture(golden);
      const views = golden.views.map((view, n) => {
        const r = drawView(game.world.readers, view);
        const hash = hashOf(r);
        if (updating(name) || hash !== view.hash) writePng(`out/golden-iso/${name}-${n}${updating(name) ? '' : '.actual'}.png`, r);
        return { ...view, hash };
      });
      if (updating(name)) {
        writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
        return;
      }
      expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
    }, 60_000);
  }
});
