/**
 * T-941: the picture golden of the plants layer (23 § Graphical mode › Plants), through T-935's
 * iso machinery (`iso-harness.ts`). The played fixture's surface by its farm plot and the woods
 * round it, in summer and in winter, turned once: trees in two shapes and their shades, shrubs with
 * fruit, a sapling set beside the plot, and the plot's barley set to each growth stage with one
 * ready crop sparkling (drawn off Reduced motion, on the sparkle's phase).
 *
 * The fixture is in early spring and its barley at the first stage, so the golden sets the crops'
 * stages by direct setup and draws through readers whose calendar says the season of the view:
 * playing it forward to winter takes about a hundred thousand ticks. Rewritten only by
 * `npm run golden:update -- iso/plants-woods`; the PNGs go to `out/golden-iso/`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { PlantsReader } from '@systems/plants';
import { drawView, hashOf, isoFixture, isoRegistry, type IsoView, writePng } from './iso-harness';

const NAME = 'iso/plants-woods';
const file = new URL('./plants-woods.json', import.meta.url);

interface WoodsView extends IsoView {
  /** 0 spring … 3 winter. */
  readonly season: number;
}

interface WoodsGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly views: readonly WoodsView[];
}

/** The readers as they are, but for the calendar's season. */
function inSeason(readers: ReaderSet, season: number): ReaderSet {
  const calendar = new Proxy(readers.calendar, { get: (t, p) => (p === 'season' ? season : Reflect.get(t, p)) });
  return new Proxy(readers, {
    get: (t, p) => {
      if (p === 'calendar') return calendar;
      const v = Reflect.get(t, p) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

const updating = (): boolean => process.env['DEEPHOLM_GOLDEN_UPDATE'] === NAME || process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'all';

describe('T-941 the plants picture golden', () => {
  it(`plants-woods matches test/golden/iso/plants-woods.json`, async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as WoodsGolden;
    const game = await isoFixture({ fixture: golden.fixture, ticks: 0 });
    const readers = game.world.readers;
    // The plot's barley at the four stages, in turn along the plot, the last one ready.
    const plants = readers.of<PlantsReader>('07');
    const crops = plants.crops();
    expect(crops.length).toBeGreaterThanOrEqual(5);
    crops.forEach((id, n) => {
      const crop = game.world.entities.get(id, C.Crop);
      if (crop === undefined) return;
      const stage = Math.min(3, n % 5) as 0 | 1 | 2 | 3;
      game.world.entities.add(id, C.Crop, { ...crop, stage, growth: n % 5 === 4 ? 1_000_000_000 : 0 });
    });
    expect(crops.filter((id) => plants.cropReady(plants.cropInfo(id)?.tile ?? -1)).length).toBeGreaterThan(0);
    // An oak sapling on the grass beside the plot.
    const map = game.map;
    const sapling = map.index(32, 94, 27);
    expect(map.kindAt(sapling)).toBe(TileKind.Floor);
    map.setKind(sapling, TileKind.Sapling, isoRegistry().table('materials').index('oak'));

    const views = golden.views.map((view, n) => {
      const r = drawView(inSeason(readers, view.season), view, 1);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/plants-woods-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 60_000);
});
