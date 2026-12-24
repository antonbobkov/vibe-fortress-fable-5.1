/**
 * T-1051: the frames after a view change keep within the frame budget (23 § Graphical mode ›
 * Performance). A paced renderer (the game's painter) holds the view last drawn after a turn or a
 * level change while the new view's layers are built, `ISO_HELD_BUILD_OPS_PER_FRAME` ops a frame
 * (each layer begun counting `ISO_LAYER_BEGIN_OPS`), hands them to the backend as they are built, and
 * then shows the new view as a renderer drawing it at once would; a jump elsewhere, whose held view
 * is not kept whole, is built at once. A chunk whose items alone changed is built again from its
 * kept layer, as a whole build would make it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_HELD_BUILD_OPS_PER_FRAME, ISO_LAYER_BEGIN_OPS, ISO_LAYER_DRAW_OPS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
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

/** The ops a renderer's layer builds draw in each frame, and the most one tile drew, counted as its builds yield them. */
function countBuilds(r: IsoRenderer): { frame: number; tile: number; frames: Set<string>[]; take(): number } {
  const counter = { frame: 0, tile: 0, frames: [new Set<string>()], take: () => 0 };
  counter.take = () => {
    const n = counter.frame;
    counter.frame = 0;
    counter.frames.push(new Set());
    return n;
  };
  const steps = (r as unknown as { layerSteps: (...a: unknown[]) => Generator<number, unknown, void> }).layerSteps.bind(r);
  (r as unknown as { layerSteps: unknown }).layerSteps = function* (...a: unknown[]) {
    const g = steps(...a);
    for (;;) {
      const step = g.next();
      if (step.done === true) return step.value;
      counter.frame += step.value;
      counter.tile = Math.max(counter.tile, step.value);
      counter.frames[counter.frames.length - 1]?.add(String(a[3]));
      yield step.value;
    }
  };
  return counter;
}

function scene() {
  const w = new TestWorld({ seed: 't1051-views', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  for (let x = 24; x <= 32; x += 3) w.spawnItem('stone_block', 'granite', w.index(x, 20, Z), 1);
  const camera = new IsoCamera(w.readers.map);
  camera.resize(1280, 720);
  camera.centreOn(28, 20, Z);
  const frame = (r: IsoRenderer, c: IsoCamera = camera): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera: c, marks: [], animMs: 0 });
  /** A fresh renderer's list of the camera's view: what a view drawn at once shows. */
  const whole = (): DrawList => frame(new IsoRenderer({ registry, palette, atlas }));
  return { w, camera, frame, whole };
}

/** What a list draws, its layers by their ops (a layer whose pictures are another's shares its key: T-NEW level-ahead). */
const drawn = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => x.ops), l.moving]);

/** The layers of a list, by key. */
const keysOf = (list: DrawList): string[] => list.levels.flatMap((l) => l.layers.map((x) => x.key));

