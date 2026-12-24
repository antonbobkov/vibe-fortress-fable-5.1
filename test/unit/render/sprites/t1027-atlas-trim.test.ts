/**
 * T-1027: the sprite atlas packs each frame cut to what it draws (`01-architecture/graphical-mode.md`
 * § The sprite atlas). A frame's page rectangle holds only its drawn pixels; its `FrameRef` keeps the
 * whole frame's size and anchor and names where the cut lies in it, so both backends draw what an
 * uncut frame drew, and `pixels` answers the whole frame.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend } from '@render/iso/backend-canvas';
import { RasterBackend } from '@render/iso/backend-raster';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { Palette, type Rgb } from '@render/palette';
import { drawnBounds, type FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { grey, outline, Raster } from '@render/sprites/raster';
import { setPaint, type SpriteDef } from '@render/sprites/registry';
import { rimColor } from '@render/sprites/tint';
import { testSprites } from './test-sprites';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));
const game = SpriteAtlas.build(registry, palette, null, { masks });

/** Untrimmed frames: each frame's refs with its cut the whole frame, read through an atlas that answers the whole layer for them. */
function untrimmed(atlas: SpriteAtlas): { atlas: SpriteAtlas; whole(f: FrameRef): FrameRef } {
  const source = new Map<number, FrameRef>();
  const whole = (f: FrameRef): FrameRef => {
    const id = 1_000_000 + f.id;
    source.set(id, f);
    return {
      ...f,
      id,
      cut: { x: 0, y: 0, w: f.w, h: f.h },
      ...(f.accent === undefined ? {} : { accent: whole(f.accent) }),
      ...(f.glow === undefined ? {} : { glow: whole(f.glow) }),
    };
  };
  const proxy = Object.create(atlas) as SpriteAtlas;
  proxy.packedPixels = (f: FrameRef): Raster => {
    const s = source.get(f.id);
    return s === undefined ? atlas.packedPixels(f) : atlas.layerPixels(s);
  };
  return { atlas: proxy, whole };
}

/** One sprite op drawn alone, its anchor at `(ax, ay)` world px, on a view of `w × h` at `zoom`. */
function list(op: SpriteOp, w: number, h: number, zoom: number): DrawList {
  return { viewW: w * zoom, viewH: h * zoom, originX: 0, originY: 0, zoom, background: 0x101010, levels: [{ z: 0, layers: [], moving: [op] }], top: [] };
}

function same(a: Raster, b: Raster): boolean {
  return Buffer.from(a.data).equals(Buffer.from(b.data));
}

const color = (id: string): Rgb => palette.color(id);

