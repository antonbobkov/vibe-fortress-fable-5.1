/**
 * T-1051: the frames of a view change and of a changed base keep short (23 § Graphical mode ›
 * Performance).
 *
 * - The composer draws a frame again only where its moving pictures, or its base, changed since the
 *   last frame (a picture drawn in another place in the order too), copying the base's pixels where
 *   no buried picture reaches, as a whole drawing makes it.
 * - A paced renderer draws a held view's frames as the list it last drew (its moving pictures
 *   still), and once every layer of the new view is built hands the backend that view's list as
 *   `next`, and again once the backend has made that ready. The canvas backend makes ready the tinted frames it draws,
 *   `ISO_READY_TINTS_PER_FRAME` a frame, then its base and a frame of it ahead, `ISO_READY_STEPS_PER_FRAME` steps a frame,
 *   and a frame drawn from the list handed again; it is behind until then. The frame that shows the new view makes
 *   no tinted frame and draws no layer into its base.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_READY_STEPS_PER_FRAME, ISO_READY_TINTS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { FrameComposer } from '@render/iso/backend-composite';
import type { TintSheet } from '@render/iso/tint-sheet';
import { IsoCamera } from '@render/iso/camera';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';
import { MockCtx, mockCanvasFactory } from '../canvas-mock';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

// ---------- the composer, on a software canvas ----------

const fakePalette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;
const VIEW_W = 160;
const VIEW_H = 112;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

function layer(key: string, version: number, x0: number, y0: number, level: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + version * 0x000a0a + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
  return { key, version, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - level * 6, x1: x0 + 30 + 9, y1: y0 + 21 + 7 - level * 6 } };
}

/** Three levels of two layers each (`versions` the right-hand layers' versions), the moving pictures on the top level, over the left-hand layers. */
function list(movers: readonly DrawOp[], versions: readonly number[] = [0, 0, 0]): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({
    z: n,
    layers: [layer(`a${n}`, 0, 4, 8, n), layer(`b${n}`, versions[n] as number, 58, 20, n)],
    moving: n === 2 ? movers : [],
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels, top: [diamond(30, 30, 0xffffff, 0.3, 10, 8)] };
}

const movers = (frame: number): DrawOp[] => Array.from({ length: 20 }, (_, k) => diamond(6 + ((k * 13) % 36), 10 + ((k * 7 + (k === 3 ? frame : 0)) % 36), 0xc04020 + k * 0x000810, 0.5 + 0.1 * (k % 4), 8, 6));

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

/** Draw a list with a composing backend and a reference one: the pixels that differ, and how many of its moving pictures and top ops the composer drew. */
function both(composed: CanvasBackend, reference: CanvasBackend, l: DrawList): { differ: number; ops: number } {
  const op = vi.spyOn(composed, 'op');
  op.mockClear();
  const a = new PixelCanvas(VIEW_W, VIEW_H);
  const b = new PixelCanvas(VIEW_W, VIEW_H);
  composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
  const moving = new Set<DrawOp>([...l.levels.flatMap((v) => v.moving), ...l.top]);
  const ops = op.mock.calls.filter((c) => moving.has(c[1] as DrawOp)).length;
  op.mockRestore();
  reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
  return { differ: differing(a, b), ops };
}

describe('T-1051 the composer draws again only what changed', () => {
  it('a frame whose base changed within a box draws again that box and the moved pictures only, as a whole drawing makes it', () => {
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, { compose: false });
    expect(both(composed, reference, list(movers(0))).differ).toBe(0);
    expect(both(composed, reference, list(movers(0))).differ).toBe(0);
    // A layer of level 1 drawn again (a light step, an item moved), one picture moved too.
    const r = both(composed, reference, list(movers(1), [0, 1, 0]));
    expect(r.differ).toBe(0);
    const total = movers(1).length + 1;
    expect(r.ops).toBeGreaterThan(0);
    expect(r.ops).toBeLessThan(total);
  });

  it('two overlapping pictures drawn in the other order draw again their boxes only', () => {
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, { compose: false });
    const ops = movers(0);
    expect(both(composed, reference, list(ops)).differ).toBe(0);
    const swapped = [ops[1] as DrawOp, ops[0] as DrawOp, ...ops.slice(2)];
    const r = both(composed, reference, list(swapped));
    expect(r.differ).toBe(0);
    expect(r.ops).toBeGreaterThan(0);
    expect(r.ops).toBeLessThan(ops.length + 1);
  });

  it('a held-back list made ready while another is drawn: the frame that shows it draws no layer into its base and only its changed pictures, as a whole drawing makes it', () => {
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, { compose: false });
    const held = list(movers(0));
    // The view held back: other layers (another turn), its pictures one frame on when it shows.
    const turned = (frame: number): DrawList => ({ ...list(movers(frame), [3, 3, 3]), levels: list(movers(frame), [3, 3, 3]).levels.map((v) => ({ ...v, layers: v.layers.map((l) => ({ ...l, key: `t${l.key}` })) })) });
    expect(both(composed, reference, held).differ).toBe(0);
    // Handed to make ready, then again the last time (`nextShows`), as the renderer hands it: the frame ahead is drawn for the second.
    let frames = 0;
    for (const handed of [{ ...held, next: turned(0) }, { ...held, next: turned(0), nextShows: true }]) {
      expect(both(composed, reference, handed).differ).toBe(0);
      while (composed.behind) {
        expect(both(composed, reference, held).differ).toBe(0);
        frames += 1;
        expect(frames).toBeLessThan(40);
      }
    }
    const priv = FrameComposer.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const whole = vi.spyOn(priv as { whole: (...a: unknown[]) => unknown }, 'whole');
    const repaint = vi.spyOn(priv as { repaint: (...a: unknown[]) => unknown }, 'repaint');
    const r = both(composed, reference, turned(1));
    expect(r.differ).toBe(0);
    expect(whole).not.toHaveBeenCalled();
    expect(repaint).not.toHaveBeenCalled();
    expect(r.ops).toBeLessThan(movers(1).length + 1);
    whole.mockRestore();
    repaint.mockRestore();
    expect(both(composed, reference, turned(2)).differ).toBe(0);
  });
});

