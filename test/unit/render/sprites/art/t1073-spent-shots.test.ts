/**
 * T-1073: a spent arrow or bolt lying on the ground is small and plainly a shot, never a lying
 * figure (23 § Graphical mode › Items): a one-pixel shaft under a faint outline, so a blood stain
 * shows past it, with its fletching drawn in pale feathers of their own colour; `strewn` has it
 * lying four ways, and the items layer picks one by the tile's hash.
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

/** The pixels of a frame at least half opaque, as [x, y] relative to its anchor. */
function solid(f: FrameRef): [number, number][] {
  const px = atlas.pixels(f);
  const out: [number, number][] = [];
  for (let y = 0; y < px.height; y += 1) for (let x = 0; x < px.width; x += 1) if (px.alphaAt(x, y) >= 128) out.push([x - f.anchor.x, y - f.anchor.y]);
  return out;
}

function frames(key: string, anim: string): FrameRef[] {
  const s = atlas.resolve(key);
  const n = s.def?.frames[anim] ?? 0;
  return Array.from({ length: n }, (_, f) => atlas.frame(s, anim, f * 125, 0));
}

describe('T-1073 spent arrows and bolts on the ground', () => {
  for (const id of ['arrow', 'bolt']) {
    it(`draws a spent ${id} four ways, each a thin shaft with pale fletching`, () => {
      const ways = frames(`item:${id}`, 'strewn');
      expect(ways.length).toBe(4);
      expect(new Set(ways.map((f) => f.id)).size).toBe(4);
      for (const f of ways) {
        const px = solid(f);
        // Small: a shot, not a body.
        expect(px.length).toBeLessThan(30);
        // Across its shaft (its pixels in its material: not the head's or the fletching's own colours), at most two pixels in any column.
        expect(f.accent).toBeDefined();
        const own = f.accent as FrameRef;
        const coloured = new Set(solid(own).map(([x, y]) => `${x},${y}`));
        const shaft = px.filter(([x, y]) => !coloured.has(`${x},${y}`));
        expect(shaft.length).toBeGreaterThanOrEqual(4);
        for (const [x] of shaft) expect(shaft.filter(([sx]) => sx === x).length).toBeLessThanOrEqual(2);
        // The fletching: pale feathers in their own colour, warmer than the steel head.
        const tone = atlas.pixels(own);
        const feathers = solid(own).filter(([x, y]) => {
          const { c } = tone.get(x + own.anchor.x, y + own.anchor.y);
          return Math.min(red(c), green(c), blue(c)) > 150 && red(c) > blue(c);
        });
        expect(feathers.length).toBeGreaterThanOrEqual(4);
      }
    });
  }
});
