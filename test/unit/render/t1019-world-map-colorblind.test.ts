/**
 * T-1019: the world map's pictures under the colorblind palette (24 § Accessibility and comfort; §
 * Graphical interface › Screens outside the fortress). A biome whose colour row has a colorblind
 * colour has its ground recoloured with it, its most common colour that colour; a biome whose row
 * keeps its colour keeps its picture; a switch of the palette repaints the map.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette, type Rgb } from '@render/palette';
import '@render/sprites/art/world';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';
import { SpriteRegistry, SPRITES } from '@render/sprites/registry';
import { groundColours, regionPicture, WorldMapPicture, type RegionPicture } from '@render/world-map';
import { generate } from '@systems/worldgen';
import { registry } from '../ui/ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from '../ui/graphical/raster-canvas';

const plain = new Palette(registry);

function worldAtlas(): SpriteAtlas {
  const sprites = new SpriteRegistry();
  for (const def of SPRITES.all()) if (def.key.startsWith('world:')) sprites.define(def);
  const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
  return SpriteAtlas.build(registry, plain, null, { masks, sprites });
}

const atlas = worldAtlas();
const grounds = groundColours(registry);
const ground = (biome: string): RegionPicture => ({ ground: `world:${biome}`, mirrored: false, river: [], lake: false, standing: null });

function dominant(r: Raster): Rgb {
  const counts = new Map<Rgb, number>();
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) counts.set(r.get(x, y).c, (counts.get(r.get(x, y).c) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] as Rgb;
}

describe('T-1019 the world map under the colorblind palette', () => {
  it('a temperate grassland\'s picture changes, its most common colour the row\'s colorblind colour', () => {
    const colorblind = new Palette(registry, { colorblind: true });
    expect(grounds.get('temperate_grassland')?.row).toBe('grass_green');
    const before = new WorldMapPicture(plain, grounds).regionRaster(atlas, ground('temperate_grassland'), 16, false);
    const after = new WorldMapPicture(colorblind, grounds).regionRaster(atlas, ground('temperate_grassland'), 16, false);
    expect(after.data).not.toEqual(before.data);
    expect(dominant(after)).toBe(colorblind.color('grass_green'));
    expect(dominant(before)).not.toBe(colorblind.color('grass_green'));
  });

  it('a biome whose row has no colorblind colour keeps its picture', () => {
    const colorblind = new Palette(registry, { colorblind: true });
    for (const biome of ['temperate_forest', 'desert', 'ocean']) {
      const a = new WorldMapPicture(plain, grounds).regionRaster(atlas, ground(biome), 16, false);
      const b = new WorldMapPicture(colorblind, grounds).regionRaster(atlas, ground(biome), 16, false);
      expect(b.data, biome).toEqual(a.data);
    }
  });

  it('a switch of the palette repaints the map', () => {
    const world = generate('t1019-unit', WORLD_SIZE_SMALL, registry);
    const id = world.regions.find((r) => r.biome === 'temperate_grassland' && r.river === null && !r.lake && !Object.values(world.civHomes).includes(r.id))?.id;
    expect(id).toBeDefined();
    const palette = new Palette(registry);
    const masks = fontMasks(registry);
    const canvas = new RasterCanvas(16, 16, masks);
    const picture = new WorldMapPicture(palette, grounds);
    const target = { ctx: canvas.ctx, cellPx: 16, sprites: () => atlas, createCanvas: rasterCanvasFactory(masks) };
    const frame = { world, rect: { col: 0, row: 0, cols: 1, rows: 1 }, regionAt: () => id as number, cursor: null };
    expect(regionPicture(world, id as number)?.ground).toBe('world:temperate_grassland');
    picture.paint(target, frame);
    const was = canvas.pixel(8, 8);
    palette.setColorblind(true);
    picture.paint(target, frame);
    const now = picture.regionRaster(atlas, regionPicture(world, id as number) as RegionPicture, 16, false);
    expect(canvas.pixel(8, 8)).toBe(now.get(8, 8).c);
    expect(canvas.pixel(8, 8)).not.toBe(was);
  });
});
