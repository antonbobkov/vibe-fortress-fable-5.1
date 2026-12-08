/**
 * T-939 picture golden `iso/buildings`: the reference fortress's workshop row at the four turns of
 * the camera and its gate (a door between walls, cage traps, a lever, a drawbridge) at two, drawn
 * by the iso renderer through the raster backend (23 § Graphical mode › Buildings). The views are
 * hashed as T-935's `iso-*` goldens are; `npm run golden:update -- iso/buildings` rewrites the
 * hashes and writes each view's PNG to `out/golden-iso/buildings-<n>.png`, and a view whose hash
 * does not match writes its PNG there too, to look at.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawView, hashOf, type IsoGolden, isoFixture, writePng } from './iso-harness';

const file = fileURLToPath(new URL('./buildings.json', import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === 'iso/buildings' || v === 'all';
}

describe('T-939 golden: buildings on the graphical map', () => {
  it('iso/buildings matches test/golden/iso/buildings.json', async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as IsoGolden;
    const game = await isoFixture(golden);
    const views = golden.views.map((view, n) => {
      const r = drawView(game.world.readers, view);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/buildings-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 60_000);
});
