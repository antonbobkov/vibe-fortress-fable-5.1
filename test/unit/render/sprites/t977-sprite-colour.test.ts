/**
 * T-976, T-977, T-979 and T-1009: how sprites take colour and light (23 § Graphical mode › The
 * sprite atlas, Fluids, fire and weather). A mirrored facing keeps the light on the screen's left; a
 * frame's accent layer keeps its own colour under any material and takes the tile's light; its glow
 * layer keeps its own colour under any material and at night; magma is tinted by the palette's
 * magma ramp, its seams glowing in their own colours.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { Palette, type Rgb } from '@render/palette';
import { type FrameRef, LayeredRaster, SpriteAtlas } from '@render/sprites/atlas';
import { grey, litBox, outline, Raster } from '@render/sprites/raster';
import { setPaint, type SpriteDef, SPRITES } from '@render/sprites/registry';
import { tintPixel } from '@render/sprites/tint';
import { testSprites } from './test-sprites';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));
const game = SpriteAtlas.build(registry, palette, null, { masks });
const backend = new RasterBackend(game);

/** A box standing on the tile, lit by face: two drawings, or one. */
function box(key: string, facings: 1 | 2): SpriteDef {
  return {
    key,
    size: { w: 34, h: 40 },
    anchor: { x: 17, y: 26 },
    facings,
    frames: { idle: 1 },
    tint: 'material',
    draw(r, ctx) {
      // Off-centre along u, so the two drawings differ and a mirror shows.
      litBox(r, ctx.origin, ctx.object, { u: ctx.facing === 0 ? 0.3 : 0.1, v: 0.2, z: 0, du: 0.5, dv: 0.6, dz: 0.8 }, grey(255));
      outline(r);
    },
  };
}

/** A white square tinted by the material, with an accent pixel and a glow pixel painted over it. */
const PAINTED: SpriteDef = {
  key: 'item-cat:tool',
  size: { w: 8, h: 8 },
  anchor: { x: 4, y: 6 },
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r, ctx) {
    r.rect(1, 1, 6, 6, grey(255));
    setPaint(ctx, 'accent');
    r.set(2, 2, 0x3060c0);
    setPaint(ctx, 'glow');
    r.set(5, 5, 0xffd040);
    r.set(5, 2, 0xffd040);
    // A tinted pixel drawn over the glow at (5, 2) covers it.
    setPaint(ctx, 'tinted');
    r.set(5, 2, grey(128));
  },
};

/** The side faces' grey levels of a lit white box: +v (0.8) and +u (0.6). */
const LIT_SIDE = 204;
const SHADED_SIDE = 153;

/** How many pixels of a grey level lie in the frame's left half and in its right half. */
function sides(r: Raster, level: number): { left: number; right: number } {
  let left = 0;
  let right = 0;
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      const p = r.get(x, y);
      if (p.a === 0 || p.c !== grey(level)) continue;
      if (x < r.width / 2) left += 1;
      else right += 1;
    }
  }
  return { left, right };
}

/** One sprite op drawn alone on a black ground, at zoom 1. */
function drawOp(op: Omit<SpriteOp, 'kind' | 'x' | 'y' | 'alpha'>): Raster {
  const f = op.frame;
  const sprite: SpriteOp = { kind: 'sprite', x: f.anchor.x, y: f.anchor.y, alpha: 1, ...op };
  const list: DrawList = { viewW: f.w, viewH: f.h, originX: 0, originY: 0, zoom: 1, background: 0, levels: [{ z: 0, layers: [], moving: [sprite], occluders: [] }], top: [] };
  return backend.draw(list);
}

/** The pixels a layer covers whole. */
function covered(layer: FrameRef | undefined, atlas: SpriteAtlas = game): Set<number> {
  const out = new Set<number>();
  if (layer === undefined) return out;
  const r = atlas.layerPixels(layer);
  for (let i = 0; i < r.width * r.height; i += 1) if ((r.data[i * 4 + 3] as number) === 255) out.add(i);
  return out;
}

const color = (id: string): Rgb => palette.color(id);

