/**
 * T-1054: the canvas backend keeps its static layers' canvases within a cap of bytes
 * (`ISO_LAYER_CANVAS_BYTES`, width × height × 4), the least recently used let go first, and draws
 * a layer let go again when it is next in view (23 § Graphical mode › Performance).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_LAYER_CANVAS_BYTES } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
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
const factory = mockCanvasFactory();

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

/** The kept canvases' bytes, counted from the backend's cache. */
function keptBytes(backend: CanvasBackend): number {
  const kept = (backend as unknown as { kept: Map<string, { canvas: { width: number; height: number } }> }).kept;
  let n = 0;
  for (const k of kept.values()) n += k.canvas.width * k.canvas.height * 4;
  return n;
}

describe('T-1054 the canvas backend keeps its layer canvases within a cap of bytes', () => {
  it('the default cap is ISO_LAYER_CANVAS_BYTES, within the presentation budget beside the atlas', () => {
    expect(ISO_LAYER_CANVAS_BYTES).toBeLessThanOrEqual(64 * 1024 * 1024);
  });

  it('over a run of turns and level changes the kept canvases never pass the cap, and every frame is still drawn', () => {
    const w = new TestWorld({ seed: 't1054-bytes', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(1280, 720);
    camera.zoom = 2;
    camera.centreOn(28, 20, Z);
    const renderer = new IsoRenderer({ registry, palette, atlas, paced: true });
    const frame = () => renderer.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    // What one view keeps uncapped tells the cap: less than two views' worth, so turning lets layers go.
    const probe = new CanvasBackend(atlas, factory, palette, { keptBytes: Number.MAX_SAFE_INTEGER });
    probe.draw(new MockCtx() as unknown as IsoCtx, frame(), 0, 0);
    const oneView = probe.keptLayerBytes;
    expect(oneView).toBeGreaterThan(0);
    const cap = Math.floor(oneView * 1.5);
    const backend = new CanvasBackend(atlas, factory, palette, { keptBytes: cap });
    let most = 0;
    let frames = 0;
    for (const change of [() => camera.turnBy(1), () => camera.turnBy(1), () => camera.changeZ(-1), () => camera.turnBy(1), () => camera.changeZ(1), () => camera.turnBy(1)]) {
      change();
      for (let f = 0; f < 40; f += 1) {
        const ctx = new MockCtx();
        backend.draw(ctx as unknown as IsoCtx, frame(), 0, 0);
        frames += 1;
        expect(ctx.of('drawImage').length).toBeGreaterThan(0);
        expect(backend.keptLayerBytes).toBe(keptBytes(backend));
        expect(backend.keptLayerBytes).toBeLessThanOrEqual(cap);
        most = Math.max(most, backend.keptLayerBytes);
      }
    }
    expect(frames).toBe(240);
    // The cap was reached: layers were let go and drawn again as they came back into view.
    expect(most).toBeGreaterThan(oneView);
  });
});
