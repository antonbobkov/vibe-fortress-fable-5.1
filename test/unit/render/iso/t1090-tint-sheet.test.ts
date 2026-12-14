/**
 * T-1090: tinted frames lie side by side on shared page canvases (`tint-sheet.ts`), not on a canvas
 * each. A frame written there is put on its page at the next flush with the pixels `tintRaster`
 * gives; it is found again by its frame, colour and rim; when the pages are full the next one not
 * written this frame is emptied and its frames forgotten. The canvas backend draws a fixture's view
 * from the pages, making no canvas of a tinted frame, pixel for pixel as it drew from canvases of
 * their own.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { TintSheet } from '@render/iso/tint-sheet';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { type TintCache, tintRaster, type TintSource } from '@render/sprites/tint';
import { isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

/** A source of `w × h` greys, half of them opaque, the rest clear or half covered. */
function source(id: number, w: number, h: number): TintSource {
  const r = new Raster(w, h);
  for (let p = 0; p < w * h; p += 1) {
    r.data[p * 4] = (p * 37) & 255;
    r.data[p * 4 + 1] = (p * 91) & 255;
    r.data[p * 4 + 2] = (p * 53) & 255;
    r.data[p * 4 + 3] = p % 3 === 0 ? 0 : p % 3 === 1 ? 255 : 128;
  }
  return { id, pixels: () => r };
}

/** The RGBA of a box of a pixel canvas. */
function box(c: PixelCanvas, x: number, y: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w * 4; i += 1) out.push(c.data[((y + j) * c.width + x) * 4 + i] as number);
  return out;
}

describe('T-1090 tinted frames on shared pages', () => {
  it('a frame written is put on its page at the flush, the pixels tintRaster gives, and found by its frame, colour and rim', () => {
    const sheet = new TintSheet(pixelCanvasFactory);
    const src = source(4, 7, 5);
    const spot = sheet.put(src, 0x80c040, null);
    expect(spot).not.toBeNull();
    const s = spot as NonNullable<typeof spot>;
    const page = s.page.canvas as unknown as PixelCanvas;
    // Not on the canvas until the flush.
    expect(box(page, s.x, s.y, 7, 5).every((v) => v === 0)).toBe(true);
    sheet.flush();
    expect(box(page, s.x, s.y, 7, 5)).toEqual([...tintRaster(src.pixels(), 0x80c040, null).data]);
    expect(sheet.get(4, 0x80c040, null)).toBe(s);
    expect(sheet.get(4, 0x80c041, null)).toBeNull();
    expect(sheet.get(5, 0x80c040, null)).toBeNull();
    expect(sheet.get(4, 0x80c040, 0xffffff)).toBeNull();
    const rimmed = sheet.put(src, 0x80c040, 0xffffff);
    sheet.flush();
    expect(sheet.get(4, 0x80c040, 0xffffff)).toBe(rimmed);
    const r = rimmed as NonNullable<typeof rimmed>;
    expect(box(r.page.canvas as unknown as PixelCanvas, r.x, r.y, 7, 5)).toEqual([...tintRaster(src.pixels(), 0x80c040, 0xffffff).data]);
    expect(sheet.size).toBe(2);
  });

  it('when the pages are full, the next one not written this frame is emptied and its frames forgotten', () => {
    const sheet = new TintSheet(pixelCanvasFactory);
    // One frame of 511 × 300 fills a page (T-1160: the top shelf begins one pixel in).
    const spots = Array.from({ length: 6 }, (_, k) => sheet.put(source(k, 511, 300), 0xffffff, null));
    expect(spots.every((s) => s !== null)).toBe(true);
    expect(new Set(spots.map((s) => s?.page)).size).toBe(6);
    // Every page written this frame: no room.
    expect(sheet.put(source(6, 511, 300), 0xffffff, null)).toBeNull();
    sheet.nextFrame();
    const seventh = sheet.put(source(6, 511, 300), 0xffffff, null);
    expect(seventh).not.toBeNull();
    expect(sheet.get(6, 0xffffff, null)).toBe(seventh);
    const emptied = spots.findIndex((s) => s?.page === seventh?.page);
    expect(emptied).toBeGreaterThanOrEqual(0);
    for (let k = 0; k < 6; k += 1) expect(sheet.get(k, 0xffffff, null) === null).toBe(k === emptied);
    expect(sheet.size).toBe(6);
  });

  it('the canvas backend draws a view from the pages, making no tinted canvas, pixel for pixel as from canvases of their own', async () => {
    const registry = isoRegistry();
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, pixelCanvasFactory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const game = await isoFixture({ fixture: 'played-fortress.deepholm', ticks: 0 });
    const camera = new IsoCamera(game.world.readers.map);
    camera.resize(320, 200);
    camera.zoom = 2;
    camera.centreOn(45, 93, 27);
    const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: game.world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    const draw = (paged: boolean): { canvas: PixelCanvas; canvases: number; puts: number } => {
      const backend = new CanvasBackend(atlas, pixelCanvasFactory, palette);
      const sheet = (backend as unknown as { tintSheet: TintSheet }).tintSheet;
      const put = vi.spyOn(sheet, 'put');
      if (!paged) put.mockReturnValue(null);
      const made = vi.spyOn((backend as unknown as { tints: TintCache }).tints, 'canvas');
      const canvas = new PixelCanvas(320, 200);
      backend.draw(canvas.getContext('2d') as unknown as IsoCtx, list, 0, 0);
      return { canvas, canvases: made.mock.calls.length, puts: put.mock.calls.length };
    };
    const paged = draw(true);
    const own = draw(false);
    expect(own.canvases).toBeGreaterThan(20);
    expect(paged.canvases).toBe(0);
    expect(paged.puts).toBe(own.canvases);
    expect(paged.canvas.data).toEqual(own.canvas.data);
  }, 120_000);
});
