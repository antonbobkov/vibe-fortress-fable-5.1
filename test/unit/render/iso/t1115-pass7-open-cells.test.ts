/**
 * T-1115 (seventh pass): the frame composer marks the cells a picture reaches by the box of the pixels
 * it can draw (`inkBoundsInto`: a sprite's packed cuts within its clip), not its frame's whole box, and
 * grows the cells it draws again till every picture drawn in them lies within them whole, so it draws
 * them with no clip. On the reference fortress at zoom 1 with the game at 4×, every frame is the
 * backend drawing every layer and op does, pixel for pixel, with each of the two and with neither; and
 * the ink boxes draw fewer pictures again than the frames' boxes.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SIM_TICKS_PER_SECOND } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import { type DrawOp, inkBoundsInto, opBounds, type SpriteOp } from '@render/iso/draw-list';
import { cellSwitch, inkSwitch } from '@render/iso/look-switch';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const VIEW_W = 400;
const VIEW_H = 240;
const FRAMES = 24;

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('T-1115 pass 7: the cells by the pictures\' ink, grown and drawn with no clip', () => {
  it('a sprite\'s ink box lies within its frame\'s box and its clip, and holds its packed cut', () => {
    const atlas = isoAtlas();
    const s = atlas.resolve('creature:dwarf');
    const frame = atlas.frame(s, 'idle', 0, 0);
    const op: SpriteOp = { kind: 'sprite', frame, x: 40, y: 50, tint: null, alpha: 1 };
    const out = new Float64Array(4);
    inkBoundsInto(op, out, 0);
    const whole = opBounds(op);
    expect(out[0]).toBeGreaterThanOrEqual(whole.x0);
    expect(out[2]).toBeLessThanOrEqual(whole.x1);
    expect((out[2] as number) - (out[0] as number)).toBe(frame.cut.w);
    expect((out[3] as number) - (out[1] as number)).toBe(frame.cut.h);
    // Far smaller than the frame: the room round a creature for its poses.
    expect(((out[2] as number) - (out[0] as number)) * ((out[3] as number) - (out[1] as number))).toBeLessThan((whole.x1 - whole.x0) * (whole.y1 - whole.y0));
    const clipped: SpriteOp = { ...op, clip: { x0: out[0] as number, y0: out[1] as number, x1: (out[0] as number) + 3, y1: (out[1] as number) + 2 } };
    inkBoundsInto(clipped, out, 0);
    expect([...out]).toEqual([clipped.clip?.x0, clipped.clip?.y0, clipped.clip?.x1, clipped.clip?.y1]);
  });

  it('draws every frame of the reference fortress at zoom 1 at 4× as the backend drawing every op does, each way', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const registry = isoRegistry();
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, pixelCanvasFactory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const ways = ([[false, false], [true, false], [false, true], [true, true]] as const).map(([clip, frameBoxes]) => {
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const camera = new IsoCamera(game.world.readers.map);
      camera.resize(VIEW_W, VIEW_H);
      camera.zoom = 1;
      camera.centreOn(48, 77, 27);
      const backend = new CanvasBackend(atlas, pixelCanvasFactory, palette);
      const ops = { n: 0 };
      const op = backend.op.bind(backend);
      backend.op = (ctx, o: DrawOp, at) => {
        ops.n += 1;
        op(ctx, o, at);
      };
      return { clip, frameBoxes, renderer, camera, backend, ops, canvas: new PixelCanvas(VIEW_W, VIEW_H) };
    });
    const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
    const drawnAgain = new Map<string, number>();
    for (let f = 0; f < FRAMES; f += 1) {
      // The game at 4×: 80 ticks a second, a frame at 60 Hz.
      game.step(Math.round(((f + 1) * 4 * SIM_TICKS_PER_SECOND) / 60) - Math.round((f * 4 * SIM_TICKS_PER_SECOND) / 60));
      const animMs = Math.round(((f + 1) * 1000) / 60);
      let list = null;
      for (const w of ways) {
        cellSwitch.off = w.clip;
        inkSwitch.off = w.frameBoxes;
        list = w.renderer.build({ readers: game.world.readers, view: { reducedMotion: false, animFrame: Math.floor(animMs / 500) }, camera: w.camera, marks: [], animMs });
        w.ops.n = 0;
        w.backend.draw(w.canvas.getContext('2d') as unknown as IsoCtx, list, 0, 0);
        if (f > 0) drawnAgain.set(`${w.clip} ${w.frameBoxes}`, (drawnAgain.get(`${w.clip} ${w.frameBoxes}`) ?? 0) + w.ops.n);
      }
      cellSwitch.off = false;
      inkSwitch.off = false;
      if (f % 4 !== 3 || list === null) continue;
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, list, 0, 0);
      for (const w of ways) expect(differing(w.canvas, b), `frame ${f}, clip ${w.clip}, frame boxes ${w.frameBoxes}`).toBe(0);
    }
    // Every way drew the moving pictures again, the ink boxes fewer of them than the frames' boxes.
    console.log([...drawnAgain].map(([k, n]) => `clip, frame boxes ${k}: ${n} ops drawn again`).join('\n'));
    for (const n of drawnAgain.values()) expect(n).toBeGreaterThan(0);
    expect(drawnAgain.get('true false') as number).toBeLessThan(drawnAgain.get('true true') as number);
    expect(drawnAgain.get('false false') as number).toBeLessThan(drawnAgain.get('false true') as number);
  }, 300_000);
});
