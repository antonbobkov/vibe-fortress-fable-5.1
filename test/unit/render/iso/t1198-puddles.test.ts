/**
 * T-1198: the rain's pools read as water, not as dirt or blood (23 § Graphical mode › Terrain
 * pictures). A wet grass tile in `ISO_PUDDLE_ONE_IN` and a mud tile in `ISO_MUD_PUDDLE_ONE_IN` show
 * one uneven pool in the water ramp's shallowest colour (`water_1`), its far edge darker and a
 * one-pixel glint at full light; the mud picture has no dark puddles of its own.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_MUD_PUDDLE_ONE_IN, ISO_PUDDLE_ONE_IN } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const loam = registry.table('materials').index('loam');

const W = 48;
const Z = 2;

/** Every frame of the keys the tests read, by its id: `<key> <anim>`. */
const NAME_OF_FRAME = new Map<number, string>();
for (const key of ['tile:floor/grass', 'tile:floor/mud', 'tile:floor/puddles', 'tile:floor/rough/soil', 'tile:flowers/small']) {
  const s = atlas.resolve(key);
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) {
    for (let k = 0; k < n; k += 1) {
      const id = atlas.frame(s, anim, k * 125, 0).id;
      if (!NAME_OF_FRAME.has(id)) NAME_OF_FRAME.set(id, key);
    }
  }
}
const nameOf = (op: SpriteOp): string => NAME_OF_FRAME.get(op.frame.id) ?? `frame ${op.frame.id}`;

/**
 * An outdoor loam field on level 2 at noon, every floor under mud: grass on rows below 24 (wet
 * grass), bare soil from row 24 (mud).
 */
function field(): { list: DrawList; camera: IsoCamera } {
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = map.index(x, y, Z);
      map.setKind(i, TileKind.Floor, loam);
      map.setFlag(i, TileFlag.Grass, y < W / 2);
      map.setFlag(i, TileFlag.Mud, true);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1198', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: 'temperate_grassland' }), charges: () => [] });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(4000, 3000);
  camera.centreOn(W / 2, W / 2, Z);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  return { list, camera };
}

/** The static sprite ops anchored at a tile's top centre on level 2, by name. */
function namesAt(b: { list: DrawList; camera: IsoCamera }, x: number, y: number): SpriteOp[] {
  const p = b.camera.projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  const out: SpriteOp[] = [];
  for (const level of b.list.levels) {
    if (level.z !== Z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === c.sx && op.y === c.sy) out.push(op);
  }
  return out;
}

const red = (c: Rgb): number => (c >> 16) & 255;
const blue = (c: Rgb): number => c & 255;

describe('T-1198 the rain\'s pools are water', () => {
  const b = field();
  const pools = (y0: number, y1: number): SpriteOp[] => {
    const out: SpriteOp[] = [];
    for (let y = y0; y < y1; y += 1) for (let x = 2; x < W - 2; x += 1) for (const op of namesAt(b, x, y)) if (nameOf(op) === 'tile:floor/puddles') out.push(op);
    return out;
  };
  const grass = pools(2, W / 2 - 2);
  const mud = pools(W / 2 + 2, W - 2);
  const tiles = (W / 2 - 4) * (W - 4);

  it('draws a pool in the water ramp\'s shallowest colour, blue and not the mud\'s brown', () => {
    const water = palette.color('water_1');
    expect(grass.length).toBeGreaterThan(0);
    for (const op of [...grass, ...mud]) {
      expect(op.tint).toBe(water);
      expect(blue(op.tint as Rgb)).toBeGreaterThan(red(op.tint as Rgb) + 64);
    }
  });

  it('shows a pool on about one wet grass tile in ISO_PUDDLE_ONE_IN and one mud tile in ISO_MUD_PUDDLE_ONE_IN', () => {
    expect(grass.length).toBeGreaterThan(tiles / ISO_PUDDLE_ONE_IN / 2);
    expect(grass.length).toBeLessThan((tiles / ISO_PUDDLE_ONE_IN) * 1.5);
    expect(mud.length).toBeGreaterThan(tiles / ISO_MUD_PUDDLE_ONE_IN / 2);
    expect(mud.length).toBeLessThan((tiles / ISO_MUD_PUDDLE_ONE_IN) * 1.5);
  });

  it('draws one pool a tile, with a darker far edge and a glint at full light', () => {
    const s = atlas.resolve('tile:floor/puddles');
    for (let k = 0; k < (SPRITES.get('tile:floor/puddles')?.frames['idle'] ?? 0); k += 1) {
      const r = atlas.pixels(atlas.frame(s, 'idle', k * 125, 0));
      const levels = new Map<number, number>();
      let top = Infinity;
      let topLevel = -1;
      for (let y = 0; y < r.height; y += 1) {
        for (let x = 0; x < r.width; x += 1) {
          if (r.alphaAt(x, y) === 0) continue;
          const c = r.get(x, y).c & 255;
          levels.set(c, (levels.get(c) ?? 0) + 1);
          if (y < top) {
            top = y;
            topLevel = c;
          }
        }
      }
      const shades = [...levels.keys()].sort((p, q) => p - q);
      // Three shades: the far edge darkest (its topmost pixel), the body, the glint at full light.
      expect(shades.length, `frame ${k}`).toBe(3);
      expect(topLevel, `frame ${k}`).toBe(shades[0]);
      expect(shades[2], `frame ${k}`).toBe(255);
      expect(levels.get(shades[1] as number) as number, `frame ${k}`).toBeGreaterThan(levels.get(255) as number);
    }
  });

  it('draws the mud picture with no dark puddles of its own', () => {
    // The old mud art drew puddles at 0.44 and 0.58 and glints at 1; the ridged earth alone stays within 0.6 … 1.
    const s = atlas.resolve('tile:floor/mud');
    for (let k = 0; k < (SPRITES.get('tile:floor/mud')?.frames['idle'] ?? 0); k += 1) {
      const r = atlas.pixels(atlas.frame(s, 'idle', k * 125, 0));
      let dark = 0;
      for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0 && (r.get(x, y).c & 255) < 0.59 * 255) dark += 1;
      expect(dark, `frame ${k}`).toBe(0);
    }
  });
});