describe('T-1051 the frames after a view change', () => {
  for (const [name, change] of [
    ['a quarter turn', (c: IsoCamera) => c.turnBy(1)],
    ['a level down', (c: IsoCamera) => c.changeZ(-1)],
  ] as const) {
    it(`paced, after ${name} the view last drawn is held while the new one's layers are built a few a frame, then the new view is drawn whole`, () => {
      const s = scene();
      const r = new IsoRenderer({ registry, palette, atlas, paced: true });
      const before = s.frame(r);
      const held = r.drawnView;
      change(s.camera);
      let frames = 0;
      let list = s.frame(r);
      const pending: string[] = [];
      while (r.drawnView?.turn !== s.camera.turn || r.drawnView.z !== s.camera.z) {
        frames += 1;
        expect(r.drawnView).toEqual(held);
        // The held view as it was, the new view's layers handed to the backend as they are built.
        expect(keysOf(list)).toEqual(keysOf(before));
        const built = list.pending ?? [];
        // Each frame builds (a layer finished, or one larger than the frame's ops going on), or hands over the new view's list.
        expect(built.length > 0 || (r as unknown as { partial: unknown }).partial !== null || list.next !== undefined).toBe(true);
        // Each layer begun counts ISO_LAYER_BEGIN_OPS of the frame's ops (a flat and a standing layer apiece).
        expect(built.length).toBeLessThanOrEqual(2 * (Math.floor(ISO_HELD_BUILD_OPS_PER_FRAME / ISO_LAYER_BEGIN_OPS) + 1));
        const ops = built.map((l) => l.ops.length);
        // Past the first layer built, the frame's ops stay within the budget.
        if (built.length > 2) expect(ops.reduce((a, b) => a + b, 0) - ((ops[0] ?? 0) + (ops[1] ?? 0))).toBeLessThanOrEqual(ISO_HELD_BUILD_OPS_PER_FRAME);
        pending.push(...built.map((l) => l.key));
        expect(frames).toBeLessThan(200);
        list = s.frame(r);
      }
      expect(frames).toBeGreaterThan(1);
      expect(r.settled).toBe(true);
      expect(drawn(list)).toEqual(drawn(s.whole()));
      // Every layer shown was handed to the backend while the view was held.
      for (const key of keysOf(list)) expect(pending, key).toContain(key);
    });
  }

  it('unpaced, a turn is drawn whole in its first frame', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas });
    s.frame(r);
    s.camera.turnBy(1);
    const list = s.frame(r);
    expect(r.drawnView).toEqual({ turn: s.camera.turn, z: s.camera.z });
    expect(list.pending).toBeUndefined();
    expect(drawn(list)).toEqual(drawn(s.whole()));
  });

  it('paced, a jump to another place and level (no layer kept for the held view there) is drawn at once', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    s.frame(r);
    s.camera.centreOn(90, 90, Z - 1);
    const list = s.frame(r);
    expect(r.drawnView).toEqual({ turn: s.camera.turn, z: s.camera.z });
    expect(drawn(list)).toEqual(drawn(s.whole()));
  });

  it('a chunk whose items alone changed is built again as a whole build makes it, its flat layer the same but for the item\'s shadow', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas });
    const first = s.frame(r);
    const block = s.w.spawnItem('stone_block', 'granite', s.w.index(28, 22, Z), 1);
    let list = s.frame(r);
    for (let f = 0; f < 50 && !r.settled; f += 1) list = s.frame(r);
    expect(drawn(list)).toEqual(drawn(s.whole()));
    // The block's chunk on its level: its standing layer is new, its flat one has the block's shadow (T-1398) and is else the same.
    const changed = list.levels.flatMap((l) => l.layers).filter((l) => !first.levels.flatMap((x) => x.layers).includes(l));
    expect(changed.length).toBeGreaterThan(0);
    const flats = changed.filter((l) => l.key.startsWith('flat:'));
    expect(flats).toHaveLength(1);
    const before = first.levels.flatMap((l) => l.layers).find((l) => l.key === flats[0]?.key)?.ops ?? [];
    const now = flats[0]?.ops ?? [];
    const at = now.findIndex((op, n) => !isDeepStrictEqual(op, before[n]));
    expect(now[at]?.kind).toBe('diamond');
    expect(now.filter((_, n) => n !== at)).toEqual(before);
    // Moved a tile on, then gone: each time as a whole build makes it.
    s.w.game.world.services.items?.dropAt(block, s.w.index(29, 22, Z));
    list = s.frame(r);
    for (let f = 0; f < 50 && !r.settled; f += 1) list = s.frame(r);
    expect(drawn(list)).toEqual(drawn(s.whole()));
    s.w.game.world.services.items?.destroy(block, 'test');
    list = s.frame(r);
    for (let f = 0; f < 50 && !r.settled; f += 1) list = s.frame(r);
    expect(drawn(list)).toEqual(drawn(s.whole()));
  });

  it('paced, a frame draws at most ISO_HELD_BUILD_OPS_PER_FRAME ops into the layers it builds (past one tile), a layer larger over several frames, as a whole build makes it', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    s.frame(r);
    const count = countBuilds(r);
    s.camera.turnBy(1);
    let frames = 0;
    let list = s.frame(r);
    let most = count.take();
    while (r.drawnView?.turn !== s.camera.turn) {
      frames += 1;
      expect(frames).toBeLessThan(400);
      list = s.frame(r);
      most = Math.max(most, count.take());
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(ISO_HELD_BUILD_OPS_PER_FRAME + count.tile);
    // Some layer's build went on over more than one frame.
    const spans = new Map<string, number>();
    for (const keys of count.frames) for (const k of keys) spans.set(k, (spans.get(k) ?? 0) + 1);
    expect(Math.max(...spans.values())).toBeGreaterThan(1);
    expect(drawn(list)).toEqual(drawn(s.whole()));
  });

  it('with the canvas backend, a held view stays held until the backend has drawn its layers, ISO_LAYER_DRAW_OPS_PER_FRAME ops a frame, and the frame that shows it draws none of them', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas: canvasAtlas, paced: true });
    const backend = new CanvasBackend(canvasAtlas, factory, palette);
    const priv = backend as unknown as { drawHeld(): void; render(l: unknown): unknown };
    const drawHeld = priv.drawHeld.bind(backend);
    let inHeld = false;
    let heldOps = 0;
    vi.spyOn(backend, 'op').mockImplementation(((orig) =>
      function (this: CanvasBackend, ...a: Parameters<CanvasBackend['op']>) {
        if (inHeld) heldOps += 1;
        return orig.apply(this, a);
      })(CanvasBackend.prototype.op));
    // A backend slower than the builds: it draws none of the held layers while they are being built, so it is behind when the builds end.
    let building = false;
    priv.drawHeld = () => {
      if (building) return;
      inHeld = true;
      drawHeld();
      inHeld = false;
    };
    const render = priv.render.bind(backend);
    let renders = 0;
    priv.render = (l: unknown) => {
      renders += 1;
      return render(l);
    };
    const draw = (): DrawList => {
      const list = r.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: 0, behind: backend.behind });
      heldOps = 0;
      renders = 0;
      building = (list.pending?.length ?? 0) > 0 || (r as unknown as { partial: unknown }).partial !== null;
      backend.draw(new MockCtx() as unknown as IsoCtx, list, 0, 0);
      return list;
    };
    draw();
    s.camera.turnBy(1);
    let frames = 0;
    let behindFrames = 0;
    for (;;) {
      draw();
      frames += 1;
      expect(frames).toBeLessThan(400);
      if (r.drawnView?.turn === s.camera.turn) break;
      expect(heldOps).toBeLessThanOrEqual(ISO_LAYER_DRAW_OPS_PER_FRAME);
      if (backend.behind) behindFrames += 1;
    }
    // The frame that shows the view drew every layer from its canvas, none of them anew.
    expect(renders).toBe(0);
    expect(backend.behind).toBe(false);
    expect(behindFrames).toBeGreaterThan(0);
  });
});
