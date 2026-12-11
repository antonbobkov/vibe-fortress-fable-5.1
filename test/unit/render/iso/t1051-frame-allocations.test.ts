/**
 * T-1051: the frame makes fewer objects. The draw list's op boxes are worked out into a buffer
 * (`opBoundsInto`) as `opBounds` gives them; the tint cache finds a held tinted frame by the frame's
 * id with no source made; the renderer's keyed moving ops come from a pool and its layer keys are
 * kept by chunk column, so a list it built stays as it was while the next ones are built, and two
 * renderers list the same frames alike; and the frame composer, which keeps its bookkeeping in
 * buffers from frame to frame, draws each frame of a run as the backend drawing every op does. And a
 * paced frame counts a tinted frame its layers ask for first as `ISO_LAYER_TINT_OPS` ops, so layers
 * that ask for many new ones (a lighting step's) are built over more frames, to the same picture.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import { type DrawList, type DrawOp, opBounds, opBoundsInto, opOverlaps, type SilhouetteOp, type SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette as RealPalette } from '@render/palette';
import type { Palette } from '@render/palette';
import { type FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { TintCache } from '@render/sprites/tint';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { TestWorld } from '../../../scenarios/test-world';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const frame = (id: number, w: number, h: number, ax: number, ay: number): FrameRef => ({ id, page: 0, x: 0, y: 0, w, h, anchor: { x: ax, y: ay }, flip: false, cut: { x: 0, y: 0, w, h } }) as unknown as FrameRef;

describe('T-1051 the op boxes worked out into a buffer', () => {
  it('are the boxes opBounds gives, for every kind of op', () => {
    const f = frame(1, 20, 30, 10, 24);
    const g = frame(2, 12, 18, 6, 15);
    const sprite: SpriteOp = { kind: 'sprite', frame: f, x: 40.5, y: -7, tint: null, alpha: 1 };
    const clipped: SpriteOp = { ...sprite, clip: { x0: 35, y0: -20, x1: 48, y1: 0 } };
    const ops: DrawOp[] = [
      sprite,
      clipped,
      { kind: 'diamond', x: 10.5, y: 3.25, w: 32, h: 16, color: 0x102030, alpha: 0.5, fill: true },
      { kind: 'diamond', x: -4, y: 9, w: 31, h: 15, color: 0x102030, alpha: 1, fill: false },
      { kind: 'line', x0: 12.7, y0: 40.2, x1: -3.1, y1: 5, color: 0xffffff, alpha: 1, dash: 2 },
      { kind: 'silhouette', frames: [g, f], x: 42, y: -3, mask: clipped, color: 0x808080, alpha: 1 } satisfies SilhouetteOp,
      { kind: 'silhouette', frames: [g], x: 90, y: 90, mask: sprite, color: 0x808080, alpha: 1 } satisfies SilhouetteOp,
    ];
    const out = new Float64Array(4 * ops.length + 4);
    ops.forEach((op, n) => {
      opBoundsInto(op, out, 4 + n * 4);
      const b = opBounds(op);
      expect([...out.subarray(4 + n * 4, 8 + n * 4)]).toEqual([b.x0, b.y0, b.x1, b.y1]);
      const box = { x0: b.x0 + 1, y0: b.y0 + 1, x1: b.x0 + 2, y1: b.y0 + 2 };
      expect(opOverlaps(op, box)).toBe(b.x1 > b.x0 + 1 && b.y1 > b.y0 + 1);
      expect(opOverlaps(op, { x0: b.x1, y0: b.y0, x1: b.x1 + 5, y1: b.y1 })).toBe(false);
    });
  });
});

describe('T-1051 a tinted frame found by its id', () => {
  it('is the canvas the cache made for it, and none before it is made, past the keys the cache forgets', () => {
    const tints = new TintCache(pixelCanvasFactory, 2);
    const source = (id: number) => ({ id, pixels: () => new Raster(2, 2) });
    expect(tints.heldCanvas(7, 0x112233)).toBeUndefined();
    const made = tints.canvas(source(7), 0x112233);
    expect(tints.heldCanvas(7, 0x112233)).toBe(made);
    expect(tints.heldCanvas(7, 0x112234)).toBeUndefined();
    expect(tints.hasCanvas(7, 0x112233)).toBe(true);
    const rimmed = tints.canvas(source(8), 0x010101, 0xa0a0a0);
    expect(tints.heldCanvas(8, 0x010101, 0xa0a0a0)).toBe(rimmed);
    expect(tints.heldCanvas(8, 0x010101)).toBeUndefined();
    // More keys than the cache remembers keys for (four times its capacity): the held ones are still found, the rest made again.
    let last = made;
    for (let n = 0; n < 20; n += 1) last = tints.canvas(source(100 + n), 0x223344);
    expect(tints.heldCanvas(119, 0x223344)).toBe(last);
    expect(tints.heldCanvas(7, 0x112233)).toBeUndefined();
    const again = tints.canvas(source(7), 0x112233);
    expect(tints.heldCanvas(7, 0x112233)).toBe(again);
  });
});

describe('T-1051 the renderer\'s pooled moving ops and kept layer keys', () => {
  it('leave a list as it was built while later ones are built, and list frames as a fresh renderer does', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const registry = isoRegistry();
    const deps = { registry, palette: new RealPalette(registry), atlas: isoAtlas() };
    const r = new IsoRenderer(deps);
    const camera = new IsoCamera(game.world.readers.map);
    camera.resize(960, 540);
    camera.zoom = 2;
    camera.centreOn(48, 77, 27);
    const view = { readers: game.world.readers, view: { reducedMotion: false }, marks: [] };
    const snapshot = (l: DrawList): string => JSON.stringify(l.levels.map((v) => ({ z: v.z, layers: v.layers.map((x) => `${x.key}@${x.version}`), moving: v.moving })));
    const first = r.build({ ...view, camera, animMs: 0 });
    const was = snapshot(first);
    expect(first.levels.some((v) => v.moving.length > 0)).toBe(true);
    // Later frames (the clock on, a turn and back, a level down and back) reuse the pool and the keys.
    for (const [animMs, turn, z] of [[250, 0, 27], [500, 1, 27], [750, 0, 26], [1000, 0, 27]] as const) {
      camera.turn = turn;
      camera.z = z;
      r.build({ ...view, camera, animMs });
    }
    expect(snapshot(first)).toBe(was);
    // The same frame from a fresh renderer: the same layers and moving ops.
    camera.turn = 0;
    camera.z = 27;
    const again = r.build({ ...view, camera, animMs: 1250 });
    const fresh = new IsoRenderer(deps).build({ ...view, camera, animMs: 1250 });
    expect(snapshot(again)).toBe(snapshot(fresh));
  }, 120_000);
});

describe('T-1051 the frame composer\'s kept bookkeeping', () => {
  it('draws each frame of a run of moving pictures as the backend drawing every op does', () => {
    const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
    const composed = new CanvasBackend({} as SpriteAtlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend({} as SpriteAtlas, pixelCanvasFactory, palette, { compose: false });
    const d = (x: number, y: number, color: number, alpha: number, w = 14, h = 10): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });
    const layerOps = (z: number): DrawOp[] => Array.from({ length: 24 }, (_, k) => d(6 + (k % 6) * 18, 8 + Math.floor(k / 6) * 16 - z * 5, 0x203040 + z * 0x200000 + k * 0x000102, k % 4 === 0 ? 0.7 : 1));
    for (let f = 0; f < 12; f += 1) {
      const levels = [0, 1].map((z) => ({
        z,
        layers: [{ key: `l${z}`, version: f < 6 ? 0 : 1, ops: layerOps(z + (f < 6 ? 0 : 0.2)), bounds: { x0: -2, y0: -10, x1: 112, y1: 80 } }],
        // Pictures that move, appear and go, some the same from frame to frame.
        moving: Array.from({ length: 3 + ((f + z) % 4) }, (_, k) => d(10 + ((k * 29 + (k % 2 === 0 ? f * 3 : 0)) % 90), 12 + ((k * 13 + z * 7) % 50), 0xc04020 + k * 0x000811, 0.6 + 0.1 * (k % 3), 8, 6)),
      }));
      const list: DrawList = { viewW: 200, viewH: 140, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels, top: [d(20 + f, 20, 0xffffff, 0.4, 10, 8)] };
      const a = new PixelCanvas(200, 140);
      const b = new PixelCanvas(200, 140);
      composed.draw(a.getContext('2d') as unknown as IsoCtx, list, 0, 0);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, list, 0, 0);
      let differ = 0;
      for (let p = 0; p < a.data.length; p += 1) if (a.data[p] !== b.data[p]) differ += 1;
      expect(differ, `frame ${f}`).toBe(0);
    }
  });
});

describe('T-1051 a tinted frame asked for first weighs on a paced frame\'s build', () => {
  it('a renderer that has seen none of its layers\' tinted frames takes more frames to build them again after a new season, and ends on the same picture', () => {
    const registry = loadContent();
    const palette = new RealPalette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const w = new TestWorld({ seed: 't1051-tints', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(28, 20, FLAT_TEST_SURFACE_Z);
    const frame = (r: IsoRenderer): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    const versions = (l: DrawList): Map<string, number> => new Map(l.levels.flatMap((v) => v.layers.map((x) => [x.key, x.version] as const)));
    /** Frames after a new season until every layer is built again: the layers built in each. */
    const after = (r: IsoRenderer, forget: boolean): { built: number[]; last: DrawList } => {
      const first = versions(frame(r));
      // Forgotten: every tinted frame the layers ask for is asked for first.
      if (forget) (r as unknown as { tintsSeen: Map<number, Set<number>> }).tintsSeen.clear();
      r.onEvents([{ type: 'SeasonChanged' }]);
      let before = new Map(first);
      const built: number[] = [];
      for (let f = 0; f < 400; f += 1) {
        const last = frame(r);
        const now = versions(last);
        built.push([...now].filter(([k, v]) => v !== before.get(k)).length);
        before = now;
        if ([...now].filter(([k]) => !k.startsWith('flat:')).every(([k, v]) => v !== first.get(k))) return { built, last };
      }
      throw new Error('never settled');
    };
    const seen = after(new IsoRenderer({ registry, palette, atlas, paced: true }), false);
    const unseen = after(new IsoRenderer({ registry, palette, atlas, paced: true }), true);
    expect(unseen.built.length).toBeGreaterThan(seen.built.length);
    const picture = (l: DrawList): unknown => l.levels.map((v) => [v.z, v.layers.map((x) => [x.key, x.ops]), v.moving]);
    expect(picture(unseen.last)).toEqual(picture(seen.last));
  });

  it('hands the ops whose tinted frames were asked for first with the frames that build their layers, before the layer is listed', () => {
    const registry = loadContent();
    const palette = new RealPalette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const w = new TestWorld({ seed: 't1051-warm', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(28, 20, FLAT_TEST_SURFACE_Z);
    const frame = (r: IsoRenderer): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    const first = frame(r);
    // The first frame builds every layer at once and hands none: what it builds is drawn in it.
    expect(first.warm).toBeUndefined();
    (r as unknown as { tintsSeen: Map<number, Set<number>> }).tintsSeen.clear();
    r.onEvents([{ type: 'SeasonChanged' }]);
    const listed = (l: DrawList): Set<DrawOp> => new Set(l.levels.flatMap((v) => v.layers.flatMap((x) => x.ops)));
    let ahead = 0;
    let handed = 0;
    let before = listed(first);
    for (let f = 0; f < 100; f += 1) {
      const l = frame(r);
      const now = listed(l);
      for (const op of l.warm ?? []) {
        handed += 1;
        expect(op.kind).toBe('sprite');
        // Not drawn before; handed in a frame that does not list it yet, or lists it as its layer is finished.
        expect(before.has(op)).toBe(false);
        if (!now.has(op)) ahead += 1;
      }
      before = now;
      if (r.settled) break;
    }
    expect(handed).toBeGreaterThan(0);
    expect(ahead).toBeGreaterThan(0);
  });
});
