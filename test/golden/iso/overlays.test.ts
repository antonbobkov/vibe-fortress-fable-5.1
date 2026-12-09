/**
 * T-944 picture golden `iso/overlays` (23 § Graphical mode › Overlays): designations, zones and
 * the stockpile usage on the reference fortress. Its surface with the zones, the first stockpile
 * selected (twice the tint, a solid border) and the usage bands; a level down, a dig designated
 * round the farm hall with the priority digits, at another turn; two levels down, dig designated
 * into rock the dwarves have not found (the dashed outlines) beside the stair shaft. Drawn by the
 * iso renderer through the raster backend, still (Reduced motion). `npm run golden:update --
 * iso/overlays` rewrites the hashes and writes the PNGs to `out/golden-iso/overlays-<n>.png`; a
 * view that fails writes its PNG there too.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { HeadlessGame } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { BuildingsReader } from '@systems/buildings';
import { hashOf, type IsoView, isoAtlas, isoFixture, isoRegistry, writePng } from './iso-harness';

/** A box designated (x0, y0, x1, y1, z): every wall in it, found or not, at a priority. */
interface Designated {
  readonly kind: string;
  readonly box: readonly [number, number, number, number, number];
  readonly priority: number;
}

interface OverlaysView extends IsoView {
  readonly overlays: readonly string[];
  /** The stockpile selected, by its place among the fixture's stockpiles. */
  readonly selectStockpile?: number;
}

interface OverlaysGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly ticks: number;
  readonly designate: readonly Designated[];
  readonly views: readonly OverlaysView[];
}

const NAME = 'overlays';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

function designate(game: HeadlessGame, d: Designated): void {
  const map = game.map;
  const [x0, y0, x1, y1, z] = d.box;
  const tiles: TileIndex[] = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = map.index(x, y, z);
      if (map.kindAt(i) === TileKind.Wall) tiles.push(i);
    }
  }
  expect(tiles.length).toBeGreaterThan(0);
  const r = game.world.applyCommand({ type: 'Designate', kind: d.kind, tiles, priority: d.priority });
  expect(r.ok, JSON.stringify(r)).toBe(true);
}

describe('T-944 golden: designations, zones and the stockpile usage on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as OverlaysGolden;
    const game = await isoFixture(golden);
    for (const d of golden.designate) designate(game, d);
    const readers = game.world.readers;
    const stockpiles = readers.of<BuildingsReader>('14').zonesOfType('stockpile');
    const registry = isoRegistry();
    const palette = new Palette(registry);
    const atlas = isoAtlas();
    const views = golden.views.map((view, n) => {
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const camera = new IsoCamera(readers.map);
      camera.resize(view.w, view.h);
      camera.zoom = view.zoom;
      camera.turnBy(toTurn(view.turn));
      camera.centreOn(view.centre[0], view.centre[1], view.z);
      const selectedZone = view.selectStockpile === undefined ? 0 : (stockpiles[view.selectStockpile] ?? 0);
      const list = renderer.build({ readers, view: { overlays: view.overlays, selectedZone, reducedMotion: true }, camera, marks: [], animMs: 0 });
      const r = new RasterBackend(atlas).draw(list);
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
