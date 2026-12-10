import { it } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { ART_MODULES } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { loadContent } from '@content/loader';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { isoFixture } from '../golden/iso/iso-harness';
import { FRAME_CASES, frameBench } from './graphics-frame';
import { mockCanvasFactory } from '../unit/render/canvas-mock';
void ART_MODULES;

it('counts', async () => {
  const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
  const registry = loadContent();
  const palette = new Palette(registry);
  const factory = mockCanvasFactory();
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  const atlas = SpriteAtlas.build(registry, palette, factory, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  const b = frameBench(game as never, FRAME_CASES['reference-fortress.deepholm']!, { registry, palette, atlas });
  const backend = new CanvasBackend(atlas, factory, palette, {});
  const ctx = factory(1920, 1080).getContext('2d') as unknown as IsoCtx;
  const c = { rect: 0, drawImage: 0, layerWithin: 0, op: 0 };
  const anyB = backend as unknown as Record<string, (...a: unknown[]) => unknown>;
  const lw = anyB['layerWithin']!.bind(backend);
  anyB['layerWithin'] = (...a: unknown[]) => { c.layerWithin++; return lw(...a); };
  const o = ctx as unknown as Record<string, (...a: unknown[]) => unknown>;
  const r0 = o['rect']?.bind(ctx); const d0 = o['drawImage']!.bind(ctx);
  for (let f = 0; f < 60; f++) {
    b.snowfall(false);
    const list = b.build(backend.behind);
    Object.assign(c, { rect: 0, drawImage: 0, layerWithin: 0 });
    backend.draw(ctx, list, 0, 0);
    if (f >= 50) console.log(`f${f} moving ${list.levels.reduce((s, l) => s + l.moving.length, 0)} layerWithin ${c.layerWithin}`);
  }
  void r0; void d0;
}, 600_000);
