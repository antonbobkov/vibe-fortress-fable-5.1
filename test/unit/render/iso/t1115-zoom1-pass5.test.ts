/**
 * T-1115 (fifth pass): the frame at zoom 1 over a big fortress. The frame composer fills the view
 * with the background only where its frame's blit does not cover it (the frame is opaque: drawn over
 * the base, which is filled with the background first). The creatures layer asks the renderer for
 * its frames, which it keeps, not the atlas every frame.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;

const VIEW_W = 160;
const VIEW_H = 96;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A floor of diamonds with gaps (the background shows through) and a half-clear picture moving over it. */
function list(step: number, zoom: number): DrawList {
  const floor: DrawOp[] = [];
  for (let j = 0; j < 7; j += 1) for (let i = 0; i < 9; i += 1) if ((i + j) % 3 !== 0) floor.push(diamond(10 + i * 16, 8 + j * 12, 0x203040 + ((i + j) % 4) * 0x081008, 1));
  const layer = { key: 'floor', version: 0, ops: floor, bounds: { x0: 0, y0: 0, x1: VIEW_W, y1: VIEW_H } };
  return { viewW: VIEW_W * zoom, viewH: VIEW_H * zoom, originX: 0, originY: 0, zoom, background: 0x101018, levels: [{ z: 0, layers: [layer], moving: [diamond(40 + step, 50, 0xc0c040, 0.6, 10, 6)] }], top: [] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('T-1115 the composed frame is not filled under its blit', () => {
  it('draws the view with no fill where the frame covers it, the pixels the backend drawing every layer and op makes', () => {
    for (const zoom of [1, 4]) {
      const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, palette);
      const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, palette, { compose: false });
      for (let step = 0; step < 3; step += 1) {
        const a = new PixelCanvas(VIEW_W * zoom, VIEW_H * zoom);
        const b = new PixelCanvas(VIEW_W * zoom, VIEW_H * zoom);
        const ctx = a.getContext('2d');
        const fill = vi.spyOn(ctx, 'fillRect');
        composed.draw(ctx as unknown as IsoCtx, list(step, zoom), 0, 0);
        reference.draw(b.getContext('2d') as unknown as IsoCtx, list(step, zoom), 0, 0);
        expect(fill, `zoom ${zoom}, frame ${step}`).not.toHaveBeenCalled();
        expect(differing(a, b), `zoom ${zoom}, frame ${step}`).toBe(0);
      }
    }
  });
});

describe('T-1115 the creatures layer asks for the frames the renderer keeps', () => {
  it('asks the atlas for no creature frame it asked for before, over still frames of the reference fortress', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const registry = isoRegistry();
    const atlas = isoAtlas();
    const renderer = new IsoRenderer({ registry, palette: new Palette(registry), atlas });
    const camera = new IsoCamera(game.world.readers.map);
    camera.resize(1280, 720);
    camera.zoom = 2;
    camera.centreOn(48, 77, 27);
    const frame = vi.spyOn(atlas, 'frame');
    const build = (): number => {
      frame.mockClear();
      renderer.build({ readers: game.world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
      return frame.mock.calls.length;
    };
    const first = build();
    expect(first).toBeGreaterThan(0);
    // The same frame again: every frame the creatures are drawn with kept by the renderer.
    expect(build()).toBe(0);
    expect(build()).toBe(0);
  }, 120_000);
});
