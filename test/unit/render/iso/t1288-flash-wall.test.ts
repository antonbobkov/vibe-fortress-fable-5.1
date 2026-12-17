/**
 * T-1288: the lightning flash lights a wall under the sky whole, never in wedges (23 § Graphical
 * mode › Fluids, fire and weather). On the stroke frame the renderer lists each block drawn in
 * painter's order with the outdoor ground: a block under the sky (its tile above outdoor, or a face
 * it shows toward an outdoor tile) lit over its whole picture, any other covering what lies behind
 * it; so the diamonds of the ground behind a wall no longer light wedges of its top and sides.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_FLASH_FRAME, ISO_FRAME_MS, ISO_LEVEL_PX, ISO_STORM_SLOT, ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { type DrawList, flashMask, inDiamond } from '@render/iso/draw-list';
import { stormStrikes } from '@render/iso/layers/weather';
import { ART_MODULES } from '@render/iso/painter';
import { type Turn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 32;
const Z = 2;

function strokeMs(): number {
  let slot = 1;
  while (!stormStrikes(slot)) slot += 1;
  return (slot * ISO_STORM_SLOT + ISO_FLASH_FRAME) * ISO_FRAME_MS;
}

/** Open ground on level 2 under a storm by night; a granite wall standing on it in an L, its top under the sky; a roofed hall at x ≥ 24. */
function scene(turn: Turn): { list: DrawList; camera: IsoCamera; walls: { x: number; y: number }[]; roofed: { x: number; y: number } } {
  const granite = registry.table('materials').index('granite');
  const map = new Map3D(W, W, 6);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  const walls: { x: number; y: number }[] = [];
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const hall = x >= 24;
      const wall = (y === 12 && x >= 8 && x <= 18) || (x === 8 && y >= 12 && y <= 20);
      if (wall) walls.push({ x, y });
      map.setKind(map.index(x, y, Z), wall ? TileKind.Wall : TileKind.Floor, granite);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), hall && z === Z + 1 ? TileKind.Wall : TileKind.Open, hall && z === Z + 1 ? granite : 0);
      for (let z = hall ? Z + 2 : wall ? Z + 1 : Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1288', registry, map, startTick: 0 });
  world.init();
  world.calendar.isDaylight = false;
  world.readers.register('06', { state: () => 'storm', daylightHours: () => [6, 19] });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(900, 640);
  camera.turn = turn;
  camera.centreOn(14, 16, Z + 1);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: false }, camera, marks: [], animMs: strokeMs() });
  return { list, camera, walls, roofed: { x: 28, y: 16 } };
}

describe('T-1288 the flash lights a wall\'s top whole', () => {
  for (const turn of [0, 1, 2, 3] as const) {
    it(`brightens every pixel of an outdoor wall's top, or none, on the stroke frame (turn ${turn})`, () => {
      const s = scene(turn);
      const { list } = s;
      expect((list.flash ?? []).length).toBeGreaterThan(0);
      const raster = new RasterBackend(atlas);
      const bright = raster.draw(list);
      const { flash: _f, ...rest } = list;
      const dark = raster.draw(rest as DrawList);
      const proj = s.camera.projection;
      const sum = (r: { data: Uint8ClampedArray }, at: number): number => (r.data[at] as number) + (r.data[at + 1] as number) + (r.data[at + 2] as number);
      let lit = 0;
      let unlit = 0;
      for (const w of s.walls) {
        const { u, v } = proj.viewOf(w.x, w.y);
        const c = proj.projectView(u + 0.5, v + 0.5, Z);
        // The wall's top: its diamond a level up, a pixel in from its edge.
        const ty = c.sy - ISO_LEVEL_PX;
        for (let wy = Math.floor(ty - ISO_TILE_H / 2); wy <= ty + ISO_TILE_H / 2; wy += 1) {
          for (let wx = Math.floor(c.sx - ISO_TILE_W / 2); wx <= c.sx + ISO_TILE_W / 2; wx += 1) {
            if (!inDiamond(wx, wy, c.sx, ty, ISO_TILE_W - 4, ISO_TILE_H - 4)) continue;
            const x = Math.round(list.originX + wx * list.zoom);
            const y = Math.round(list.originY + wy * list.zoom);
            if (x < 0 || y < 0 || x >= list.viewW || y >= list.viewH) continue;
            const at = (y * list.viewW + x) * 4;
            const d = sum(dark, at);
            if (d === 0 || d >= 3 * 255) continue;
            if (sum(bright, at) > d) lit += 1;
            else unlit += 1;
          }
        }
      }
      expect(lit + unlit).toBeGreaterThan(500);
      expect(unlit, `${lit} lit`).toBe(0);
    });
  }

  it('lays a block not under the sky as a cover: it takes the flash off what lies behind it', () => {
    const areas = [
      { x: 16, y: 12, box: null },
      { x: 32, y: 24, box: null, lift: ISO_LEVEL_PX, lit: false },
    ];
    const mask = flashMask(areas, 0, 0, 64, 48);
    // The ground's diamond is lit but where the block before it in painter's order stands over it.
    expect(mask[12 * 64 + 16]).toBe(1);
    expect(mask[(24 - ISO_LEVEL_PX) * 64 + 32]).toBe(0);
    expect(mask[14 * 64 + 24]).toBe(0);
    // The other way round the block is behind, and the ground lit over it.
    const again = flashMask([areas[1] as (typeof areas)[number], areas[0] as (typeof areas)[number]], 0, 0, 64, 48);
    expect(again[14 * 64 + 24]).toBe(1);
  });
});