describe('T-976 mirrored facings keep the light on the left', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(box('building:pair', 2), box('building:single', 1)) });

  it('a box sprite shown at facings 0 and 1 has its lighter side face on the same screen side', () => {
    const s = atlas.resolve('building:pair');
    for (const facing of [0, 1, 2, 3]) {
      const r = atlas.pixels(atlas.frame(s, 'idle', 0, facing));
      const lit = sides(r, LIT_SIDE);
      const shaded = sides(r, SHADED_SIDE);
      expect(lit.left, `facing ${facing}`).toBeGreaterThan(lit.right);
      expect(shaded.right, `facing ${facing}`).toBeGreaterThan(shaded.left);
    }
    // The mirror is still the drawing turned: the same shape, flipped.
    const front = atlas.pixels(atlas.frame(s, 'idle', 0, 0));
    const mirror = atlas.pixels(atlas.frame(s, 'idle', 0, 1));
    const flipped = front.flipped();
    for (let i = 0; i < front.width * front.height; i += 1) expect((mirror.data[i * 4 + 3] as number) > 0).toBe((flipped.data[i * 4 + 3] as number) > 0);
    expect(atlas.frame(s, 'idle', 0, 1).flip).toBe(false);
  });

  it('shows a one-drawing sprite lit by side as drawn in every facing', () => {
    const s = atlas.resolve('building:single');
    const front = atlas.frame(s, 'idle', 0, 0);
    for (const facing of [1, 2, 3]) expect(atlas.frame(s, 'idle', 0, facing)).toEqual(front);
  });

  it('keeps the furniture\'s and the workshops\' light on the left at a mirrored facing', () => {
    for (const [key, anim] of [['building:bed', 'idle'], ['building:chest', 'idle'], ['building:forge', '1,1']] as const) {
      const s = game.resolve(key);
      for (const facing of [1, 2]) {
        const mirror = game.frame(s, anim, 0, facing);
        expect(mirror.flip, `${key} ${facing}`).toBe(false);
        expect(mirror.id).not.toBe(game.frame(s, anim, 0, facing === 1 ? 0 : 3).id);
      }
    }
  });
});

describe('T-977 and T-979 a frame\'s accent and glow layers', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(PAINTED) });

  it('keeps painted pixels apart: an accent layer, a glow layer, and a pixel drawn over a glow covers it', () => {
    const f = atlas.frame(atlas.resolve('item-cat:tool'), 'idle', 0, 0);
    expect(f.accent).toBeDefined();
    expect(f.glow).toBeDefined();
    const at = (x: number, y: number): number => y * 8 + x;
    expect(covered(f.accent, atlas)).toEqual(new Set([at(2, 2)]));
    expect(covered(f.glow, atlas)).toEqual(new Set([at(5, 5)]));
    // The picture as shown untinted (the interface's icons) has every layer.
    const all = atlas.pixels(f);
    expect(all.get(2, 2).c).toBe(0x3060c0);
    expect(all.get(5, 5).c).toBe(0xffd040);
    expect(all.get(5, 2).c).toBe(grey(128));
  });

  it('a sprite with an accent tinted by two colours differs only outside its accent pixels', () => {
    const f = game.frame(game.resolve('building:bed'), 'idle', 0, 0);
    expect(f.accent).toBeDefined();
    const accent = covered(f.accent);
    expect(accent.size).toBeGreaterThan(20);
    const a = drawOp({ frame: f, tint: color('granite_gray'), light: null });
    const b = drawOp({ frame: f, tint: color('gold_yellow'), light: null });
    let differ = 0;
    for (let i = 0; i < f.w * f.h; i += 1) {
      const same = a.data[i * 4] === b.data[i * 4] && a.data[i * 4 + 1] === b.data[i * 4 + 1] && a.data[i * 4 + 2] === b.data[i * 4 + 2];
      if (accent.has(i)) expect(same, `px ${i}`).toBe(true);
      else if (!same) differ += 1;
    }
    expect(differ).toBeGreaterThan(50);
    // The accent takes the tile's light: a step of night darkens it.
    const night = drawOp({ frame: f, tint: palette.dim(color('granite_gray'), 1), light: palette.dim(0xffffff, 1) });
    const i = Array.from(accent)[0] as number;
    expect(night.data[i * 4]).toBeLessThan(a.data[i * 4] as number);
  });

  it('a tinted sprite with a glow keeps the glow\'s colour under any material and at night: the forge\'s fire is the same under granite and basalt', () => {
    const f = game.frame(game.resolve('building:forge'), '0,0/work', 0, 0);
    expect(f.glow).toBeDefined();
    const glow = covered(f.glow);
    expect(glow.size).toBeGreaterThan(10);
    const granite = drawOp({ frame: f, tint: color('granite_gray'), light: null });
    const basalt = drawOp({ frame: f, tint: color('basalt_black'), light: null });
    const night = drawOp({ frame: f, tint: palette.dim(color('basalt_black'), 2), light: palette.dim(0xffffff, 2) });
    for (const i of glow) {
      for (let k = 0; k < 3; k += 1) {
        expect(basalt.data[i * 4 + k], `px ${i}`).toBe(granite.data[i * 4 + k]);
        expect(night.data[i * 4 + k], `px ${i}`).toBe(granite.data[i * 4 + k]);
      }
    }
    // Drawn as one picture (a ghost: no light given), the glow is tinted with the rest.
    const ghost = drawOp({ frame: f, tint: color('basalt_black') });
    expect(Array.from(glow).some((i) => ghost.data[i * 4] !== granite.data[i * 4])).toBe(true);
  });

  it('draws the six lit or painted rows and the bed tinted by their material, their light and paint apart', () => {
    const layers: Record<string, readonly ('accent' | 'glow')[]> = {
      hearth: ['accent', 'glow'],
      candle_stand: ['accent', 'glow'],
      lantern: ['glow'],
      rune_circle: ['glow'],
      archery_target: ['accent'],
      beehive: ['accent'],
      bed: ['accent'],
    };
    for (const [id, want] of Object.entries(layers)) {
      expect(SPRITES.get(`building:${id}`)?.tint, id).toBe('material');
      const f = game.frame(game.resolve(`building:${id}`), 'idle', 0, 0);
      for (const l of ['accent', 'glow'] as const) expect(f[l] !== undefined, `${id} ${l}`).toBe(want.includes(l));
    }
    // A workshop's fire is in its glow layer; a still workshop with no fire has none.
    expect(game.frame(game.resolve('building:forge'), '0,0/work', 0, 0).glow).toBeDefined();
    expect(game.frame(game.resolve('building:mason'), '0,0', 0, 0).glow).toBeUndefined();
  });

  it('an outline goes round every layer', () => {
    const r = new LayeredRaster(5, 5);
    r.paint('glow');
    r.set(2, 2, 0xffffff);
    r.paint('tinted');
    outline(r);
    expect(r.get(2, 1).c).toBe(0x100c0a);
    expect(r.layer('glow')?.get(2, 2).a).toBe(1);
    expect(r.get(2, 2).a).toBe(0);
  });
});

