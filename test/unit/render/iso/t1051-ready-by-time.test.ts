/**
 * T-1051 (the orchestrator's decision of 2026-12-14, second): the frames that make a held-back view
 * ready are weighed by time, as the held frames are (23 § Graphical mode › Performance).
 *
 * - The canvas backend draws the held-back view's base and the frame of it ahead
 *   `ISO_READY_STEPS_PER_FRAME` steps a frame (a layer of the base, or a picture, a mark, the base's
 *   copy or a buried box of the frame), and on the game's clock, once a frame is timed, as many as the
 *   frames before took in `ISO_READY_DRAW_MS`, `ISO_READY_STEPS_MIN` to `ISO_READY_STEPS_MAX`: a slow
 *   machine takes more frames, none longer; a fast one fewer.
 * - It draws the frame ahead only for the list handed the last time (`DrawList.nextShows`): the first
 *   handing's frame would be drawn again.
 * - For that list it puts the runs of its moving pictures (a creature's layers drawn as one) on their
 *   pages first, in frames of their own, so the frame drawn ahead makes none.
 * - The frame that shows the view comes out as a whole drawing makes it, pixel for pixel.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_READY_DRAW_MS, ISO_READY_STEPS_MAX, ISO_READY_STEPS_MIN, ISO_READY_STEPS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { FrameComposer } from '@render/iso/backend-composite';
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

// ---------- the backend, on a software canvas ----------

const fakePalette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;
const VIEW_W = 160;
const VIEW_H = 112;
const MOVERS = 60;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

function layer(key: string, version: number, x0: number, y0: number, level: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + version * 0x000a0a + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
  return { key, version, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - level * 6, x1: x0 + 30 + 9, y1: y0 + 21 + 7 - level * 6 } };
}

const movers = (frame: number): DrawOp[] => Array.from({ length: MOVERS }, (_, k) => diamond(6 + ((k * 13) % 120), 10 + ((k * 7 + (k === 3 ? frame : 0)) % 80), 0xc04020 + k * 0x000810, 0.5 + 0.1 * (k % 4), 8, 6));

/** Six levels of four layers each (`prefix` their keys), the moving pictures on the top level. */
function list(prefix: string, frame: number, version = 0): DrawList {
  const levels: DrawLevel[] = [0, 1, 2, 3, 4, 5].map((n) => ({
    z: n,
    layers: [0, 1, 2, 3].map((k) => layer(`${prefix}${n}-${k}`, version, 4 + (k % 2) * 60, 8 + Math.floor(k / 2) * 40, n)),
    moving: n === 5 ? movers(frame) : [],
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels, top: [diamond(30, 30, 0xffffff, 0.3, 10, 8)] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

const priv = FrameComposer.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;

/**
 * A held view, then a turn's list handed first (to make its base ready) and again with `nextShows`, as
 * the renderer hands it, each frame drawing the held view; then the view shown. `clockMsPerOp`: the
 * game's clock moves that much for each layer or op the backend draws (null: no clock). Each frame's
 * steps of making ready (a base layer, or a picture of the frame drawn ahead), whether the frame
 * drew ahead, and the shown frame's pixels against a backend that draws every op.
 */
function turn(clockMsPerOp: number | null): { readonly steps: number[]; readonly ahead: boolean[]; readonly differ: number; readonly wholeOnShow: number } {
  let t = 0;
  const clock = clockMsPerOp === null ? undefined : (): number => t;
  const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, clock === undefined ? {} : { clock });
  const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, { compose: false });
  const backend = composed as unknown as Record<string, (...a: unknown[]) => unknown>;
  // Each op or layer drawn moves the clock; the frame's steps counted by what the composer reports.
  const opOf = (CanvasBackend.prototype as unknown as { op: (...x: unknown[]) => unknown }).op;
  const layerOf = (CanvasBackend.prototype as unknown as { layer: (...x: unknown[]) => unknown }).layer;
  backend['op'] = function (this: unknown, ...a: unknown[]): unknown {
    t += clockMsPerOp ?? 0;
    return opOf.apply(this, a);
  };
  backend['layer'] = function (this: unknown, ...a: unknown[]): unknown {
    t += clockMsPerOp ?? 0;
    return layerOf.apply(this, a);
  };
  const frameAhead = vi.spyOn(priv as { frameAhead: (...a: unknown[]) => unknown }, 'frameAhead');
  const held = list('a', 0);
  const draw = (l: DrawList): PixelCanvas => {
    const c = new PixelCanvas(VIEW_W, VIEW_H);
    composed.draw(c.getContext('2d') as unknown as IsoCtx, l, 0, 0);
    return c;
  };
  const steps: number[] = [];
  const ahead: boolean[] = [];
  const composer = (composed as unknown as { composer: FrameComposer }).composer;
  const behind = (): void => {
    let frames = 0;
    while (composed.behind) {
      composer.readySteps = 0;
      frameAhead.mockClear();
      draw(held);
      steps.push(composer.readySteps);
      ahead.push(frameAhead.mock.calls.length > 0);
      frames += 1;
      expect(frames).toBeLessThan(500);
    }
  };
  draw(held);
  draw(held);
  draw({ ...held, next: list('t', 0) });
  behind();
  draw({ ...held, next: list('t', 1), nextShows: true });
  behind();
  frameAhead.mockRestore();
  const whole = vi.spyOn(priv as { whole: (...a: unknown[]) => unknown }, 'whole');
  const wholeFrame = vi.spyOn(priv as { wholeFrame: (...a: unknown[]) => unknown }, 'wholeFrame');
  const shown = list('t', 2);
  const a = draw(shown);
  const wholeOnShow = whole.mock.calls.length + wholeFrame.mock.calls.length;
  whole.mockRestore();
  wholeFrame.mockRestore();
  const b = new PixelCanvas(VIEW_W, VIEW_H);
  reference.draw(b.getContext('2d') as unknown as IsoCtx, shown, 0, 0);
  return { steps, ahead, differ: differing(a, b), wholeOnShow };
}

describe('T-1051 a held-back view made ready by time', () => {
  it('with no clock: ISO_READY_STEPS_PER_FRAME steps a frame, the frame ahead over frames of its own, shown as a whole drawing makes it', () => {
    const r = turn(null);
    expect(r.differ).toBe(0);
    expect(r.wholeOnShow).toBe(0);
    expect(Math.max(...r.steps)).toBeLessThanOrEqual(ISO_READY_STEPS_PER_FRAME);
    // The frame ahead (60 pictures, a mark, the base's copy and its boxes) takes more than one frame.
    expect(r.ahead.filter((x) => x).length).toBeGreaterThan(1);
  });

  it('on a slow clock: as many steps as the frames before took in ISO_READY_DRAW_MS, at least ISO_READY_STEPS_MIN; more frames, none longer', () => {
    const fast = turn(0.0001);
    const slow = turn(1);
    expect(slow.differ).toBe(0);
    expect(slow.wholeOnShow).toBe(0);
    // At least 1 ms a step: after the first frame (none timed before it: ISO_READY_STEPS_PER_FRAME), ISO_READY_DRAW_MS' worth, at least ISO_READY_STEPS_MIN.
    const most = Math.max(ISO_READY_STEPS_MIN, Math.floor(ISO_READY_DRAW_MS / 1));
    const madeReady = slow.steps.filter((n) => n > 0);
    expect(madeReady[0]).toBeGreaterThan(most);
    expect(Math.max(...madeReady.slice(1))).toBeLessThanOrEqual(most);
    // A fast clock takes more a frame, up to ISO_READY_STEPS_MAX (past ISO_READY_STEPS_PER_FRAME, the count before any frame is timed): fewer frames.
    expect(Math.max(...fast.steps)).toBeLessThanOrEqual(ISO_READY_STEPS_MAX);
    expect(Math.max(...fast.steps)).toBeGreaterThan(ISO_READY_STEPS_PER_FRAME);
    expect(slow.steps.length).toBeGreaterThan(fast.steps.length);
    expect(fast.differ).toBe(0);
  });

  it('the first handing makes the base ready alone; the frame ahead is drawn for the list handed the last time', () => {
    const r = turn(null);
    // Frames drew ahead only after the second handing: the ones before (the first handing's) did not.
    const first = r.ahead.indexOf(true);
    expect(first).toBeGreaterThan(0);
    expect(r.ahead.slice(first).every((x) => x)).toBe(true);
  });
});

// ---------- the renderer and the backend after a turn, with creatures ----------

let registry: Registry;
let palette: Palette;
let canvasAtlas: SpriteAtlas;
const factory = mockCanvasFactory();

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  canvasAtlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

describe('T-1051 the runs of a held-back view made before its frame ahead', () => {
  it('the renderer hands the view twice, the second with nextShows; the frame drawn ahead makes no run on a page', () => {
    const w = new TestWorld({ seed: 't1051-ready', world: 'flat-test', embark: 'default', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(960, 540);
    camera.zoom = 2;
    camera.centreOn(Math.floor(w.readers.map.w / 2), Math.floor(w.readers.map.h / 2), FLAT_TEST_SURFACE_Z);
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true });
    const backend = new CanvasBackend(canvasAtlas, factory, palette);
    const ctx = new MockCtx() as unknown as IsoCtx;
    const b = backend as unknown as Record<string, (...a: unknown[]) => unknown>;
    const c = FrameComposer.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    // Runs made on a page, and those made within the frame drawn ahead.
    let inAhead = false;
    let madeInAhead = 0;
    let made = 0;
    const stackCanvas = b['stackCanvas'] as (...a: unknown[]) => unknown;
    b['stackCanvas'] = function (this: unknown, ...a: unknown[]): unknown {
      made += 1;
      if (inAhead) madeInAhead += 1;
      return stackCanvas.apply(this, a);
    };
    const scratchFor = b['scratchFor'] as (...a: unknown[]) => unknown;
    b['scratchFor'] = function (this: unknown, ...a: unknown[]): unknown {
      if (inAhead) madeInAhead += 1;
      return scratchFor.apply(this, a);
    };
    const frameAhead = c['frameAhead'] as (...a: unknown[]) => unknown;
    const spy = vi.spyOn(c as { frameAhead: (...a: unknown[]) => unknown }, 'frameAhead').mockImplementation(function (this: unknown, ...a: unknown[]) {
      inAhead = true;
      try {
        return frameAhead.apply(this, a);
      } finally {
        inAhead = false;
      }
    });
    const build = (): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0, behind: backend.behind });
    backend.draw(ctx, build(), 0, 0);
    backend.draw(ctx, build(), 0, 0);
    made = 0;
    camera.turnBy(1);
    const handed: boolean[] = [];
    let frames = 0;
    while (r.drawnView?.turn !== camera.turn) {
      const l = build();
      if (l.next !== undefined) handed.push(l.nextShows === true);
      backend.draw(ctx, l, 0, 0);
      frames += 1;
      expect(frames).toBeLessThan(400);
    }
    spy.mockRestore();
    // Handed twice: to make ready, then the last time, with its pictures as they are then.
    expect(handed).toEqual([false, true]);
    // The view's creatures' runs were made on their pages ahead (the test is not empty), none in the frame drawn ahead.
    expect(made).toBeGreaterThan(0);
    expect(madeInAhead).toBe(0);
  });
});
