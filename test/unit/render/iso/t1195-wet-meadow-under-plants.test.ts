/**
 * T-1195: after rain a plant on a meadow stands on wet grass, not on a dry diamond (23 § Graphical
 * mode › Terrain). 06 lays mud on outdoor soil floors alone, so a tree's, shrub's or boulder's tile
 * has none of its own; its meadow grass is drawn wet when `ISO_PLANT_GRASS_SIDES` of its four side
 * neighbours are wet grass (outdoor grass under mud), with no puddles; dry otherwise.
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
import { ISO_PLANT_GRASS_SIDES, ISO_WET_GRASS_DARK } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { mix } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { SurfaceVariety } from '@render/surface';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const mat = (id: string): number => registry.table('materials').index(id);

const Z = 2;
const W = 24;
const BIOME = 'temperate_grassland';

const NAME_OF_FRAME = new Map<number, string>();
for (const key of ['tile:floor/grass', 'tile:floor/mud', 'tile:floor/puddles', 'tile:floor/foot', 'tile:floor/rough/soil', 'tile:flowers/small']) {
  const s = atlas.resolve(key);
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) {
    for (let k = 0; k < n; k += 1) {
      const id = atlas.frame(s, anim, k * 125, 0).id;
      if (!NAME_OF_FRAME.has(id)) NAME_OF_FRAME.set(id, `${key} ${anim}`);
    }
  }
}
const nameOf = (op: SpriteOp): string => NAME_OF_FRAME.get(op.frame.id) ?? `frame ${op.frame.id}`;

/** An outdoor meadow on level 2 (loam floors with grass, open air above) at noon in spring; `muddy` says which floors hold mud; trees at `trees`. */
function meadow(trees: readonly (readonly [number, number])[], muddy: (x: number, y: number) => boolean): World {
  const map = new Map3D(W, W, 5);
  const loam = mat('loam');
  const at = (x: number, y: number): number => map.index(x, y, Z);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      map.setKind(at(x, y), TileKind.Floor, loam);
      map.setFlag(at(x, y), TileFlag.Grass, true);
      if (muddy(x, y)) map.setFlag(at(x, y), TileFlag.Mud, true);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  // A plant's tile is not a floor: no grass and no mud of its own (06 lays mud on floors alone).
  for (const [x, y] of trees) {
    map.setKind(at(x, y), TileKind.Tree, mat('oak'));
    map.setFlag(at(x, y), TileFlag.Grass, false);
    map.setFlag(at(x, y), TileFlag.Mud, false);
  }
  const world = new World({ seed: 't1195', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
  world.init();
  world.readers.register('03', { spec: () => ({ biome: BIOME }), charges: () => [] });
  return world;
}

function build(world: World): { list: DrawList; camera: IsoCamera } {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(1200, 800);
  camera.centreOn(W / 2, W / 2, Z);
  return { list: new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 }), camera };
}

/** The static sprite ops anchored at a tile's top centre on level `Z`, in order. */
function opsAt(b: { list: DrawList; camera: IsoCamera }, x: number, y: number): SpriteOp[] {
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

describe('T-1195 a plant in a wet meadow stands on wet grass', () => {
  const surface = new SurfaceVariety(registry, palette);
  surface.setBiome(BIOME);
  const base = palette.color('grass_green');
  const wet = (x: number, y: number): number => mix(surface.grassTone(base, x, y), 0x000000, ISO_WET_GRASS_DARK);
  const TREES = [
    [6, 6],
    [12, 6],
    [18, 6],
    [6, 14],
  ] as const;

  it('draws the grass of a tree whose four sides are wet grass in the wet tone, with no puddles', () => {
    const b = build(meadow(TREES, () => true));
    for (const [x, y] of TREES) {
      const ops = opsAt(b, x, y);
      expect(nameOf(ops[0] as SpriteOp), `${x},${y}`).toMatch(/^tile:floor\/grass /);
      expect(ops[0]?.tint, `${x},${y}`).toBe(wet(x, y));
      expect(ops.map(nameOf).some((n) => n.startsWith('tile:floor/puddles') || n.startsWith('tile:floor/mud')), `${x},${y}`).toBe(false);
      expect(nameOf(ops[1] as SpriteOp)).toMatch(/^tile:floor\/foot /);
    }
  });

  it('keeps the dry tone with dry sides, and with fewer than ISO_PLANT_GRASS_SIDES wet sides', () => {
    expect(ISO_PLANT_GRASS_SIDES).toBe(2);
    // Dry everywhere; then wet only at (7, 14): one wet side of the tree at (6, 14).
    const dry = build(meadow(TREES, () => false));
    for (const [x, y] of TREES) expect(opsAt(dry, x, y)[0]?.tint, `${x},${y}`).toBe(surface.grassTone(base, x, y));
    const one = build(meadow(TREES, (x, y) => x === 7 && y === 14));
    expect(opsAt(one, 6, 14)[0]?.tint).toBe(surface.grassTone(base, 6, 14));
    // Two wet sides make it wet.
    const two = build(meadow(TREES, (x, y) => (x === 7 && y === 14) || (x === 6 && y === 15)));
    expect(opsAt(two, 6, 14)[0]?.tint).toBe(wet(6, 14));
  });

  it('still puddles the wet floors round it', () => {
    const b = build(meadow(TREES, () => true));
    let puddles = 0;
    for (let y = 1; y < W - 1; y += 1) for (let x = 1; x < W - 1; x += 1) if (opsAt(b, x, y).some((op) => nameOf(op).startsWith('tile:floor/puddles'))) puddles += 1;
    expect(puddles).toBeGreaterThan(0);
  });
});
