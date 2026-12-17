/**
 * T-1283: a fire's light falls smoothly over the floors round it, not in hard tile steps (23 §
 * Graphical mode › The cut, the graphical map's light). A lit floor is drawn unwarmed and its light
 * laid over it as a shaded diamond: at each of its corners the mean of the light of the four tiles
 * round it (walls and the map's edge left out), blended across the diamond between them. Two floors
 * side by side share the light of their shared corners, so the wash runs on over their edge with no
 * step. The canvas backend draws a shaded diamond pixel for pixel as the raster backend does.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_FIRE_LIGHT_ADD, ISO_FIRE_LIGHT_COLOR, ISO_FIRE_LIGHT_PARTS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend } from '@render/iso/backend-canvas';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { type DiamondOp, type DrawList, inDiamond, SHADE_STEPS, shadeAlpha, shadeOf, type SpriteOp } from '@render/iso/draw-list';
import { floorCorners } from '@render/iso/fire-light';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { Raster } from '@render/sprites/raster';
import { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 32;
const Z = 2;

/** A hall on level 2 under rock: granite floors, walls round it and down x = 22; a fire burning at (12, 16). */
function hall(): { world: World; map: Map3D; build(turn?: 0 | 1 | 2 | 3): { list: DrawList; camera: IsoCamera } } {
  const granite = registry.table('materials').index('granite');
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 4; y < W - 4; y += 1) for (let x = 4; x < W - 4; x += 1) if (x !== 22) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  const world = new World({ seed: 't1283', registry, map, startTick: 0 });
  world.init();
  const burning = new Set<TileIndex>([map.index(12, 16, Z)]);
  world.readers.register('05', { isBurning: (i: TileIndex) => burning.has(i), burningTiles: () => [...burning], temperatureAt: () => 10 });
  return {
    world,
    map,
    build: (turn = 0) => {
      const camera = new IsoCamera(world.readers.map);
      camera.resize(1200, 900);
      camera.turn = turn;
      camera.centreOn(14, 16, Z);
      return { list: new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }), camera };
    },
  };
}

/** The level's shaded diamonds (the floors' light), by their place `x,y`. */
function lights(list: DrawList): Map<string, DiamondOp> {
  const out = new Map<string, DiamondOp>();
  for (const level of list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'diamond' && op.shade !== undefined) out.set(`${op.x},${op.y}`, op);
  }
  return out;
}

/** The anchor of a tile's floor on level `Z`. */
function placeOf(camera: IsoCamera, x: number, y: number): { sx: number; sy: number } {
  const p = camera.projection;
  const { u, v } = p.viewOf(x, y);
  return p.projectView(u + 0.5, v + 0.5, Z);
}

