/**
 * T-1319: a grass fire lights hundreds of floors, each at its own corners, and the canvas backend made a
 * canvas of its own for each shaded diamond (its context and its pixels put), most of a layer's build
 * while the fire spread. The shaded diamonds now lie on the tint sheet's pages beside the tinted frames:
 * written there before the layer draws and put once, found again by what they draw, and drawn pixel for
 * pixel as from canvases of their own.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { TintSheet } from '@render/iso/tint-sheet';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { BuildingsReader } from '@systems/buildings';
import { isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

describe('T-1319 shaded diamonds on the tint sheet', () => {
  it('pixels written are put at the flush and found again under their id', () => {
    const sheet = new TintSheet(pixelCanvasFactory);
    const data = new Uint8ClampedArray(5 * 3 * 4).map((_, k) => (k * 29) & 255);
    const spot = sheet.putPixels(-1, 5, 3, data);
    expect(spot).not.toBeNull();
    const s = spot as NonNullable<typeof spot>;
    const page = s.page.canvas as unknown as PixelCanvas;
    sheet.flush();
    const got: number[] = [];
    for (let j = 0; j < 3; j += 1) for (let i = 0; i < 5 * 4; i += 1) got.push(page.data[((s.y + j) * page.width + s.x) * 4 + i] as number);
    expect(got).toEqual([...data]);
    expect(sheet.get(-1, 0, null)).toBe(s);
    expect(sheet.get(-2, 0, null)).toBeNull();
  });

  it('the canvas backend draws a lit view from the pages, making no canvas of a shaded diamond, pixel for pixel as from canvases of their own', async () => {
    const registry = isoRegistry();
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, pixelCanvasFactory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    // The hall round played-halls' hearth, its floors in the hearth's light.
    const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm'))), { registry, now: () => 0 });
    const b = game.world.readers.of<BuildingsReader>('14');
    const hearth = b.get(b.hearth());
    if (hearth === undefined) throw new Error('played-halls has no hearth');
    const map = game.map;
    const camera = new IsoCamera(map);
    camera.resize(480, 320);
    camera.centreOn(map.xOf(hearth.origin), map.yOf(hearth.origin), map.zOf(hearth.origin));
    const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: game.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
    const diamonds = list.levels.flatMap((l) => l.layers.flatMap((layer) => layer.ops)).filter((op) => op.kind === 'diamond' && op.fill && op.shade !== undefined).length;
    expect(diamonds, 'the view has lit floors').toBeGreaterThan(10);
    const draw = (paged: boolean): { canvas: PixelCanvas; canvases: number; puts: number } => {
      const backend = new CanvasBackend(atlas, pixelCanvasFactory, palette);
      const sheet = (backend as unknown as { tintSheet: TintSheet }).tintSheet;
      const put = vi.spyOn(sheet, 'putPixels');
      if (!paged) put.mockReturnValue(null);
      const canvas = new PixelCanvas(480, 320);
      backend.draw(canvas.getContext('2d') as unknown as IsoCtx, list, 0, 0);
      return { canvas, canvases: (backend as unknown as { shades: Map<string, unknown> }).shades.size, puts: put.mock.calls.length };
    };
    const paged = draw(true);
    const own = draw(false);
    expect(own.canvases).toBeGreaterThan(10);
    expect(paged.canvases).toBe(0);
    expect(paged.puts).toBe(own.canvases);
    expect(paged.canvas.data).toEqual(own.canvas.data);
  }, 120_000);
});
