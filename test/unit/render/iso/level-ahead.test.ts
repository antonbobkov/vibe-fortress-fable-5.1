/**
 * T-NEW (level-ahead): the first visit of a level is as quick as a revisit (23 § Graphical mode ›
 * Performance). While its view is settled, the game's renderer (paced, `ahead`) builds the layers of
 * the views a level up and a level down within a small budget a frame and lists them for the
 * backend, which draws them into its keeping in those frames; a layer built whose pictures come out
 * as those of the one last built for its chunk column, level and turn shares its lists and key, so
 * the backend draws nothing for it. A level change then shows the new view within a few frames (the
 * new view made ready), not after the frames its layers would take to build and draw, and shows what
 * a renderer drawing it at once shows.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_AHEAD_MIN_MS, ISO_FRAME_BUDGET_MS, ISO_HELD_BUILD_OPS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import type { DrawLayer, DrawList } from '@render/iso/draw-list';
import { pass9Switch } from '@render/iso/look-switch';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';
import { MockCtx, mockCanvasFactory } from '../canvas-mock';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;
let canvasAtlas: SpriteAtlas;
const factory = mockCanvasFactory();

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  canvasAtlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

/** The flat test world's surface with a few blocks on it: the view a level down cuts the ground, the view a level up looks down on it. */
function scene() {
  const w = new TestWorld({ seed: 'level-ahead', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  for (let x = 24; x <= 32; x += 3) w.spawnItem('stone_block', 'granite', w.index(x, 20, Z), 1);
  const camera = new IsoCamera(w.readers.map);
  camera.resize(960, 600);
  camera.centreOn(28, 20, Z);
  const whole = (): DrawList => new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  return { w, camera, whole };
}

/** What a list draws: each level's layers by their ops (a layer's key may be a sibling's), and its moving pictures. */
const drawn = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => x.ops), l.moving]);

/** A paced renderer's frames until it is settled and finds nothing more to build ahead (at most `cap`), with an optional backend. */
function settle(r: IsoRenderer, s: ReturnType<typeof scene>, backend: CanvasBackend | null, cap = 3000): { frames: number; ahead: DrawLayer[]; lists: DrawList[] } {
  const ahead: DrawLayer[] = [];
  const lists: DrawList[] = [];
  for (let f = 0; f < cap; f += 1) {
    const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0, behind: backend?.behind ?? false });
    backend?.draw(new MockCtx() as unknown as IsoCtx, list, 0, 0);
    lists.push(list);
    ahead.push(...(list.ahead ?? []));
    const on = (r as unknown as { ahead: boolean }).ahead;
    const done = (!on || (r as unknown as { aheadDone: string | null }).aheadDone !== null) && (backend === null || (backend as unknown as { aheadDrawing: Map<string, unknown> }).aheadDrawing.size === 0);
    if (r.settled && done) return { frames: f + 1, ahead, lists };
  }
  throw new Error('never settled');
}

/** Frames after the camera's change until the renderer draws the camera's view: their count and the last list. */
function untilShown(r: IsoRenderer, s: ReturnType<typeof scene>, backend: CanvasBackend | null): { frames: number; list: DrawList } {
  for (let f = 1; f < 2000; f += 1) {
    const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0, behind: backend?.behind ?? false });
    backend?.draw(new MockCtx() as unknown as IsoCtx, list, 0, 0);
    if (r.drawnView?.z === s.camera.z && r.drawnView.turn === s.camera.turn) return { frames: f, list };
  }
  throw new Error('never shown');
}