describe('T-1283 a fire\'s light falls smoothly over the floors round it', () => {
  it('a corner is the mean of the four tiles round it, walls and the map\'s edge left out', () => {
    const map = { w: 4, h: 3, kindAt: (i: number) => (i % 4 === 3 ? TileKind.Wall : TileKind.Floor) };
    // Parts by tile, y * w + x; x = 3 is a wall (its 4 left out).
    const level = Uint8Array.from([8, 4, 0, 4, 6, 2, 0, 4, 0, 0, 0, 4]);
    const out = [0, 0, 0, 0];
    expect(floorCorners(map, level, 1, 1, 0, 0, out)).toBe(true);
    // Top: tiles (0,0) (1,0) (0,1) (1,1); right: (1,0) (2,0) (1,1) (2,1); bottom: (1,1) (2,1) (1,2) (2,2); left: (0,1) (1,1) (0,2) (1,2).
    expect(out).toEqual([(8 + 4 + 6 + 2) / 4, (4 + 0 + 2 + 0) / 4, (2 + 0 + 0 + 0) / 4, (6 + 2 + 0 + 0) / 4]);
    // Beside the wall: (2, 1)'s right corner has only (2, 0) and (2, 1), both dark.
    expect(floorCorners(map, level, 2, 1, 0, 0, out)).toBe(true);
    expect(out[1]).toBe(0);
    // At the map's corner: (0, 0)'s top corner is its own light alone.
    floorCorners(map, level, 0, 0, 0, 0, out);
    expect(out[0]).toBe(8);
    // Nothing lit round it: false.
    const dark = new Uint8Array(12);
    expect(floorCorners(map, dark, 1, 1, 0, 0, out)).toBe(false);
  });

  it('a shaded diamond is its corners\' light at its corners and their mean in its middle', () => {
    const shade = shadeOf(1, 0.5, 0, 0.25);
    if (shade === null) throw new Error('no shade');
    expect(shadeOf(0, 0, 0, 0)).toBeNull();
    expect(shadeOf(0.5, 0.5, 0.5, 0.5)).toBe(shadeOf(0.5, 0.5, 0.5, 0.5));
    const op = { x: 16, y: 12, w: 32, h: 24, alpha: 1 };
    expect(shadeAlpha(15, 0, op, shade)).toBeGreaterThan(0.9);
    expect(shadeAlpha(31, 11, op, shade)).toBeCloseTo(0.5, 1);
    expect(shadeAlpha(15, 23, op, shade)).toBeLessThan(0.1);
    expect(shadeAlpha(0, 11, op, shade)).toBeCloseTo(0.25, 1);
    expect(shadeAlpha(15, 11, op, shade)).toBeCloseTo((1 + 0.5 + 0 + 0.25) / 4, 1);
  });

  it('lays the light over the lit floors only, the floor itself drawn unwarmed', () => {
    const h = hall();
    const { list, camera } = h.build();
    const lit = lights(list);
    expect(lit.size).toBeGreaterThan(0);
    // The burning tile's floor, and the floor sprite under it with no warmth of its own.
    const p = placeOf(camera, 12, 16);
    const own = lit.get(`${p.sx},${p.sy}`);
    expect(own?.color).toBe(ISO_FIRE_LIGHT_COLOR);
    expect(own?.alpha).toBe(ISO_FIRE_LIGHT_ADD);
    // Far from it, and behind the wall at x = 22: none.
    for (const [x, y] of [[26, 16], [6, 6]] as const) {
      const q = placeOf(camera, x, y);
      expect(lit.has(`${q.sx},${q.sy}`), `${x},${y}`).toBe(false);
    }
    // The floor sprites at a lit tile and a dark one of the same granite: tinted alike (the light is laid over, not in the tint).
    const floorTint = (x: number, y: number): number | null => {
      const q = placeOf(camera, x, y);
      for (const level of list.levels) {
        if (level.z !== Z) continue;
        for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === q.sx && op.y === q.sy) return (op as SpriteOp).tint;
      }
      return null;
    };
    expect(floorTint(13, 16)).toBe(floorTint(6, 6));
  });

  for (const turn of [0, 1] as const) {
    it(`shares each edge's corners with the floor beside it, so the wash has no step (turn ${turn})`, () => {
      const { list, camera } = hall().build(turn);
      const lit = lights(list);
      const p = camera.projection;
      let shared = 0;
      for (let y = 5; y < W - 5; y += 1) {
        for (let x = 5; x < 21; x += 1) {
          const a = placeOf(camera, x, y);
          const opA = lit.get(`${a.sx},${a.sy}`);
          if (opA === undefined) continue;
          const { u, v } = p.viewOf(x, y);
          // The floor one step along u in the view: A's right corner is its top, A's bottom its left.
          const b = p.projectView(u + 1.5, v + 0.5, Z);
          const opB = lit.get(`${b.sx},${b.sy}`);
          if (opB?.shade === undefined || opA.shade === undefined) continue;
          expect(opA.shade[1]).toBe(opB.shade[0]);
          expect(opA.shade[2]).toBe(opB.shade[3]);
          shared += 1;
        }
      }
      expect(shared).toBeGreaterThan(20);
    });
  }

  it('changes the overlay by less than a part\'s step between neighbouring pixels across the pool', () => {
    const { list } = hall().build();
    // The overlay's opacity at each world px of the level, from the shaded diamonds.
    const alpha = new Map<string, number>();
    for (const op of lights(list).values()) {
      const shade = op.shade;
      if (shade === undefined) continue;
      for (let wy = Math.floor(op.y - op.h / 2); wy <= op.y + op.h / 2; wy += 1) {
        for (let wx = Math.floor(op.x - op.w / 2); wx <= op.x + op.w / 2; wx += 1) if (inDiamond(wx, wy, op.x, op.y, op.w, op.h)) alpha.set(`${wx},${wy}`, shadeAlpha(wx, wy, op, shade));
      }
    }
    let worst = 0;
    let pairs = 0;
    for (const [k, a] of alpha) {
      const [x, y] = k.split(',').map(Number) as [number, number];
      for (const n of [`${x + 1},${y}`, `${x},${y + 1}`]) {
        const b = alpha.get(n);
        if (b === undefined) continue;
        worst = Math.max(worst, Math.abs(a - b));
        pairs += 1;
      }
    }
    expect(pairs).toBeGreaterThan(1000);
    // A tile's step in the old tile-by-tile warmth was a part: ISO_FIRE_LIGHT_ADD / ISO_FIRE_LIGHT_PARTS.
    expect(worst).toBeLessThan(ISO_FIRE_LIGHT_ADD / ISO_FIRE_LIGHT_PARTS / 2);
  });

  it('draws a shaded diamond pixel for pixel alike on a canvas and in a raster', () => {
    const shade = shadeOf(1, 0.5, 0.125, 0.75);
    if (shade === null) throw new Error('no shade');
    expect(shade.every((s) => Math.round(s * SHADE_STEPS) === s * SHADE_STEPS)).toBe(true);
    const op: DiamondOp = { kind: 'diamond', x: 24, y: 18, w: 32, h: 24, color: ISO_FIRE_LIGHT_COLOR, alpha: ISO_FIRE_LIGHT_ADD, fill: true, shade };
    for (const zoom of [1, 2]) {
      const list: DrawList = { viewW: 48 * zoom, viewH: 36 * zoom, originX: 0, originY: 0, zoom, background: 0x202020, levels: [{ z: 0, layers: [{ key: 'k', version: 0, ops: [op], bounds: { x0: 8, y0: 6, x1: 41, y1: 31 } }], moving: [] }], top: [] };
      const raster = new RasterBackend(atlas).draw(list, new Raster(list.viewW, list.viewH));
      const canvas = new PixelCanvas(list.viewW, list.viewH);
      new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false }).draw(canvas.getContext('2d'), list, 0, 0);
      let differ = 0;
      for (let k = 0; k < list.viewW * list.viewH * 4; k += 4) {
        for (let c = 0; c < 3; c += 1) if (Math.abs((raster.data[k + c] as number) - (canvas.data[k + c] as number)) > 2) differ += 1;
      }
      expect(differ, `zoom ${zoom}`).toBe(0);
    }
  });
});
