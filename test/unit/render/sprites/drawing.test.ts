import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ATLAS_FONT_DESIGN_PX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { APPEARANCE_CHOICES, appearanceOf } from '@render/sprites/appearance';
import { GLYPH_SPRITE_ANCHOR, glyphPlacement, glyphSprite } from '@render/sprites/glyph-fallback';
import { CUT_COLOR, ditherThreshold, dither, FACE_LIGHT, grey, litBox, mix, OUTLINE_COLOR, outline, Raster, shade, STEEP_TILE_BASIS, tileOrigin, cutTop } from '@render/sprites/raster';
import { Lru, TintCache, tintPixel, tintRaster } from '@render/sprites/tint';

describe('T-931 sprite raster', () => {
  it('draws a box in the steep basis with its three faces lit top 1, +v 0.8, +u 0.6', () => {
    const r = new Raster(40, 40);
    const anchor = { x: 20, y: 24 };
    const origin = tileOrigin(anchor, STEEP_TILE_BASIS);
    expect(origin).toEqual({ x: 20, y: 12 });
    litBox(r, origin, STEEP_TILE_BASIS, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 }, 0xc8c8c8);
    // The top diamond's centre is a level above the anchor; the faces are below its side corners.
    expect(r.get(20, 24 - 10).c).toBe(0xc8c8c8);
    expect(r.get(26, 30).c).toBe(shade(0xc8c8c8, FACE_LIGHT.u));
    expect(r.get(14, 30).c).toBe(shade(0xc8c8c8, FACE_LIGHT.v));
    // A 32 x 24 diamond on a 10 px level: 32 px wide and 34 tall in all.
    let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    for (let y = 0; y < 40; y += 1) for (let x = 0; x < 40; x += 1) if (r.alphaAt(x, y) > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    expect([x1 - x0 + 1, y1 - y0 + 1]).toEqual([32, 34]);
  });

  it('lays a cut top as one dark hatched plane faintly tinted by what was cut', () => {
    const r = new Raster(40, 40);
    const origin = tileOrigin({ x: 20, y: 24 }, STEEP_TILE_BASIS);
    cutTop(r, origin, STEEP_TILE_BASIS, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 }, 0xff0000);
    const colours = new Set<number>();
    for (let y = 0; y < 40; y += 1) for (let x = 0; x < 40; x += 1) if (r.alphaAt(x, y) > 0) colours.add(r.get(x, y).c);
    const base = mix(CUT_COLOR, 0xff0000, 0.18);
    expect(Array.from(colours).sort()).toEqual([base, shade(base, 0.72)].sort());
  });

  it('outlines a sprite with one dark pixel all round', () => {
    const r = new Raster(5, 5);
    r.set(2, 2, 0xffffff);
    outline(r);
    expect(r.get(2, 1).c).toBe(OUTLINE_COLOR);
    expect(r.get(1, 2).c).toBe(OUTLINE_COLOR);
    expect(r.alphaAt(1, 1)).toBe(0);
    expect(r.get(2, 2).c).toBe(0xffffff);
  });

  it('dithers in the 4 x 4 ordered pattern', () => {
    let on = 0;
    for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) if (dither(0, 1, 0.5, x, y) === 1) on += 1;
    expect(on).toBe(8);
    expect(ditherThreshold(-1, -1)).toBe(ditherThreshold(3, 3));
    expect(dither(0, 1, 0, 0, 0)).toBe(0);
    expect(dither(0, 1, 1, 3, 3)).toBe(1);
  });

  it('flips, crops and scales', () => {
    const r = new Raster(3, 2);
    r.set(0, 0, 0x112233);
    expect(r.flipped().get(2, 0).c).toBe(0x112233);
    expect(r.crop(-1, 0, 2, 1).get(1, 0).c).toBe(0x112233);
    expect(r.scaled(2).get(1, 1).c).toBe(0x112233);
    expect(new Raster(2, 2).empty()).toBe(true);
  });
});

