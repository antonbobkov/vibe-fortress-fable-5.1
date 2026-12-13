/**
 * T-1180 picture golden `iso/creatures-needs` (23 § Graphical mode › Creatures › Need poses): a flat
 * test world round a built hearth with a dwarf at each need pose, its errand staged
 * (`need-poses-world.ts`): two warming their hands at the fire, one huddled sheltering by it, one on
 * a chair by the fire turned to it, two talking (a puff over each on its gesture), one drinking with
 * its mug and one eating its bread, and one idle on a comfort errand far from the fire. Drawn by the
 * iso renderer through the raster backend at zooms 2 and 4, at several turns, on the frame clock
 * (`animMs`) where a view gives one, else held with Reduced motion. `npm run golden:update --
 * iso/creatures-needs` rewrites the hashes and writes the PNGs to `out/golden-iso/creatures-needs-<n>.png`;
 * a view that fails writes its PNG there too.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawView, hashOf, type IsoView, writePng } from './iso-harness';
import { needsWorld } from './need-poses-world';

interface NeedsView extends IsoView {
  /** The frame clock, ms; 0 or absent: drawn with Reduced motion. */
  readonly animMs?: number;
}

interface NeedsGolden {
  readonly $note: string;
  readonly seed: string;
  readonly views: readonly NeedsView[];
}

const NAME = 'creatures-needs';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

describe('T-1180 golden: the need and leisure poses on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as NeedsGolden;
    const n = needsWorld(golden.seed);
    const views = golden.views.map((view, k) => {
      const r = drawView(n.w.game.world.readers, view, view.animMs ?? 0);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/${NAME}-${k}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 120_000);
});
