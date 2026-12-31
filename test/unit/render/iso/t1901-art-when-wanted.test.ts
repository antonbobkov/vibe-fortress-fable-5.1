/**
 * T-1901: a picture is drawn when it is first wanted, or before that when there is a moment to spare
 * (`01-architecture/graphical-mode.md` § The sprite atlas, § Loading): the same pixels either way, and nothing drawn that
 * nobody asked for. T-1714: what was drawn between the menu's frames is not drawn again by the game.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';

import { RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend } from '@render/iso/backend-canvas';
import type { SpriteOp } from '@render/iso/draw-list';
import { Palette } from '@render/palette';
import { ArtSheet, type FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES, SpriteRegistry } from '@render/sprites/registry';

const registry = loadContent();
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));
const palette = new Palette(registry);

/** A few sprites of each kind: things lit by side and drawn twice for it, layers of their own colours, creatures, tiles. */
const some = (): SpriteRegistry => {
  const out = new SpriteRegistry();
  for (const key of ['building:forge', 'building:bed', 'tile:wall/rough', 'plant:oak', 'fluid:magma-top', 'creature:yak', 'creature:roc', 'item:short_sword', 'gear:short_sword']) {
    const def = SPRITES.get(key);
    if (def !== undefined) out.define(def);
  }
  return out;
};

/** Every frame of the atlas's sprites in the four facings, asked for in an order of its own: its picture by its name. */
function pictures(atlas: SpriteAtlas, backwards = false): Map<string, string> {
  const jobs = atlas.sprites.all().flatMap((def) => Object.keys(def.frames).flatMap((anim) => Array.from({ length: def.frames[anim] as number }, (_, k) => [0, 1, 2, 3].map((facing) => ({ def, anim, k, facing }))).flat()));
  if (backwards) jobs.reverse();
  const one = (f: FrameRef | undefined): unknown => f && [f.w, f.h, f.anchor, f.cut.w, f.cut.h, f.cut.w > 0 ? [f.cut.x, f.cut.y] : [], Buffer.from(atlas.packedPixels(f).data).toString('base64')];
  return new Map(jobs.map(({ def, anim, k, facing }) => {
    const f = atlas.frame(atlas.resolve(def.key), anim, k * ISO_FRAME_MS, facing);
    return [`${def.key} ${anim} ${k} ${facing}`, JSON.stringify([one(f), one(f.accent), one(f.glow)])] as const;
  }));
}

describe('T-1901 the art is drawn when it is wanted', () => {
  it('a new atlas has drawn nothing, and draws a frame once, with its mirror', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    expect([atlas.stats.frames, atlas.pages.length]).toEqual([0, 0]);
    const bed = atlas.resolve('building:bed');
    const f = atlas.frame(bed, 'idle', 0, 0);
    const { frames } = atlas.stats;
    expect(frames).toBeGreaterThan(0);
    expect(frames).toBeLessThan(10);
    expect(atlas.frame(bed, 'idle', 0, 0)).toBe(f);
    atlas.frame(bed, 'idle', 0, 1);
    expect(atlas.stats.frames).toBe(frames);
  });

  it('has the same pixels in whatever order it is asked for, and drawn ahead', () => {
    const asked = SpriteAtlas.build(registry, palette, null, { masks, sprites: some() });
    const backwards = SpriteAtlas.build(registry, palette, null, { masks, sprites: some() });
    const ahead = SpriteAtlas.build(registry, palette, null, { masks, sprites: some() }).drawAll();
    expect(ahead.stats.whole).toBe(true);
    const { frames } = ahead.stats;
    const want = pictures(asked);
    expect(want.size).toBeGreaterThan(500);
    const back = pictures(backwards, true);
    for (const [name, picture] of pictures(ahead)) {
      expect(picture === want.get(name), name).toBe(true);
      expect(picture === back.get(name), name).toBe(true);
    }
    expect(ahead.stats.frames).toBe(frames);
  });

  it('T-1714: the game\'s atlas has what the menu\'s moments drew, and draws only what is left', () => {
    const art = new ArtSheet(some());
    const steps = art.rest();
    for (let k = 0; k < 40; k += 1) steps.next();
    const before = art.count;
    expect(before).toBeGreaterThanOrEqual(40);
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, art });
    // Something the menu had not come to, asked for before its turn.
    atlas.frame(atlas.resolve('creature:roc'), 'idle', 0, 0);
    atlas.drawAll();
    expect(art.count).toBe(SpriteAtlas.build(registry, palette, null, { masks, sprites: some() }).drawAll().stats.frames);
  });

  it('the sprites a hall shows first come first, the creatures last', () => {
    const art = new ArtSheet(some());
    const order: string[] = [];
    const frame = art.frame.bind(art);
    art.frame = (def, ...rest) => { if (order[order.length - 1] !== def.key) order.push(def.key); return frame(def, ...rest); };
    for (const _step of art.rest()) { /* One frame. */ }
    expect(order[0]).toBe('tile:wall/rough');
    expect(order.slice(-2)).toEqual(['creature:roc', 'creature:yak']);
  });

  it('a frame drawn after its page was put on a canvas is on the canvas when it is drawn from', () => {
    const factory = rasterCanvasFactory(null);
    const atlas = SpriteAtlas.build(registry, palette, factory, { masks });
    const backend = new CanvasBackend(atlas, factory, palette);
    const shown = (key: string): Buffer => {
      const frame = atlas.frame(atlas.resolve(key), 'idle', 0, 0);
      const op: SpriteOp = { kind: 'sprite', frame, x: frame.anchor.x, y: frame.anchor.y, tint: null, alpha: 1 } as SpriteOp;
      const canvas = new RasterCanvas(frame.w, frame.h);
      backend.draw(canvas.ctx, { viewW: frame.w, viewH: frame.h, originX: 0, originY: 0, zoom: 1, background: 0, levels: [{ z: 0, layers: [], moving: [op] }], top: [] }, 0, 0);
      return Buffer.from(canvas.data);
    };
    // Over the view's black background, as the canvas backend draws them.
    const wanted = (key: string): Buffer => {
      const picture = atlas.pixels(atlas.frame(atlas.resolve(key), 'idle', 0, 0));
      const canvas = new RasterCanvas(picture.width, picture.height);
      canvas.ctx.fillStyle = '#000000';
      canvas.ctx.fillRect(0, 0, picture.width, picture.height);
      const { data } = canvas;
      for (let at = 0; at < data.length; at += 4) if (picture.data[at + 3] === 255) for (let k = 0; k < 3; k += 1) data[at + k] = picture.data[at + k] as number;
      return Buffer.from(data);
    };
    for (const key of ['item:short_sword', 'building:bed', 'plant:oak']) expect(shown(key).equals(wanted(key)), key).toBe(true);
  });

  it('the colours the rows name are read again after a change of the palette', () => {
    const own = new Palette(registry);
    const atlas = SpriteAtlas.build(registry, own, null, { masks });
    const key = atlas.keys.all().find((k) => { const { fg } = atlas.resolve(k); return fg !== null && fg !== new Palette(registry, { colorblind: true }).color(atlas.keys.row(k)?.fg as string); }) as string;
    const before = atlas.resolve(key).fg;
    own.setColorblind(true);
    atlas.recolour();
    expect(atlas.resolve(key).fg).not.toBe(before);
  });
});