describe('T-931 material tinting', () => {
  it('tinting a white pixel by a colour gives the colour', () => {
    for (const c of [0xff0000, 0x8a6a24, 0x2f5d8a, 0xffffff, 0x000000]) expect(tintPixel(grey(255), c)).toBe(c);
  });

  it('a grey shades the colour by its level, as a face is lit; coverage is kept', () => {
    expect(tintPixel(grey(128), 0x804020)).toBe(0x402010);
    expect(tintPixel(grey(204), 0xc8c8c8)).toBe(0xa0a0a0);
    const r = new Raster(2, 1);
    r.set(0, 0, grey(255), 0.5);
    const t = tintRaster(r, 0x00ff00);
    expect(t.alphaAt(0, 0)).toBe(r.alphaAt(0, 0));
    expect(t.get(0, 0).c).toBe(0x00ff00);
    expect(t.alphaAt(1, 0)).toBe(0);
  });

  it('keeps tinted frames per (frame, colour) in an LRU', () => {
    const lru = new Lru<string, number>(2);
    lru.set('a', 1);
    lru.set('b', 2);
    lru.get('a');
    lru.set('c', 3);
    expect([lru.has('a'), lru.has('b'), lru.has('c')]).toEqual([true, false, true]);
    let made = 0;
    const src = { id: 7, pixels: (): Raster => { made += 1; const r = new Raster(1, 1); r.set(0, 0, grey(255)); return r; } };
    const cache = new TintCache(null, 2);
    const red = cache.raster(src, 0xff0000);
    expect(red.get(0, 0).c).toBe(0xff0000);
    expect(cache.raster(src, 0xff0000)).toBe(red);
    expect(made).toBe(1);
    cache.raster(src, 0x00ff00);
    cache.raster(src, 0x0000ff);
    expect(cache.size).toBe(2);
    cache.raster(src, 0xff0000);
    expect(made).toBe(4);
    expect(() => cache.canvas(src, 0xff0000)).toThrow();
  });
});

describe('T-931 glyph fallback', () => {
  const registry = loadContent();
  const chars = glyphChars(registry);
  const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), chars);

  it("draws the glyph's mask upright at 1x in white, outlined, over a dark plinth", () => {
    for (const ch of ['w', '☺', '≡', '?']) {
      const mask = masks[chars.indexOf(ch)] as Uint8Array;
      const r = glyphSprite(mask);
      const at = glyphPlacement(GLYPH_SPRITE_ANCHOR);
      const d = ATLAS_FONT_DESIGN_PX;
      for (let j = 0; j < d; j += 1) {
        for (let i = 0; i < d; i += 1) {
          const px = r.get(at.x + i, at.y + j);
          if (mask[j * d + i] === 1) expect(px.c).toBe(grey(255));
          else expect(px.c).not.toBe(grey(255));
        }
      }
      // The plinth under the anchor is dark, and the corners of the frame are empty.
      const plinth = r.get(GLYPH_SPRITE_ANCHOR.x, GLYPH_SPRITE_ANCHOR.y + 2).c;
      expect(plinth & 0xff).toBeLessThan(0x40);
      expect(r.alphaAt(0, 0)).toBe(0);
      // Tinted, the glyph takes the row's colour and the plinth stays dark.
      const t = tintRaster(r, 0x7a9a3a);
      const lit = mask.findIndex((v) => v === 1);
      expect(t.get(at.x + (lit % d), at.y + Math.floor(lit / d)).c).toBe(0x7a9a3a);
    }
  });
});

describe('T-931 appearance', () => {
  it('is stable for a name and spreads over its choices', () => {
    expect(appearanceOf('Urist McMiner', 'dwarf')).toEqual(appearanceOf('Urist McMiner', 'dwarf'));
    const seen = { hair: new Set<number>(), beard: new Set<number>(), skin: new Set<number>(), clothing: new Set<number>() };
    const counts = new Array<number>(APPEARANCE_CHOICES.hair).fill(0);
    const n = 800;
    for (let i = 0; i < n; i += 1) {
      const a = appearanceOf(`Dwarf ${i}`, 'dwarf');
      seen.hair.add(a.hair);
      seen.beard.add(a.beard);
      seen.skin.add(a.skin);
      seen.clothing.add(a.clothing);
      counts[a.hair] = (counts[a.hair] as number) + 1;
      expect(a.hair).toBeLessThan(APPEARANCE_CHOICES.hair);
      expect(a.beard).toBeLessThan(APPEARANCE_CHOICES.beard);
    }
    expect(seen.hair.size).toBe(APPEARANCE_CHOICES.hair);
    expect(seen.beard.size).toBe(APPEARANCE_CHOICES.beard);
    expect(seen.skin.size).toBe(APPEARANCE_CHOICES.skin);
    expect(seen.clothing.size).toBe(APPEARANCE_CHOICES.clothing);
    for (const c of counts) expect(c).toBeGreaterThan(n / APPEARANCE_CHOICES.hair / 2);
    // The species is part of the hash.
    const differ = Array.from({ length: 20 }, (_, i) => JSON.stringify(appearanceOf(`N${i}`, 'dwarf')) !== JSON.stringify(appearanceOf(`N${i}`, 'human'))).filter(Boolean).length;
    expect(differ).toBeGreaterThan(10);
  });
});
