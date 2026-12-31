/**
 * T-1051: the moving pass and the held frames within the frame budget (23 § Graphical mode ›
 * Performance). A mover's redraws of the standing pictures around it are kept while it, its level
 * and the levels above are unchanged, so a still frame works them out once, and draw what the
 * every-tile pass (which works them out afresh) draws. With the game's clock, a held frame stops
 * building after `ISO_HELD_BUILD_MS` and not before, and the canvas backend draws as many held ops as the
 * frames before drew in `ISO_HELD_DRAW_MS` (`ISO_HELD_BUILD_MS` more in a frame that builds none), within `ISO_LAYER_DRAW_OPS_MIN` … `ISO_LAYER_DRAW_OPS_PER_FRAME`.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_HELD_BUILD_MS, ISO_HELD_DRAW_MS, ISO_LAYER_DRAW_OPS_MIN, ISO_LAYER_DRAW_OPS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { TestWorld } from '../../../scenarios/test-world';
import { MockCtx, mockCanvasFactory } from '../canvas-mock';

void ART_MODULES;

const movingOf = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => x.key), l.moving]);
const movingOps = (list: DrawList): object[] => list.levels.flatMap((l) => l.moving as unknown as object[]);

describe('T-1051 a mover redraws the standing pictures around it once while nothing changes', () => {
  it('draws the reference fortress as the every-tile pass does over still frames, a turn and a level change, reusing the redraws', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const registry = isoRegistry();
    const deps = { registry, palette: new Palette(registry), atlas: isoAtlas() };
    const every = new IsoRenderer({ ...deps, everyTile: true });
    const kept = new IsoRenderer(deps);
    const camera = new IsoCamera(game.world.readers.map);
    camera.resize(1280, 720);
    camera.zoom = 2;
    camera.centreOn(48, 77, 27);
    let n = 0;
    const frame = (): { a: DrawList; b: DrawList } => {
      n += 1;
      const f = { readers: game.world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 };
      const a = every.build(f);
      const b = kept.build(f);
      expect(movingOf(b), `frame ${n}`).toEqual(movingOf(a));
      return { a, b };
    };
    let last = frame();
    let reused = 0;
    for (let f = 0; f < 3; f += 1) {
      const next = frame();
      const before = new Set(movingOps(last.b));
      reused = Math.max(reused, movingOps(next.b).filter((op) => before.has(op)).length);
      // The every-tile pass makes its redraws afresh.
      const everyBefore = new Set(movingOps(last.a));
      expect(movingOps(next.a).filter((op) => everyBefore.has(op)).length).toBeLessThan(reused);
      last = next;
    }
    expect(reused).toBeGreaterThan(0);
    // Played on, turned and a level down: still the same.
    game.step(10);
    frame();
    camera.turnBy(1);
    frame();
    frame();
    camera.z -= 1;
    frame();
    frame();
  }, 120_000);
});

describe('T-1051 held frames weighed by time', () => {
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

  function scene() {
    const w = new TestWorld({ seed: 't1051-time', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(28, 20, Z);
    return { w, camera };
  }

  /** Frames until a paced renderer shows a turned view, and the layers each held frame built. */
  function turnFrames(clock?: () => number): { frames: number; most: number } {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true, ...(clock === undefined ? {} : { clock }) });
    const frame = (): DrawList => r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0 });
    frame();
    s.camera.turnBy(1);
    let frames = 0;
    let most = 0;
    for (;;) {
      const list = frame();
      frames += 1;
      expect(frames).toBeLessThan(5000);
      if (r.drawnView?.turn === s.camera.turn) break;
      most = Math.max(most, list.pending?.length ?? 0);
    }
    return { frames, most };
  }

  it('a held frame stops building once ISO_HELD_BUILD_MS have passed', () => {
    const free = turnFrames();
    // A clock on which each look at it takes ISO_HELD_BUILD_MS: one step of a build a frame (it goes on in the frames after).
    let t = 0;
    const slow = turnFrames(() => (t += ISO_HELD_BUILD_MS));
    expect(slow.most).toBeLessThan(free.most);

    expect(slow.frames).toBeGreaterThan(free.frames);
    // The time alone bounds it: while none has passed it goes on, past the ops of a frame with no clock.
    const fast = turnFrames(() => 0);
    expect(fast.frames).toBeLessThan(free.frames);
    expect(fast.most).toBeGreaterThan(free.most);
  });

  /** The ops the canvas backend draws in each held frame after a turn, on a clock where each op takes `msPerOp`, and whether the frame built some layers too. */
  function heldOps(msPerOp: number): { readonly n: number; readonly building: boolean }[] {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true });
    let ops = 0;
    const backend = new CanvasBackend(canvasAtlas, factory, palette, { clock: () => ops * msPerOp });
    const priv = backend as unknown as { drawHeld(building?: boolean): void };
    const drawHeld = priv.drawHeld.bind(backend);
    let inHeld = false;
    let count = 0;
    vi.spyOn(backend, 'op').mockImplementation(((orig) =>
      function (this: CanvasBackend, ...a: Parameters<CanvasBackend['op']>) {
        ops += 1;
        if (inHeld) count += 1;
        return orig.apply(this, a);
      })(CanvasBackend.prototype.op));
    priv.drawHeld = (building) => {
      inHeld = true;
      drawHeld(building);
      inHeld = false;
    };
    const out: { n: number; building: boolean }[] = [];
    const draw = (): void => {
      const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0, behind: backend.behind });
      count = 0;
      backend.draw(new MockCtx() as unknown as IsoCtx, list, 0, 0);
      out.push({ n: count, building: list.pending !== undefined });
    };
    draw();
    out.length = 0;
    s.camera.turnBy(1);
    for (let f = 0; f < 400 && r.drawnView?.turn !== s.camera.turn; f += 1) draw();
    return out.filter((f) => f.n > 0);
  }

  it('the canvas backend draws as many held ops a frame as the frames before drew in ISO_HELD_DRAW_MS, and in ISO_HELD_BUILD_MS more when the frame builds none', () => {
    // Slow ops: after the first frame, 150 ops in ISO_HELD_DRAW_MS, at least ISO_LAYER_DRAW_OPS_MIN.
    const slow = heldOps(ISO_HELD_DRAW_MS / 150).slice(1);
    const building = slow.filter((f) => f.building).map((f) => f.n);
    const free = slow.filter((f) => !f.building).map((f) => f.n);
    expect(building.length).toBeGreaterThan(0);
    expect(free.length).toBeGreaterThan(0);
    // (A layer patched counts one op of the budget.)
    for (const n of building) expect(n).toBeLessThanOrEqual(165);
    expect(Math.max(...building)).toBeGreaterThan(ISO_LAYER_DRAW_OPS_MIN);
    const more = (150 * (ISO_HELD_DRAW_MS + ISO_HELD_BUILD_MS)) / ISO_HELD_DRAW_MS;
    for (const n of free) expect(n).toBeLessThanOrEqual(more + 15);
    expect(Math.max(...free)).toBeGreaterThan(165);
    const slowest = heldOps(ISO_HELD_DRAW_MS + ISO_HELD_BUILD_MS);
    for (const { n } of slowest.slice(1)) expect(n).toBeLessThanOrEqual(ISO_LAYER_DRAW_OPS_MIN);
    // Fast ops: ISO_LAYER_DRAW_OPS_PER_FRAME a frame, as without a clock.
    const fast = heldOps(ISO_HELD_DRAW_MS / 10_000).map((f) => f.n);
    for (const n of fast) expect(n).toBeLessThanOrEqual(ISO_LAYER_DRAW_OPS_PER_FRAME);
    expect(Math.max(...fast)).toBeGreaterThan(150);
  });
});