describe('T-1027 the sprite atlas packs each frame cut to what it draws', () => {
  it('packs the game\'s frames into far fewer pages than whole frames took', () => {
    // Whole frames took 11 pages (44 MB) before the cut; the great beasts' frames took the sixth of these.
    expect(game.stats.pages).toBeLessThanOrEqual(6);
    expect(game.stats.bytes).toBe(game.stats.pages * game.pages[0]!.width * game.pages[0]!.height * 4);
  });

  it('cuts a frame to its drawn bounds, keeps its whole size and anchor, and answers the whole frame from pixels', () => {
    for (const [key, anim, facing] of [['building:bed', 'idle', 0], ['building:forge', '0,0/work', 0], ['building:forge', '0,0/work', 1], ['creature:yak', 'idle', 2]] as const) {
      const s = game.resolve(key);
      const f = game.frame(s, anim, 0, facing);
      expect([f.w, f.h], key).toEqual([s.def?.size.w, s.def?.size.h]);
      for (const layer of [f, f.accent, f.glow]) {
        if (layer === undefined) continue;
        expect([layer.w, layer.h, layer.anchor]).toEqual([f.w, f.h, f.anchor]);
        const whole = game.layerPixels(layer);
        expect(drawnBounds(whole), key).toEqual(layer.cut);
        expect(layer.cut.w * layer.cut.h).toBeLessThan(f.w * f.h);
        expect(same(whole.crop(layer.cut.x, layer.cut.y, layer.cut.w, layer.cut.h), game.packedPixels(layer))).toBe(true);
      }
      expect([game.pixels(f).width, game.pixels(f).height]).toEqual([f.w, f.h]);
    }
  });

  it('a mirrored frame\'s cut is mirrored in the whole frame with it', () => {
    const melee = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites() });
    const s = melee.resolve('item-cat:weapon/melee');
    const front = melee.frame(s, 'idle', 0, 0);
    const mirror = melee.frame(s, 'idle', 0, 1);
    expect(mirror.flip).toBe(true);
    expect(mirror.cut).toEqual({ ...front.cut, x: front.w - front.cut.x - front.cut.w });
    expect(same(melee.pixels(mirror), melee.pixels(front).flipped())).toBe(true);
  });

  it('a cut frame and an uncut one draw the same pixels through the raster backend: tinted, mirrored, relit, with accents, glows and a rim', () => {
    const { atlas: wholeAtlas, whole } = untrimmed(game);
    const cutBackend = new RasterBackend(game);
    const wholeBackend = new RasterBackend(wholeAtlas);
    const yak = color('yak_black');
    const cases: { key: string; anim: string; facing: number; tint: Rgb | null; light?: Rgb | null; rim?: Rgb }[] = [
      { key: 'building:bed', anim: 'idle', facing: 0, tint: color('granite_gray'), light: null },
      { key: 'building:bed', anim: 'idle', facing: 1, tint: color('granite_gray'), light: palette.dim(0xffffff, 1) },
      { key: 'building:forge', anim: '0,0/work', facing: 2, tint: color('basalt_black'), light: null },
      { key: 'building:forge', anim: '0,0/work', facing: 3, tint: color('basalt_black') },
      { key: 'creature:yak', anim: 'idle', facing: 1, tint: yak, rim: rimColor(yak, color('text')) ?? 0xffffff },
      { key: 'item:short_sword', anim: 'idle', facing: 2, tint: null },
    ];
    for (const c of cases) {
      const f = game.frame(game.resolve(c.key), c.anim, 0, c.facing);
      for (const zoom of [1, 2]) {
        const op = (frame: FrameRef): SpriteOp => ({
          kind: 'sprite', frame, x: f.anchor.x + 3, y: f.anchor.y + 2, tint: c.tint, alpha: 1,
          ...(c.light === undefined ? {} : { light: c.light }), ...(c.rim === undefined ? {} : { rim: c.rim }),
        } as SpriteOp);
        const a = cutBackend.draw(list(op(f), f.w + 6, f.h + 4, zoom));
        const b = wholeBackend.draw(list(op(whole(f)), f.w + 6, f.h + 4, zoom));
        expect(same(a, b), `${c.key} facing ${c.facing} zoom ${zoom}`).toBe(true);
      }
    }
  });

  it('the canvas backend draws a cut frame where the raster backend does', () => {
    // An accent and a glow far from the frame's top left, so every layer's cut is offset.
    const def: SpriteDef = {
      key: 'item-cat:tool',
      size: { w: 24, h: 20 },
      anchor: { x: 12, y: 14 },
      facings: 1,
      frames: { idle: 1 },
      tint: 'material',
      draw(r, ctx) {
        r.rect(9, 6, 6, 5, grey(255));
        r.set(17, 8, grey(200));
        setPaint(ctx, 'accent');
        r.set(10, 7, 0x3060c0);
        setPaint(ctx, 'glow');
        r.set(18, 12, 0xffd040);
        setPaint(ctx, 'tinted');
        outline(r);
      },
    };
    const factory = rasterCanvasFactory(null);
    const atlas = SpriteAtlas.build(registry, palette, factory, { masks, sprites: testSprites(def) });
    const s = atlas.resolve('item-cat:tool');
    for (const facing of [0, 1]) {
      const f = atlas.frame(s, 'idle', 0, facing);
      expect(f.cut.x).toBeGreaterThan(0);
      expect(f.glow?.cut.x).toBeGreaterThan(f.cut.x);
      for (const tint of [null, color('granite_gray')]) {
        const l = list({ kind: 'sprite', frame: f, x: f.anchor.x + 2, y: f.anchor.y + 1, tint, light: null, alpha: 1 } as SpriteOp, f.w + 4, f.h + 2, 2);
        const raster = new RasterBackend(atlas).draw(l);
        const canvas = new RasterCanvas(l.viewW, l.viewH);
        new CanvasBackend(atlas, factory, palette).draw(canvas.ctx, l, 0, 0);
        expect(Buffer.from(canvas.data).equals(Buffer.from(raster.data)), `facing ${facing} tint ${tint}`).toBe(true);
      }
    }
  });
});