// ---------- the renderer and the backend after a turn ----------

let registry: Registry;
let palette: Palette;
let canvasAtlas: SpriteAtlas;
let atlas: SpriteAtlas;
const factory = mockCanvasFactory();

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  // On one sheet, so that a frame of the one is the same frame of the other.
  canvasAtlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)), art: atlas.art });
});

const Z = FLAT_TEST_SURFACE_Z;

/** What a list draws, its layers by their ops. */
const drawn = (l: DrawList): unknown => l.levels.map((v) => [v.z, v.layers.map((x) => [x.key, x.ops]), v.moving]);

describe('T-1051 a held view drawn as it was, the new one made ready', () => {
  it('after a turn: the held frames draw the list last drawn, the new view is handed over once and made ready, and the frame that shows it makes nothing', () => {
    const w = new TestWorld({ seed: 't1051-ready', world: 'flat-test', embark: 'default', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(960, 540);
    camera.zoom = 2;
    const wagon = w.readers.map.index(0, 0, 0);
    void wagon;
    camera.centreOn(Math.floor(w.readers.map.w / 2), Math.floor(w.readers.map.h / 2), Z);
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true });
    const backend = new CanvasBackend(canvasAtlas, factory, palette);
    const ctx = new MockCtx() as unknown as IsoCtx;
    const frame = (): DrawList => {
      const l = r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0, behind: backend.behind });
      backend.draw(ctx, l, 0, 0);
      return l;
    };
    frame();
    const before = frame();
    camera.turnBy(1);
    // T-1090: tinted frames are made on the backend's shared pages.
    const made = vi.spyOn((backend as unknown as { tintSheet: TintSheet }).tintSheet, 'put');
    let nexts = 0;
    let next: DrawList | undefined;
    let pendingDone = false;
    let list = frame();
    let frames = 0;
    let readyFrames = 0;
    while (r.drawnView?.turn !== camera.turn) {
      frames += 1;
      expect(frames).toBeLessThan(400);
      // The held view, as last drawn: the same levels, no moving pass.
      expect(list.levels).toBe(before.levels);
      if (list.next !== undefined) {
        nexts += 1;
        // Handed again only once the backend has made the first ready.
        if (nexts > 1) expect(readyFrames).toBeGreaterThan(0);
        next = list.next;
        pendingDone = true;
      } else if (pendingDone) readyFrames += 1;
      // No layer is handed over with or after the new view's list.
      if (pendingDone) expect(list.pending).toBeUndefined();
      made.mockClear();
      list = frame();
      // A frame that makes the new view ready makes at most ISO_READY_TINTS_PER_FRAME tinted frames (the last op's layers past it).
      if (pendingDone) expect(made.mock.calls.length).toBeLessThanOrEqual(ISO_READY_TINTS_PER_FRAME + 2);
    }
    // The frame that showed it made none.
    expect(made).not.toHaveBeenCalled();
    // Once to make ready, again (its pictures as they are then) for the frame drawn ahead.
    expect(nexts).toBe(2);
    expect(readyFrames).toBeGreaterThan(0);
    // The new view's list as a renderer drawing it at once makes it.
    const whole = new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    expect(drawn(next as DrawList)).toEqual(drawn(whole));
    expect(drawn(list)).toEqual(drawn(whole));
    expect(ISO_READY_STEPS_PER_FRAME).toBeGreaterThan(0);
  });

  it('the frame that shows the new view makes no tinted frame and draws no layer into its base', () => {
    const w = new TestWorld({ seed: 't1051-ready', world: 'flat-test', embark: 'default', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(960, 540);
    camera.zoom = 2;
    camera.centreOn(Math.floor(w.readers.map.w / 2), Math.floor(w.readers.map.h / 2), Z);
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true });
    const backend = new CanvasBackend(canvasAtlas, factory, palette);
    const ctx = new MockCtx() as unknown as IsoCtx;
    const build = (): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0, behind: backend.behind });
    backend.draw(ctx, build(), 0, 0);
    camera.changeZ(-1);
    let list = build();
    let frames = 0;
    while (r.drawnView?.z !== camera.z) {
      backend.draw(ctx, list, 0, 0);
      list = build();
      frames += 1;
      expect(frames).toBeLessThan(400);
    }
    // T-1090: tinted frames are made on the backend's shared pages.
    const made = vi.spyOn((backend as unknown as { tintSheet: TintSheet }).tintSheet, 'put');
    const priv = FrameComposer.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const whole = vi.spyOn(priv as { whole: (...a: unknown[]) => unknown }, 'whole');
    const repaint = vi.spyOn(priv as { repaint: (...a: unknown[]) => unknown }, 'repaint');
    const layerDraws = vi.spyOn(backend as unknown as { layer: (...a: unknown[]) => unknown }, 'layer');
    backend.draw(ctx, list, 0, 0);
    expect(made).not.toHaveBeenCalled();
    expect(whole).not.toHaveBeenCalled();
    expect(repaint).not.toHaveBeenCalled();
    expect(layerDraws).not.toHaveBeenCalled();
    whole.mockRestore();
    repaint.mockRestore();
  });
});
