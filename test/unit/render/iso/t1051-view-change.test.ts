/**
 * T-1051: the frames after a view change keep within the frame budget (23 § Graphical mode ›
 * Performance). A paced renderer (the game's painter) holds the view last drawn after a turn or a
 * level change while the new view's layers are built, at most `ISO_LAYER_REDRAWS_PER_FRAME` and
 * `ISO_LAYER_BUILD_OPS_PER_FRAME` ops a frame, hands them to the backend as they are built, and
 * then shows the new view as a renderer drawing it at once would; a jump elsewhere, whose held view
 * is not kept whole, is built at once. A chunk whose items alone changed is built again from its
 * kept layer, as a whole build would make it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_LAYER_BUILD_OPS_PER_FRAME, ISO_LAYER_REDRAWS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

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

/** What a list draws, its layers by their ops. */
const drawn = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => [x.key, x.ops]), l.moving]);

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
        expect(built.length).toBeGreaterThan(0);
        expect(built.length).toBeLessThanOrEqual(2 * ISO_LAYER_REDRAWS_PER_FRAME);
        const ops = built.map((l) => l.ops.length);
        // Past the first layer built, the frame's ops stay within the budget.
        if (built.length > 2) expect(ops.reduce((a, b) => a + b, 0) - ((ops[0] ?? 0) + (ops[1] ?? 0))).toBeLessThanOrEqual(ISO_LAYER_BUILD_OPS_PER_FRAME);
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

  it('a chunk whose items alone changed is built again as a whole build makes it, its flat layer kept', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas });
    const first = s.frame(r);
    const block = s.w.spawnItem('stone_block', 'granite', s.w.index(28, 22, Z), 1);
    let list = s.frame(r);
    for (let f = 0; f < 50 && !r.settled; f += 1) list = s.frame(r);
    expect(drawn(list)).toEqual(drawn(s.whole()));
    // The block's chunk on its level: its standing layer is new, its flat one the same.
    const changed = list.levels.flatMap((l) => l.layers).filter((l) => !first.levels.flatMap((x) => x.layers).includes(l));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.every((l) => !l.key.startsWith('flat:'))).toBe(true);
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
});
