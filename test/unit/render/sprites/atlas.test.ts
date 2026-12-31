import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS, SPRITE_PAGE_PX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { ShelfPacker } from '@render/sprites/art-sheet';
import { type FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { hash01 } from '@render/sprites/raster';
import { TINT_CANVAS_LEFT, TintCache } from '@render/sprites/tint';
import { MockCanvas } from '../canvas-mock';
import { CUT_WALL, MELEE, QUADRUPED, testSprites } from './test-sprites';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));

function overlaps(a: { page: number; x: number; y: number; w: number; h: number }, b: { page: number; x: number; y: number; w: number; h: number }): boolean {
  return a.page === b.page && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('T-931 sprite atlas: packing', () => {
  it('places every rectangle inside a page with no overlap', () => {
    const sizes = Array.from({ length: 400 }, (_, i) => ({ w: 1 + Math.floor(hash01(i, 1) * 60), h: 1 + Math.floor(hash01(i, 2) * 60) }));
    const packer = new ShelfPacker(256);
    const rects = sizes.map((size) => ({ ...packer.place(size.w, size.h), ...size }));
    expect(new Set(rects.map((r) => r.page)).size).toBe(packer.pages);
    expect(packer.pages).toBeGreaterThan(1);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(256);
      expect(r.y + r.h).toBeLessThanOrEqual(256);
    }
    for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) expect(overlaps(rects[i] as never, rects[j] as never)).toBe(false);
    expect(() => packer.place(300, 2)).toThrow();
  });

  it('packs every frame of the atlas inside its pages with no overlap', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(), pagePx: 128 });
    const refs: FrameRef[] = [];
    for (const key of ['body:quadruped', 'item-cat:weapon/melee', 'tile:wall/cut']) {
      const s = atlas.resolve(key);
      for (const anim of Object.keys(s.def?.frames ?? {})) {
        for (let f = 0; f < (s.def?.frames[anim] ?? 0); f += 1) for (const facing of [0, 3]) refs.push(atlas.frame(s, anim, f * ISO_FRAME_MS, facing));
      }
    }
    for (const key of atlas.keys.all()) refs.push(atlas.frame(atlas.resolve(key), 'idle', 0, 0));
    const unique = Array.from(new Map(refs.map((r) => [r.id, r])).values());
    // 2 facings x 6 frames of the quadruped, the weapon and the wall, and the glyphs.
    expect(unique.filter((r) => r.w === 32 && r.h === 32)).toHaveLength(12);
    expect(atlas.stats.pages).toBe(atlas.pages.length);
    expect(atlas.stats.pages).toBeGreaterThan(1);
    expect(atlas.stats.bytes).toBe(atlas.pages.length * 128 * 128 * 4);
    // A frame's page rectangle is its packed cut.
    const packed = unique.map((r) => ({ page: r.page, x: r.x, y: r.y, w: r.cut.w, h: r.cut.h }));
    for (const r of packed) {
      expect(r.page).toBeLessThan(atlas.pages.length);
      expect(r.x + r.w).toBeLessThanOrEqual(128);
      expect(r.y + r.h).toBeLessThanOrEqual(128);
    }
    for (let i = 0; i < packed.length; i += 1) for (let j = i + 1; j < packed.length; j += 1) expect(overlaps(packed[i] as never, packed[j] as never)).toBe(false);
  });

  it('builds the same bytes twice', () => {
    const a = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites() }).drawAll();
    const b = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites() }).drawAll();
    expect(a.pages.length).toBe(1);
    expect(a.pages[0]?.width).toBe(SPRITE_PAGE_PX);
    expect(a.pages.length).toBe(b.pages.length);
    a.pages.forEach((p, i) => expect(Buffer.from(p.data).equals(Buffer.from(b.pages[i]?.data ?? []))).toBe(true));
    expect(a.stats.frames).toBe(b.stats.frames);
  });
});

