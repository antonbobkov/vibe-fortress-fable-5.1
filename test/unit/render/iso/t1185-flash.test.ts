/**
 * T-1185: the lightning flash brightens the drawn outdoor picture (23 § Graphical mode › Fluids,
 * weather). On the stroke frame the renderer lists the outdoor tiles' pictures (`DrawList.flash`),
 * and each backend adds the drawn picture within them over itself (channels × (1 + ISO_FLASH_GAIN),
 * clamped): a hall cut open beside the surface stays as it is, no white wash is drawn, the canvas
 * composer leaves its frame as it was for the next frame, and Reduced motion has no flash.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_FLASH_FRAME, ISO_FLASH_GAIN, ISO_FRAME_MS, ISO_STORM_SLOT } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { type DrawList, type DrawOp, flashed, flashMask } from '@render/iso/draw-list';
import { stormStrikes } from '@render/iso/layers/weather';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** A clock on a stroke frame of a slot the storm strikes in. */
function strokeMs(): number {
  let slot = 1;
  while (!stormStrikes(slot)) slot += 1;
  return (slot * ISO_STORM_SLOT + ISO_FLASH_FRAME) * ISO_FRAME_MS;
}

describe('T-1185 the backends add the flash\'s pictures over themselves', () => {
  const diamond = (x: number, y: number, color: number): DrawOp => ({ kind: 'diamond', x, y, w: 32, h: 16, color, alpha: 1, fill: true });
  const VIEW_W = 192;
  const VIEW_H = 96;
  /** Two rows of grey diamonds; the flash lists the left half's (with a box over one's top). */
  function list(flash: boolean): DrawList {
    const ops: DrawOp[] = [];
    for (let j = 0; j < 3; j += 1) for (let i = 0; i < 6; i += 1) ops.push(diamond(16 + i * 32, 8 + j * 16, 0x405060 + i * 0x101010));
    const layer = { key: 'a', version: 0, ops, bounds: { x0: 0, y0: 0, x1: VIEW_W / 2, y1: VIEW_H / 2 } };
    const areas = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => ({ x: 16 + i * 32, y: 8 + j * 16, box: i === 1 && j === 1 ? { x0: 40, y0: 0, x1: 56, y1: 24 } : null })));
    const out: DrawList = { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels: [{ z: 0, layers: [layer], moving: [] }], top: [] };
    return flash ? { ...out, flash: areas } : out;
  }
  const mask = flashMask(list(true).flash ?? [], 0, 0, VIEW_W / 2, VIEW_H / 2);

  it('brightens the raster within the outdoor pictures by the gain, clamped, and nothing outside them', () => {
    const raster = new RasterBackend(atlas);
    const plain = raster.draw(list(false));
    const lit = raster.draw(list(true));
    let inside = 0;
    for (let y = 0; y < VIEW_H; y += 1) {
      for (let x = 0; x < VIEW_W; x += 1) {
        const at = (y * VIEW_W + x) * 4;
        const on = mask[Math.floor(y / 2) * (VIEW_W / 2) + Math.floor(x / 2)] === 1;
        for (let c = 0; c < 3; c += 1) expect(lit.data[at + c]).toBe(on ? flashed(plain.data[at + c] as number) : plain.data[at + c]);
        if (on) inside += 1;
      }
    }
    expect(inside).toBeGreaterThan(0);
    expect(flashed(100)).toBe(Math.round(100 * (1 + ISO_FLASH_GAIN)));
    expect(flashed(200)).toBe(255);
    // The box over a picture's top is lit too: a tree's crown above its ground.
    expect(mask[2 * (VIEW_W / 2) + 48]).toBe(1);
  });

  it('brightens the canvas the same way, composed or op by op (pixel for pixel alike), and leaves the next frame as it was', () => {
    const lits: PixelCanvas[] = [];
    for (const compose of [true, false]) {
      const backend = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose });
      const draw = (l: DrawList): PixelCanvas => {
        const c = new PixelCanvas(VIEW_W, VIEW_H);
        backend.draw(c.getContext('2d') as unknown as IsoCtx, l, 0, 0);
        return c;
      };
      const plain = draw(list(false));
      const lit = draw(list(true));
      lits.push(lit);
      const after = draw(list(false));
      for (let y = 0; y < VIEW_H; y += 1) {
        for (let x = 0; x < VIEW_W; x += 1) {
          const at = (y * VIEW_W + x) * 4;
          const on = mask[Math.floor(y / 2) * (VIEW_W / 2) + Math.floor(x / 2)] === 1;
          for (let c = 0; c < 3; c += 1) {
            const p = plain.data[at + c] as number;
            const l = lit.data[at + c] as number;
            if (on) expect(Math.abs(l - flashed(p)), `${compose} ${x},${y}`).toBeLessThanOrEqual(1);
            else expect(l, `${compose} ${x},${y}`).toBe(p);
            expect(after.data[at + c]).toBe(p);
          }
        }
      }
    }
    // The composer's frame and the reference's blend the flash alike: the browser's measurement compares them pixel for pixel.
    expect(Array.from((lits[0] as PixelCanvas).data)).toEqual(Array.from((lits[1] as PixelCanvas).data));
  });
});

