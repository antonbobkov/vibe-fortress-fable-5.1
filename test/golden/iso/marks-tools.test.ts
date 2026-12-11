/**
 * T-937 picture golden `iso/marks-tools`: the marks of the tools on the graphical map (23 §
 * Graphical mode › Cursor and marks), on the played fixture's surface at two turns and zooms: a
 * dig box being drawn over trees, a zone rectangle with its valid and blocked tiles, a carpenter's
 * workshop ghost by the woods (a tree it fells crossed), the cursor and the hover outline. The marks
 * are made from the world (validity by what each tile holds), so the picture moves with the layer
 * only.
 * `npm run golden:update -- iso/marks-tools` rewrites the hashes and writes each view's PNG to
 * `out/golden-iso/marks-tools-<n>.png`; a view whose hash does not match writes its PNG there too.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import type { GhostTile, MapMark } from '@render/map-marks';
import { Palette } from '@render/palette';
import type { Raster } from '@render/sprites/raster';
import { hashOf, isoAtlas, isoFixture, isoRegistry, type IsoView, writePng } from './iso-harness';

const NAME = 'iso/marks-tools';
const file = fileURLToPath(new URL('./marks-tools.json', import.meta.url));

interface ToolsGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly ticks: number;
  /** The tools' tiles on the view's level: the dig box's and the zone's corners, the ghost's origin, the cursor and the pointer. */
  readonly dig: readonly [number, number, number, number];
  readonly zone: readonly [number, number, number, number];
  readonly ghost: readonly [number, number];
  readonly cursor: readonly [number, number];
  readonly hover: readonly [number, number];
  readonly views: readonly IsoView[];
}

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === NAME || v === 'all';
}

/** A tile a zone or a workshop may take: a floor (grass, soil, a felled tree's) with no building on it. */
function standable(readers: ReaderSet, i: TileIndex): boolean {
  const k = readers.map.kindAt(i);
  return (k === TileKind.Floor || k === TileKind.Tree || k === TileKind.Shrub || k === TileKind.Sapling) && readers.map.buildingAt(i) === 0;
}

function marksOf(readers: ReaderSet, g: ToolsGolden, z: number): MapMark[] {
  const map = readers.map;
  const [dx0, dy0, dx1, dy1] = g.dig;
  const [zx0, zy0, zx1, zy1] = g.zone;
  const ok: TileIndex[] = [];
  const bad: TileIndex[] = [];
  for (let y = zy0; y <= zy1; y += 1) {
    for (let x = zx0; x <= zx1; x += 1) {
      const i = map.index(x, y, z);
      (standable(readers, i) && map.kindAt(i) === TileKind.Floor ? ok : bad).push(i);
    }
  }
  const tiles: GhostTile[] = [];
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 3; dx += 1) {
      const i = map.index(g.ghost[0] + dx, g.ghost[1] + dy, z);
      tiles.push({ tile: i, ok: standable(readers, i), fells: map.kindAt(i) === TileKind.Tree });
    }
  }
  return [
    { kind: 'box', a: { x: dx0, y: dy0, z }, b: { x: dx1, y: dy1, z }, style: 'drawing' },
    { kind: 'tiles', tiles: ok, style: 'zone_ok' },
    { kind: 'tiles', tiles: bad, style: 'zone_bad' },
    { kind: 'ghost', at: { x: g.ghost[0], y: g.ghost[1], z }, building: 'carpenter', orientation: 0, tiles },
    { kind: 'hover', at: { x: g.hover[0], y: g.hover[1], z } },
    { kind: 'cursor', at: { x: g.cursor[0], y: g.cursor[1], z } },
  ];
}

function draw(readers: ReaderSet, view: IsoView, marks: readonly MapMark[]): Raster {
  const registry = isoRegistry();
  const atlas = isoAtlas();
  const renderer = new IsoRenderer({ registry, palette: new Palette(registry), atlas });
  const camera = new IsoCamera(readers.map);
  camera.resize(view.w, view.h);
  camera.zoom = view.zoom;
  camera.turnBy(toTurn(view.turn));
  camera.centreOn(view.centre[0], view.centre[1], view.z);
  const list = renderer.build({ readers, view: { reducedMotion: true }, camera, marks, animMs: 0 });
  return new RasterBackend(atlas).draw(list);
}

describe('T-937 golden: the tools\' marks on the graphical map', () => {
  it('iso/marks-tools matches test/golden/iso/marks-tools.json', async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as ToolsGolden;
    const game = await isoFixture(golden);
    const readers = game.world.readers;
    const views = golden.views.map((view, n) => {
      const r = draw(readers, view, marksOf(readers, golden, view.z));
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/marks-tools-${n}${updating() ? '' : '.actual'}.png`, r);
      return { ...view, hash };
    });
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 60_000);
});
