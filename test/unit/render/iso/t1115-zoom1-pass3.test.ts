/**
 * T-1115 (third pass): the frame at zoom 1 over a big fortress. The frame composer draws the cells a
 * buried picture reaches again over a low base, the background and the layers of the levels up to the
 * lowest with buried pictures, kept as the base is, so the floor under a flowing river is not drawn
 * again as the river moves; and a layer above only where its ops reach (elsewhere its canvas is
 * clear), so a layer whose pictures lie away from the river draws nothing again. And the fluids layer's moving pass is asked only on the tiles
 * whose fluid may move (active, misty, smoky or burning), which the readers of 04 and 05 list, not
 * on every tile the cut shows.
 */

import { describe, expect, it, vi } from 'vitest';
import { TileFlag } from '@core/map3d';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;

const VIEW_W = 240;
const VIEW_H = 160;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A layer of the diamonds given, its bounds theirs (or wider). */
function layerOf(key: string, ops: DrawOp[], bounds = { x0: 0, y0: 0, x1: VIEW_W, y1: VIEW_H }): DrawLayer {
  return { key, version: 0, ops, bounds };
}

/**
 * Two levels: the lower one a floor and a river of moving pictures in the middle, a step further
 * each frame; the upper one (the last with a layer in view) a layer whose pictures lie in two far
 * corners, its bounds the whole view, and a creature away from the river.
 */
function list(step: number): DrawList {
  const floor: DrawOp[] = [];
  for (let j = 0; j < 12; j += 1) for (let i = 0; i < 14; i += 1) floor.push(diamond(10 + i * 16, 8 + j * 12, 0x203040 + ((i + j) % 4) * 0x081008, 1));
  const river: DrawOp[] = [];
  for (let k = 0; k < 6; k += 1) river.push(diamond(100 + k * 6 + (step % 3), 70 + (k % 2) * 4, 0x2050c0 + k * 0x010203, 0.6, 10, 6));
  const corners = [diamond(14, 10, 0x806040, 1), diamond(22, 16, 0x806040, 0.7), diamond(220, 146, 0x608040, 1), diamond(212, 140, 0x608040, 0.7)];
  const levels: DrawLevel[] = [
    { z: 0, layers: [layerOf('floor', floor)], moving: river },
    { z: 1, layers: [layerOf('corners', corners)], moving: [diamond(30 + step, 130, 0xc0c040, 1, 8, 6)] },
  ];
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 1, background: 0x101018, levels, top: [] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('T-1115 the cells of a buried picture drawn again over a low base, a layer above only where its ops reach', () => {
  it('draws neither the floor under the moving river nor a layer whose pictures lie away from it, with the pixels of the backend drawing every layer and op', () => {
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, palette, { compose: false });
    const draws = composed as unknown as { layer: (ctx: unknown, l: DrawLayer) => boolean; layerWithin: (ctx: unknown, l: DrawLayer) => void };
    const layer = vi.spyOn(draws, 'layer');
    const within = vi.spyOn(draws, 'layerWithin');
    const cornersDrawn: number[] = [];
    const floorDrawn: number[] = [];
    for (let step = 0; step < 4; step += 1) {
      const l = list(step);
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      layer.mockClear();
      within.mockClear();
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      const of = (key: string): number => [...layer.mock.calls, ...within.mock.calls].filter((c) => (c[1] as DrawLayer).key === key).length;
      cornersDrawn.push(of('corners'));
      floorDrawn.push(of('floor'));
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b)).toBe(0);
    }
    // The first frame draws the low base too; then the river's cells are copied from it, and the corners' layer is not drawn.
    expect(floorDrawn.slice(1)).toEqual([0, 0, 0]);
    expect(cornersDrawn.slice(1)).toEqual([0, 0, 0]);
  });
});

describe('T-1115 the fluids layer\'s moving pass on the tiles whose fluid may move', () => {
  it('lists every tile the scene answers active, misty, smoky or burning for, from the readers\' lists', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 40 });
    const readers = game.world.readers;
    const map = readers.map;
    const scene = new SceneLayers(isoRegistry());
    scene.beginFrame(readers, { reducedMotion: false, animFrame: 0 });
    const set = scene.movingFluidTiles();
    expect(set).not.toBeNull();
    const tiles = set as ReadonlySet<number>;
    let moving = 0;
    for (let i = 0; i < map.w * map.h * map.d; i += 1) {
      const f = scene.fluid(i);
      if (f === null || !(f.active || f.mist || f.smoke || f.burning || (map.flagsAt(i) & TileFlag.Burning) !== 0)) continue;
      moving += 1;
      expect(tiles.has(i)).toBe(true);
    }
    // The river flows: some tiles are active, and the list is far smaller than the map.
    expect(moving).toBeGreaterThan(0);
    expect(tiles.size).toBeLessThan((map.w * map.h * map.d) / 100);
  });
});
