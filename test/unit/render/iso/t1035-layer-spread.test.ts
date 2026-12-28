/**
 * T-1035: the static layers built again are spread over frames (23 § Graphical mode ›
 * Performance). At most `ISO_LAYER_REDRAWS_PER_FRAME` layers that have an older layer of their
 * place to stand in are built a frame (and `ISO_LAYER_BUILD_OPS_PER_FRAME` ops past the first),
 * nearest the view's centre first; the others draw the older
 * one until their turn; a layer with none is built at once, so the picture is always whole. The
 * spread is a paced renderer's (the game's painter, T-1051); one that is not builds every layer at once.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_LAYER_REDRAWS_PER_FRAME } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList } from '@render/iso/draw-list';
import { LayerCache, layerPlace } from '@render/iso/layer-cache';
import { REACH_UP_LEVELS } from '@render/iso/order';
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
  const w = new TestWorld({ seed: 't1035-spread', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const camera = new IsoCamera(w.readers.map);
  camera.resize(1280, 720);
  camera.centreOn(28, 20, Z);
  const frame = (r: IsoRenderer): DrawList => r.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  return { w, camera, frame };
}

/** Every standing layer of a list by key, with its version. */
const standing = (list: DrawList): Map<string, number> => new Map(list.levels.flatMap((l) => l.layers.filter((x) => !x.key.startsWith('flat:')).map((x) => [x.key, x.version] as const)));

/** What a list draws, its layers by their ops. */
const drawn = (list: DrawList): unknown => list.levels.map((l) => [l.z, l.layers.map((x) => [x.key, x.ops]), l.moving]);

describe('T-1035 static layer rebuilds spread over frames', () => {
  it('builds at most ISO_LAYER_REDRAWS_PER_FRAME marked layers a frame, nearest the centre first, and draws the older ones meanwhile', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    const first = standing(s.frame(r));
    expect(first.size).toBeGreaterThan(2 * ISO_LAYER_REDRAWS_PER_FRAME);
    r.onEvents([{ type: 'SeasonChanged' }]);
    const before = new Map(first);
    let frames = 0;
    let last: DrawList | null = null;
    for (;;) {
      last = s.frame(r);
      frames += 1;
      const now = standing(last);
      expect([...now.keys()].sort()).toEqual([...first.keys()].sort());
      const fresh = [...now].filter(([k, v]) => v !== before.get(k)).map(([k]) => k);
      expect(fresh.length).toBeGreaterThan(0);
      expect(fresh.length).toBeLessThanOrEqual(ISO_LAYER_REDRAWS_PER_FRAME);
      for (const [k, v] of now) before.set(k, v);
      if ([...now].every(([k, v]) => v !== first.get(k))) break;
      expect(frames).toBeLessThan(first.size);
    }
    expect(frames).toBeGreaterThanOrEqual(Math.ceil(first.size / ISO_LAYER_REDRAWS_PER_FRAME));
    // Once every layer is built again, the frame is the one a new renderer draws.
    expect(drawn(last)).toEqual(drawn(s.frame(new IsoRenderer({ registry, palette, atlas }))));
  });

  it('builds the layers nearest the view centre first', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas, paced: true });
    const list = s.frame(r);
    r.onEvents([{ type: 'SeasonChanged' }]);
    const next = s.frame(r);
    const versions = standing(list);
    const proj = s.camera.projection;
    const centre = { x: (list.viewW / 2 - list.originX) / list.zoom, y: (list.viewH / 2 - list.originY) / list.zoom };
    // How far the middle of a chunk's reach on its level (its corners, on the level and as high as a picture reaches) lies from the view's.
    const far = (key: string): number => {
      const [cx, cy, k] = key.split(',').map(Number) as [number, number, number];
      const xs = [cx * CHUNK_SIZE, Math.min(proj.w, (cx + 1) * CHUNK_SIZE)];
      const ys = [cy * CHUNK_SIZE, Math.min(proj.h, (cy + 1) * CHUNK_SIZE)];
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const x of xs) for (const y of ys) for (const h of [k, k + REACH_UP_LEVELS]) {
        const v = proj.viewOfC(x, y);
        const p = proj.projectView(v.u, v.v, h);
        x0 = Math.min(x0, p.sx);
        x1 = Math.max(x1, p.sx);
        y0 = Math.min(y0, p.sy);
        y1 = Math.max(y1, p.sy);
      }
      return Math.hypot((x0 + x1) / 2 - centre.x, (y0 + y1) / 2 - centre.y);
    };
    const now = standing(next);
    const built = [...now.keys()].filter((k) => now.get(k) !== versions.get(k));
    const waiting = [...now.keys()].filter((k) => now.get(k) === versions.get(k));
    expect(built.length).toBeGreaterThan(0);
    expect(built.length).toBeLessThanOrEqual(ISO_LAYER_REDRAWS_PER_FRAME);
    expect(Math.max(...built.map(far))).toBeLessThanOrEqual(Math.min(...waiting.map(far)) + 1e-9);
  });

  it('builds every layer of a new place at once: the frame after a turn is whole', () => {
    const s = scene();
    const r = new IsoRenderer({ registry, palette, atlas });
    s.frame(r);
    s.camera.turnBy(1);
    expect(drawn(s.frame(r))).toEqual(drawn(s.frame(new IsoRenderer({ registry, palette, atlas }))));
  });

  it('keeps the last layer of each place while it is kept, and forgets it with it', () => {
    const cache = new LayerCache<{ key: string; version: number }>(64, 64, 4);
    const place = layerPlace(1, 1, 2, 0, 0, 2);
    expect(cache.standIn(place)).toBeUndefined();
    const a = { key: 'a', version: 0 };
    const b = { key: 'b', version: 0 };
    cache.put(a, place);
    expect(cache.standIn(place)).toBe(a);
    cache.put(b, place);
    expect(cache.standIn(place)).toBe(b);
    for (let n = 0; n < 1100; n += 1) cache.put({ key: `x${n}`, version: 0 });
    expect(cache.standIn(place)).toBeUndefined();
  });
});
