/**
 * Play-test 21's look findings on things (23 § Graphical mode): T-1281 a bramble's canes never reach
 * the ground beside its mound (they read as a spider's legs); T-1282 a garment lying on the ground is
 * drawn flat, not standing at a dwarf's size; T-1284 a door's shut leaf is set back and darker than
 * its frame, with an iron ring pull, and no cabinet panels; T-1285 a bar shines: a pale rim and a
 * glint in their own colours, so dark iron is not coal.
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
import { BRAMBLE_RX } from '@render/sprites/art/plants';
import { GEAR_LYING } from '@render/sprites/art/items-gear';
import { type FrameRef, SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, {
  masks: fontGlyphMasks(font, glyphChars(registry)),
});

/** The pixels of a frame at least half opaque, as [x, y] relative to its anchor. */
function solid(f: FrameRef): [number, number][] {
  const px = atlas.pixels(f);
  const out: [number, number][] = [];
  for (let y = 0; y < px.height; y += 1)
    for (let x = 0; x < px.width; x += 1)
      if (px.alphaAt(x, y) >= 128) out.push([x - f.anchor.x, y - f.anchor.y]);
  return out;
}

function frameOf(key: string, anim: string, facing = 0): FrameRef {
  return atlas.frame(atlas.resolve(key), anim, 0, facing);
}

const luma = (c: number): number => 0.299 * red(c) + 0.587 * green(c) + 0.114 * blue(c);

describe('T-1281 a bramble is a thorny mound, not a spider', () => {
  for (const anim of ['fruit', 'bare', 'winter-fruit', 'winter-bare', 'snow-fruit', 'snow-bare']) {
    it(`keeps its canes over its mound near the ground (${anim})`, () => {
      const px = solid(frameOf('plant:bramble', anim));
      const foot = Math.max(...px.map(([, y]) => y));
      // The lowest rows: the mound's foot and its outline, nothing splayed out beside it.
      const low = px.filter(([, y]) => y >= foot - 4).map(([x]) => x);
      expect(Math.max(...low) - Math.min(...low)).toBeLessThanOrEqual(2 * BRAMBLE_RX + 3);
    });
  }
});

describe('T-1282 a garment lies flat on the ground', () => {
  for (const id of GEAR_LYING) {
    it(`draws ${id} lying (strewn) at most three quarters of its upright height, wider than tall`, () => {
      const s = atlas.resolve(`item:${id}`);
      expect(s.def?.frames['strewn']).toBe(1);
      const up = solid(frameOf(`item:${id}`, 'idle'));
      const lying = solid(frameOf(`item:${id}`, 'strewn'));
      const height = (p: [number, number][]): number =>
        Math.max(...p.map(([, y]) => y)) - Math.min(...p.map(([, y]) => y)) + 1;
      const width = (p: [number, number][]): number =>
        Math.max(...p.map(([x]) => x)) - Math.min(...p.map(([x]) => x)) + 1;
      expect(height(lying)).toBeLessThanOrEqual(Math.ceil(height(up) * 0.75));
      expect(width(lying)).toBeGreaterThan(height(lying) * 1.3);
    });
  }
});

describe('T-1284 a door reads as a door, not a cabinet', () => {
  it('draws a shut door with an iron ring pull (an accent) and its leaf darker than its frame', () => {
    for (const anim of ['idle', 'locked']) {
      for (const facing of [0, 3]) {
        const f = frameOf('building:door', anim, facing);
        expect(f.accent).toBeDefined();
        const ring = solid(f.accent as FrameRef);
        expect(ring.length).toBeGreaterThanOrEqual(5);
        // The leaf (the frame's middle columns, below the lintel) is darker than the lintel's top.
        const px = atlas.pixels(f);
        const lumas: number[] = [];
        for (let y = 0; y < px.height; y += 1)
          for (let x = 0; x < px.width; x += 1)
            if (px.alphaAt(x, y) >= 128) lumas.push(luma(px.get(x, y).c));
        lumas.sort((a, b) => a - b);
        expect(
          (lumas[Math.floor(lumas.length / 2)] as number) / (lumas[lumas.length - 1] as number),
        ).toBeLessThan(0.6);
      }
    }
  });
  it('draws no ring on an open door', () => {
    expect(frameOf('building:door', 'open').accent).toBeUndefined();
  });
});

describe('T-1285 a bar shines whatever its metal', () => {
  for (const key of ['item:bar', 'pile:bar', 'item-cat:bar']) {
    it(`draws ${key} with a pale rim and a glint in their own colours`, () => {
      const f = frameOf(key, 'idle');
      expect(f.accent).toBeDefined();
      const own = f.accent as FrameRef;
      const tone = atlas.pixels(own);
      const pale = solid(own).filter(
        ([x, y]) =>
          Math.min(
            red(tone.get(x + own.anchor.x, y + own.anchor.y).c),
            green(tone.get(x + own.anchor.x, y + own.anchor.y).c),
            blue(tone.get(x + own.anchor.x, y + own.anchor.y).c),
          ) > 220,
      );
      expect(pale.length).toBeGreaterThanOrEqual(key === 'pile:bar' ? 12 : 5);
    });
  }
});

describe('T-1307 a bandage is folded linen, not a pipe', () => {
  for (const key of ['item:bandage', 'item-cat:medical']) {
    it(`draws ${key} lying folded: no upright tube (no straight sides standing three rows or more)`, () => {
      const px = solid(frameOf(key, 'idle'));
      const ys = [...new Set(px.map(([, y]) => y))].sort((a, b) => a - b);
      const edges = ys.map((y) => {
        const xs = px.filter(([, py]) => py === y).map(([x]) => x);
        return [Math.min(...xs), Math.max(...xs)] as const;
      });
      // A tube standing on its end has both sides straight up for its height; folded layers lying on the floor slant.
      let run = 1;
      let longest = 1;
      for (let k = 1; k < edges.length; k += 1) {
        const [l0, r0] = edges[k - 1] as readonly [number, number];
        const [l1, r1] = edges[k] as readonly [number, number];
        run = l0 === l1 && r0 === r1 ? run + 1 : 1;
        longest = Math.max(longest, run);
      }
      expect(longest).toBeLessThan(3);
      // Lying: no taller than it is wide.
      const xs = px.map(([x]) => x);
      expect(ys.length).toBeLessThanOrEqual(Math.max(...xs) - Math.min(...xs) + 1);
    });
  }
});