describe('T-1009 magma takes its colours from the palette\'s magma ramp', () => {
  const ramp = ['magma_1', 'magma_2', 'magma_3', 'magma_7'].map(color);
  const top = game.frame(game.resolve('fluid:magma-top'), 'top', 0, 0);
  const side = game.frame(game.resolve('fluid:magma'), 'u7', 0, 0);

  it('draws the melt in greys that the ramp colour tints: the melt is the ramp colour exactly at each band', () => {
    expect(SPRITES.get('fluid:magma-top')?.tint).toBe('material');
    expect(SPRITES.get('fluid:magma')?.tint).toBe('material');
    const base = game.layerPixels(top);
    // A melt pixel is white in the frame.
    let melt = -1;
    for (let i = 0; i < top.w * top.h && melt < 0; i += 1) if ((base.data[i * 4 + 3] as number) === 255 && base.data[i * 4] === 255 && base.data[i * 4 + 1] === 255) melt = i;
    expect(melt).toBeGreaterThanOrEqual(0);
    for (const c of ramp) {
      const r = drawOp({ frame: top, tint: c, light: null });
      const px = (k: number): number => r.data[melt * 4 + k] as number;
      expect((px(0) << 16) | (px(1) << 8) | px(2)).toBe(c);
    }
  });

  it('keeps the seams\' and bubbles\' colours at every band', () => {
    for (const f of [top, side]) {
      const seams = covered(f.glow);
      expect(seams.size).toBeGreaterThan(5);
      const pictures = ramp.map((c) => drawOp({ frame: f, tint: c, light: null }));
      for (const i of seams) for (const p of pictures) expect(p.data[i * 4]).toBe(pictures[0]?.data[i * 4]);
    }
    // The crust takes the band's colour, darker.
    const crust = tintPixel(grey(100), ramp[0] as Rgb);
    expect(crust).toBeLessThan(ramp[0] as Rgb);
  });
});