describe('T-NEW (level-ahead) the levels next to a settled view are built ahead', () => {
  for (const [name, dz] of [['a level down', -1], ['a level up', 1]] as const) {
    it(`after ${name} from a settled view the new view shows within a few frames, as a whole build draws it; without building ahead it is held far longer`, () => {
      const timed = (ahead: boolean): number => {
        const s = scene();
        const r = new IsoRenderer({ registry, palette, atlas, paced: true, ahead });
        settle(r, s, null);
        s.camera.changeZ(dz);
        const shown = untilShown(r, s, null);
        expect(drawn(shown.list)).toEqual(drawn(s.whole()));
        return shown.frames;
      };
      const withAhead = timed(true);
      const without = timed(false);
      expect(withAhead).toBeLessThanOrEqual(3);
      expect(without).toBeGreaterThan(withAhead + 3);
    });
  }

  it('builds ahead only in settled frames, within ISO_HELD_BUILD_OPS_PER_FRAME a frame (past a tile), and stops once both views are built', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true, ahead: true });
    // The ops each frame's builds draw, and the most one tile drew, as the builds yield them.
    let frameOps = 0;
    let tileOps = 0;
    const steps = (r as unknown as { layerSteps: (...a: unknown[]) => Generator<number, unknown, void> }).layerSteps.bind(r);
    (r as unknown as { layerSteps: unknown }).layerSteps = function* (...a: unknown[]) {
      const g = steps(...a);
      for (;;) {
        const step = g.next();
        if (step.done === true) return step.value;
        frameOps += step.value;
        tileOps = Math.max(tileOps, step.value);
        yield step.value;
      }
    };
    const first = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0 });
    // The first frame builds the view at once and nothing ahead.
    expect(first.ahead).toBeUndefined();
    let most = 0;
    let ahead = 0;
    for (let f = 0; f < 3000 && (r as unknown as { aheadDone: string | null }).aheadDone === null; f += 1) {
      frameOps = 0;
      const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0 });
      // None in the frame that first finds the view settled (the frame that shows a view): it has enough to do.
      if (f > 0) expect(list.ahead).toBeDefined();
      ahead += list.ahead?.length ?? 0;
      most = Math.max(most, frameOps);
    }
    expect(ahead).toBeGreaterThan(0);
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(ISO_HELD_BUILD_OPS_PER_FRAME + tileOps);
    // Settled with nothing to build: no more layers listed ahead.
    for (let f = 0; f < 5; f += 1) {
      const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0 });
      expect(list.ahead).toEqual([]);
    }
  });

  it('a level\'s layers that come out as the view\'s share its lists and keys; with the canvas backend the frame that shows the new view draws no layer anew', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true, ahead: true });
    const backend = new CanvasBackend(canvasAtlas, factory, palette);
    const { lists } = settle(r, s, backend);
    const before = lists[lists.length - 1] as DrawList;
    // Never behind for the layers built ahead: the view is not held for them.
    expect(backend.behind).toBe(false);
    const priv = backend as unknown as { render(l: unknown): unknown };
    const render = priv.render.bind(backend);
    let renders = 0;
    priv.render = (l: unknown) => {
      renders += 1;
      return render(l);
    };
    // Up: every level below the view's old level draws the same pictures from the view above it.
    s.camera.changeZ(1);
    const shown = untilShown(r, s, backend);
    expect(renders).toBe(0);
    // The levels below both views are mostly the same pictures: the very same lists, keys and all.
    const was = new Set(before.levels.flatMap((l) => l.layers));
    const shared = shown.list.levels.flatMap((l) => l.layers).filter((l) => l.ops.length > 0 && was.has(l));
    expect(shared.length).toBeGreaterThan(0);
  });

  it('T-1115: with a clock, builds ahead only in the time a frame has to spare: none once its build and the last draw leave less than ISO_AHEAD_MIN_MS of ISO_FRAME_BUDGET_MS', () => {
    // A clock that moves on a little each time it is read.
    let now = 0;
    const clock = (): number => (now += 0.001);
    const aheadOver = (drawMs: number, frames: number): number => {
      const s = scene();
      const r = new IsoRenderer({ registry, palette, atlas, paced: true, ahead: true, clock });
      let ahead = 0;
      for (let f = 0; f < frames; f += 1) ahead += r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0, drawMs }).ahead?.length ?? 0;
      return ahead;
    };
    expect(aheadOver(0, 20)).toBeGreaterThan(0);
    expect(aheadOver(ISO_FRAME_BUDGET_MS - ISO_AHEAD_MIN_MS / 2, 20)).toBe(0);
    // As before the pass: ISO_AHEAD_BUILD_MS whatever the frame has taken.
    pass9Switch.aheadOff = true;
    try {
      expect(aheadOver(ISO_FRAME_BUDGET_MS, 20)).toBeGreaterThan(0);
    } finally {
      pass9Switch.aheadOff = false;
    }
  });
});
