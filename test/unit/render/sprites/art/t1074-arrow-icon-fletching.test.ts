/**
 * T-1074: an arrow's and a bolt's icon (`idle`, and the bundle `pile` drawn from it) keeps its bold
 * shaft in its material but draws its fletching and its head in their own colours on the accent
 * layer, as `strewn` does (23 § Graphical mode › Items), so an oak arrow is not a brown club.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { ART_MODULES } from '@render/iso/painter';
import { blue, green, Palette, red } from '@render/palette';
import { type FrameRef, SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** The pixels of a layer at least half opaque, as [x, y, colour] relative to the frame's anchor. */
function solid(f: FrameRef): [number, number, number][] {
  const px = atlas.layerPixels(f);
  const out: [number, number, number][] = [];
  for (let y = 0; y < px.height; y += 1) for (let x = 0; x < px.width; x += 1) if (px.alphaAt(x, y) >= 128) out.push([x - f.anchor.x, y - f.anchor.y, px.get(x, y).c]);
  return out;
}

const pale = (c: number): boolean => Math.min(red(c), green(c), blue(c)) > 150 && red(c) > blue(c);
const steel = (c: number): boolean => Math.min(red(c), green(c), blue(c)) > 120 && blue(c) >= red(c);

describe('T-1074 the arrow and the bolt icons', () => {
  for (const id of ['arrow', 'bolt']) {
    it(`draws the ${id}'s icon with pale fletching at its tail and a steel head, its shaft in its material`, () => {
      const s = atlas.resolve(`item:${id}`);
      const f = atlas.frame(s, 'idle', 0, 0);
      expect(f.accent).toBeDefined();
      const own = solid(f.accent as FrameRef);
      const shaft = solid(f);
      expect(shaft.length).toBeGreaterThanOrEqual(10);
      const xs = shaft.map(([x]) => x);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      // The fletching: pale feathers on the tail's half, above and below the shaft.
      const feathers = own.filter(([x, , c]) => x < mid && pale(c));
      expect(feathers.length).toBeGreaterThanOrEqual(4);
      // The head: steel on the point's half.
      const head = own.filter(([x, , c]) => x > mid && steel(c));
      expect(head.length).toBeGreaterThanOrEqual(3);
    });
  }
});