describe('T-1185 the flash frame lists the outdoor pictures, not a hall cut open beside them', () => {
  /** Ground on level 2: open sky over x < 16, a hall roofed over x ≥ 16; a storm by night. */
  function scene(): { world: World; map: Map3D; camera: IsoCamera; renderer: IsoRenderer } {
    const W = 32;
    const Z = 2;
    const granite = registry.table('materials').index('granite');
    const map = new Map3D(W, W, 5);
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 0; y < W; y += 1) {
      for (let x = 0; x < W; x += 1) {
        map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
        const roofed = x >= 16;
        for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), roofed && z === Z + 1 ? TileKind.Wall : TileKind.Open, roofed && z === Z + 1 ? granite : 0);
        for (let z = roofed ? Z + 2 : Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
      }
    }
    const world = new World({ seed: 't1185', registry, map, startTick: 0 });
    world.init();
    world.calendar.isDaylight = false;
    world.readers.register('06', { state: () => 'storm', daylightHours: () => [6, 19] });
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(world.readers.map);
    camera.resize(640, 400);
    camera.centreOn(16, 16, Z);
    return { world, map, camera, renderer };
  }

  it('lists each outdoor ground tile\'s diamond on the stroke frame and no roofed tile; the raster lights the one, not the other', () => {
    const s = scene();
    const t = strokeMs();
    const build = (animMs: number, reducedMotion = false): DrawList => s.renderer.build({ readers: s.world.readers, view: { reducedMotion }, camera: s.camera, marks: [], animMs });
    const lit = build(t);
    const flash = lit.flash ?? [];
    expect(flash.length).toBeGreaterThan(0);
    const proj = s.camera.projection;
    const centre = (x: number, y: number): { sx: number; sy: number } => {
      const { u, v } = proj.viewOf(x, y);
      return proj.projectView(u + 0.5, v + 0.5, 2);
    };
    const out = centre(8, 16);
    const hall = centre(24, 16);
    expect(flash.some((f) => f.x === out.sx && f.y === out.sy)).toBe(true);
    expect(flash.some((f) => f.x === hall.sx && f.y === hall.sy)).toBe(false);
    // No wash: the frame's ops are the frame's, the flash a list beside them.
    expect(lit.levels.flatMap((l) => l.moving).filter((o) => o.kind === 'diamond' && o.color === 0xffffff)).toEqual([]);
    const raster = new RasterBackend(atlas);
    const bright = raster.draw(lit);
    const { flash: _f, ...rest } = lit;
    const dark = raster.draw(rest as DrawList);
    const px = (r: { data: Uint8ClampedArray; width: number }, p: { sx: number; sy: number }): number => {
      const x = Math.round(lit.originX + p.sx * lit.zoom);
      const y = Math.round(lit.originY + p.sy * lit.zoom);
      const at = (y * r.width + x) * 4;
      return (r.data[at] as number) + (r.data[at + 1] as number) + (r.data[at + 2] as number);
    };
    expect(px(bright, out)).toBeGreaterThan(px(dark, out));
    expect(px(bright, hall)).toBe(px(dark, hall));
    // The frame after: no flash.
    expect(build(t + ISO_FRAME_MS).flash).toBeUndefined();
  });

  it('lists none with Reduced motion', () => {
    const s = scene();
    const list = s.renderer.build({ readers: s.world.readers, view: { reducedMotion: true }, camera: s.camera, marks: [], animMs: strokeMs() });
    expect(list.flash).toBeUndefined();
  });
});