describe('T-931 sprite atlas: frames', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(QUADRUPED, MELEE, CUT_WALL) });
  const quad = atlas.resolve('body:quadruped');

  it('a mirrored facing of a drawing not lit by side is the drawn one flipped', () => {
    // The melee weapon is lines and pixels: no face is lit by side, so its mirror is a flip.
    const melee = atlas.resolve('item-cat:weapon/melee');
    const front = atlas.frame(melee, 'idle', 0, 0);
    const mirror = atlas.frame(melee, 'idle', 0, 1);
    expect(front.flip).toBe(false);
    expect(mirror.flip).toBe(true);
    expect(mirror.page).toBe(front.page);
    expect([mirror.x, mirror.y]).toEqual([front.x, front.y]);
    expect(mirror.anchor).toEqual({ x: front.w - front.anchor.x, y: front.anchor.y });
    expect(Buffer.from(atlas.pixels(mirror).data).equals(Buffer.from(atlas.pixels(front).flipped().data))).toBe(true);
    expect(Buffer.from(atlas.pixels(mirror).data).equals(Buffer.from(atlas.pixels(front).data))).toBe(false);
    // One drawn facing: the facings to the left mirror it.
    expect(atlas.frame(melee, 'idle', 0, 2).flip).toBe(true);
    expect(atlas.frame(melee, 'idle', 0, 3).flip).toBe(false);
    // Two drawn facings: the back drawing differs from the front.
    expect(atlas.frame(quad, 'idle', 0, 3).id).not.toBe(atlas.frame(quad, 'idle', 0, 0).id);
  });

  it('steps a frame every ISO_FRAME_MS and loops; an unknown animation shows idle', () => {
    const at = (t: number): number => atlas.frame(quad, 'walk', t, 0).id;
    const ids = [0, 1, 2, 3].map((k) => at(k * ISO_FRAME_MS));
    expect(new Set(ids).size).toBe(4);
    expect(at(ISO_FRAME_MS - 1)).toBe(ids[0]);
    expect(at(4 * ISO_FRAME_MS)).toBe(ids[0]);
    expect(at(5 * ISO_FRAME_MS + 3)).toBe(ids[1]);
    expect(atlas.frame(quad, 'swim', ISO_FRAME_MS, 0).id).toBe(atlas.frame(quad, 'idle', ISO_FRAME_MS, 0).id);
  });

  it('gives the glyph fallback one frame for every time and facing', () => {
    const badger = atlas.resolve('creature:dwarf');
    expect(badger.coverage).toBe('glyph');
    const f = atlas.frame(badger, 'walk', 999, 2);
    expect(f.flip).toBe(false);
    expect(atlas.frame(badger, 'idle', 0, 0)).toBe(f);
    expect(atlas.pixels(f).empty()).toBe(false);
  });

  it('makes page canvases and tinted canvases through a factory', () => {
    const made: MockCanvas[] = [];
    const factory = (w: number, h: number): MockCanvas => {
      const c = new MockCanvas(w, h);
      made.push(c);
      return c;
    };
    const withCanvas = SpriteAtlas.build(registry, palette, factory, { masks, sprites: testSprites() });
    withCanvas.drawAll();
    expect(withCanvas.pages.length).toBeGreaterThan(0);
    expect(withCanvas.canvases()).toHaveLength(withCanvas.pages.length);
    const pages = made.length;
    expect(withCanvas.canvases()).toEqual(withCanvas.canvases());
    expect(made.length).toBe(pages);
    const cache = new TintCache(factory, 2);
    const ref = withCanvas.frame(withCanvas.resolve('item-cat:weapon/melee'), 'idle', 0, 0);
    const c1 = cache.canvas(withCanvas.tintSource(ref), 0xff0000);
    expect(cache.canvas(withCanvas.tintSource(ref), 0xff0000)).toBe(c1);
    // T-1160: the frame one pixel in from its canvas's left.
    expect([c1.width, c1.height]).toEqual([TINT_CANVAS_LEFT + ref.cut.w, ref.cut.h]);
    expect(() => atlas.pageOf(atlas.frame(quad, 'idle', 0, 0))).toThrow();
  });
});
