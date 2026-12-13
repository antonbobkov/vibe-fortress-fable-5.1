/**
 * T-1129, T-1141 picture golden `iso/creatures-work` (23 § Graphical mode › Creatures › Work poses):
 * a flat test world with a dwarf at each kind of work and rest (`work-poses-world.ts`): a miner
 * swinging its pick, a builder tapping with a hammer, a mason with mallet and chisel, a craftsdwarf
 * at its workshop, a farmer stooped over its plot, a fisher with a rod, a dwarf eating on a chair at
 * a table, and one wading in a shallow pool. Played until all are at it, then drawn by the iso
 * renderer through the raster backend at zooms 1 and 2, two turns, on the frame clock (`animMs`)
 * where a view gives one, else held with Reduced motion. `npm run golden:update -- iso/creatures-work`
 * rewrites the hashes and writes the PNGs to `out/golden-iso/creatures-work-<n>.png`; a view that
 * fails writes its PNG there too.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SceneLayers } from '@render/scene/scene';
import { drawView, hashOf, isoRegistry, type IsoView, writePng } from './iso-harness';
import { choresWorld, working } from './work-poses-world';

interface WorkView extends IsoView {
  /** The frame clock, ms; 0 or absent: drawn with Reduced motion. */
  readonly animMs?: number;
}

interface WorkGolden {
  readonly $note: string;
  readonly seed: string;
  readonly views: readonly WorkView[];
}

const NAME = 'creatures-work';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

describe('T-1129 T-1141 golden: the work and rest poses on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as WorkGolden;
    const c = choresWorld(golden.seed);
    const scene = new SceneLayers(isoRegistry());
    const posed = (): boolean => {
      scene.beginFrame(c.w.game.world.readers, {});
      return [c.miner, c.builder, c.mason, c.crafter, c.farmer, c.fisher].every((id) => working(c.w, id)) && scene.seat(c.eater)?.eating === true;
    };
    c.w.until(posed, 1500);
    expect(posed()).toBe(true);
    const views = golden.views.map((view, n) => {
      const r = drawView(c.w.game.world.readers, view, view.animMs ?? 0);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/${NAME}-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 120_000);
});
