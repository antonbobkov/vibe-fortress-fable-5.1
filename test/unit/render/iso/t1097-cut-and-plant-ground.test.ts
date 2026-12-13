/**
 * T-1097, T-1099: first-impression polish of a new fortress's ground (23 § Graphical mode › The cut,
 * Terrain pictures). The cut of a soil hill whose tiles mix loam, peat, silt and sand is one tone,
 * since it leans `CUT_TINT` toward its material class's tone and not each tile's own colour; an ore
 * vein still leans `CUT_TINT_VEIN` toward its own. A tree, shrub or boulder on a meadow stands on
 * the meadow's grass with a small patch of bare ground at its foot, not on a bare diamond; one on
 * bare ground, or with too little grass beside it, keeps its bare ground.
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
import { ISO_PLANT_GRASS_SIDES, ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { CUT_COLOR, CUT_TINT, CUT_TINT_VEIN, mix } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { SurfaceVariety } from '@render/surface';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const materials = registry.table<{ id: string; class?: string; color: string }>('materials');
const mat = (id: string): number => materials.index(id);
const colourOf = (id: string): Rgb => palette.color(materials.byId(id)?.color ?? '');

const Z = 2;
const BIOME = 'temperate_grassland';

/** Every frame of the keys the tests read, by its id: `<key> <anim>`. */
const NAME_OF_FRAME = new Map<number, string>();
for (const key of ['tile:cut/section', 'tile:cut/section/soil', 'tile:cut/section/sand', 'tile:cut/section/ore', 'tile:cut/marks/ore', 'tile:floor/grass', 'tile:floor/snow', 'tile:floor/rough/soil', 'tile:floor/rough', 'tile:floor/foot', 'tile:flowers/small', 'tile:boulder/rough']) {
  const s = atlas.resolve(key);
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) {
    for (let k = 0; k < n; k += 1) {
      const id = atlas.frame(s, anim, k * 125, 0).id;
      if (!NAME_OF_FRAME.has(id)) NAME_OF_FRAME.set(id, `${key} ${anim}`);
    }
  }
}
const nameOf = (op: SpriteOp): string => NAME_OF_FRAME.get(op.frame.id) ?? `frame ${op.frame.id}`;

const red = (c: Rgb): number => (c >> 16) & 255;
const green = (c: Rgb): number => (c >> 8) & 255;
const blue = (c: Rgb): number => c & 255;
const dist = (a: Rgb, b: Rgb): number => Math.max(Math.abs(red(a) - red(b)), Math.abs(green(a) - green(b)), Math.abs(blue(a) - blue(b)));

function build(world: World, w: number, h: number): { list: DrawList; camera: IsoCamera } {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(1200, 800);
  camera.centreOn(w / 2, h / 2, Z);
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

describe('T-1097 a soil hill\'s cut is one tone, not a quilt', () => {
  const W = 12;
  /** Rock everywhere, discovered; on level 2 a room (x 1…10, y 4…6) under rock; the row y 2 of level 2 a run of soils, then granite, hematite and granite. */
  const ROW = ['loam', 'peat', 'silt', 'loam', 'sand', 'peat', 'granite', 'hematite', 'granite'];
  function hill(): World {
    const map = new Map3D(W, 8, 4);
    const granite = mat('granite');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    const at = (x: number, y: number): number => map.index(x, y, Z);
    for (let y = 4; y <= 6; y += 1) for (let x = 1; x <= 10; x += 1) map.setKind(at(x, y), TileKind.Floor, granite);
    ROW.forEach((id, k) => map.setKind(at(1 + k, 2), TileKind.Wall, mat(id)));
    const world = new World({ seed: 't1097', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    world.init();
    return world;
  }
  const world = hill();
  const b = build(world, W, 8);
  const cut = (x: number): SpriteOp => opsAt(b, x, 2).find((op) => nameOf(op).startsWith('tile:cut/section')) as SpriteOp;

  it('draws neighbouring cut tiles of different soils within a small step of each other', () => {
    // The soils' own colours are far apart: the old lean toward each made a quilt of greys.
    expect(dist(colourOf('peat'), colourOf('silt'))).toBeGreaterThan(80);
    for (let k = 0; k < 5; k += 1) {
      const a = cut(1 + k).tint as Rgb;
      const n = cut(2 + k).tint as Rgb;
      expect(dist(a, n), `${ROW[k]} beside ${ROW[k + 1]}`).toBeLessThanOrEqual(6);
    }
  });

  it('leans each class toward its tone: the mean of its materials\' colours', () => {
    const tone = (cls: string): Rgb => {
      const cs = materials.ids().filter((id) => materials.byId(id)?.class === cls).map(colourOf);
      const avg = (f: (c: Rgb) => number): number => Math.round(cs.reduce((s, c) => s + f(c), 0) / cs.length);
      return (avg(red) << 16) | (avg(green) << 8) | avg(blue);
    };
    expect(cut(1).tint).toBe(shade(mix(CUT_COLOR, tone('soil'), CUT_TINT)));
    expect(cut(7).tint).toBe(shade(mix(CUT_COLOR, tone('stone'), CUT_TINT)));
    // Each class keeps its own hatching: sand its finer stipple, loam the soil's.
    expect(nameOf(cut(5))).toMatch(/^tile:cut\/section\/sand /);
    expect(nameOf(cut(1))).toMatch(/^tile:cut\/section\/soil /);
  });

  it('still draws an ore vein apart from the stone round it, by its vein tint and marks', () => {
    const vein = opsAt(b, 8, 2).filter((op) => nameOf(op).startsWith('tile:cut/'));
    expect(vein.map(nameOf)).toEqual([expect.stringMatching(/^tile:cut\/section\/ore /), expect.stringMatching(/^tile:cut\/marks\/ore /)]);
    expect(vein[0]?.tint).toBe(shade(mix(CUT_COLOR, colourOf('hematite'), CUT_TINT_VEIN)));
    expect(dist(vein[0]?.tint as Rgb, cut(7).tint as Rgb)).toBeGreaterThan(20);
  });
});

describe('T-1099 a tree on a meadow stands on its grass, not on a bare diamond', () => {
  const W = 24;
  const surface = new SurfaceVariety(registry, palette);
  surface.setBiome(BIOME);
  const base = palette.color('grass_green');

  /** An outdoor meadow on level 2 (loam floors with grass, loam below, open air above) at noon in spring; `setup` changes tiles first. */
  function meadow(setup: (map: Map3D, at: (x: number, y: number) => number) => void): World {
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
        for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
        for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
      }
    }
    setup(map, at);
    // A plant's or boulder's tile carries no grass of its own (07 clears it when a plant takes the tile).
    for (let i = 0; i < map.tileCount; i += 1) {
      const k = map.kind[i];
      if (k === TileKind.Tree || k === TileKind.Sapling || k === TileKind.Shrub || k === TileKind.Boulder) map.setFlag(i, TileFlag.Grass, false);
    }
    const world = new World({ seed: 't1099', registry, map, startTick: START_HOUR * TICKS_PER_HOUR + 6 * TICKS_PER_HOUR });
    world.init();
    world.readers.register('03', { spec: () => ({ biome: BIOME }), charges: () => [] });
    return world;
  }

  /** The drawn pixels of a frame. */
  const drawnPx = (op: SpriteOp): number => {
    const r = atlas.pixels(op.frame);
    let n = 0;
    for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0) n += 1;
    return n;
  };

  it('draws a tree, a shrub and a boulder in a meadow on its grass tone, with a small foot patch of bare soil', () => {
    const world = meadow((map, at) => {
      map.setKind(at(6, 6), TileKind.Tree, mat('oak'));
      map.setKind(at(12, 6), TileKind.Shrub, mat('bramble'));
      map.setKind(at(18, 6), TileKind.Boulder, mat('granite'));
    });
    const b = build(world, W, W);
    for (const x of [6, 12, 18]) {
      const ops = opsAt(b, x, 6);
      const names = ops.map(nameOf);
      expect(names[0], `x ${x}`).toMatch(/^tile:floor\/grass /);
      expect(ops[0]?.tint).toBe(surface.grassTone(base, x, 6));
      expect(names[1], `x ${x}`).toMatch(/^tile:floor\/foot /);
      // No flowers under a plant.
      expect(names.some((n) => n.startsWith('tile:flowers/small'))).toBe(false);
      // Grass on at least three quarters of the tile's ground: the foot is a small patch.
      const foot = drawnPx(ops[1] as SpriteOp);
      const ground = drawnPx(ops[0] as SpriteOp);
      expect(foot).toBeGreaterThan(ground * 0.04);
      expect(foot).toBeLessThan(ground * 0.25);
    }
    // The foot is the bare soil's colour, a brown, not green.
    const foot = opsAt(b, 6, 6)[1]?.tint as Rgb;
    expect(red(foot)).toBeGreaterThan(green(foot));
  });

  it('keeps the bare ground of a tree with fewer than ISO_PLANT_GRASS_SIDES grass sides, or on bare soil', () => {
    expect(ISO_PLANT_GRASS_SIDES).toBe(2);
    const world = meadow((map, at) => {
      // A tree in a bare patch (x 2…6, y 2…6).
      for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) map.setFlag(at(x, y), TileFlag.Grass, false);
      map.setKind(at(4, 4), TileKind.Tree, mat('oak'));
      // A tree on the patch's corner: grass on one side only (x 7, y 6 has its +x side grassed; +y too).
      map.setKind(at(6, 6), TileKind.Tree, mat('oak'));
      map.setKind(at(5, 6), TileKind.Tree, mat('oak'));
      // A tree at a meadow's corner with grass on two sides.
      map.setKind(at(14, 14), TileKind.Tree, mat('oak'));
      map.setFlag(at(13, 14), TileFlag.Grass, false);
      map.setFlag(at(14, 13), TileFlag.Grass, false);
    });
    const b = build(world, W, W);
    expect(opsAt(b, 4, 4).map(nameOf)[0]).toMatch(/^tile:floor\/rough\/soil /);
    expect(opsAt(b, 4, 4).map(nameOf).some((n) => n.startsWith('tile:floor/foot'))).toBe(false);
    // (5, 6): its sides are (4, 6) bare, (6, 6) a tree, (5, 5) bare, (5, 7) grass: one side.
    expect(opsAt(b, 5, 6).map(nameOf)[0]).toMatch(/^tile:floor\/rough\/soil /);
    // (6, 6): (7, 6) and (6, 7) grass: two sides.
    expect(opsAt(b, 6, 6).map(nameOf)[0]).toMatch(/^tile:floor\/grass /);
    expect(opsAt(b, 14, 14).map(nameOf)[0]).toMatch(/^tile:floor\/grass /);
  });

  it('draws a tree on a snowed meadow on snow, with no foot patch', () => {
    const world = meadow((map, at) => {
      for (let y = 0; y < W; y += 1) for (let x = 0; x < W; x += 1) map.setFlag(at(x, y), TileFlag.Snow, true);
      map.setKind(at(8, 8), TileKind.Tree, mat('oak'));
      map.setFlag(at(8, 8), TileFlag.Snow, true);
    });
    const names = opsAt(build(world, W, W), 8, 8).map(nameOf);
    expect(names[0]).toMatch(/^tile:floor\/snow /);
    expect(names.some((n) => n.startsWith('tile:floor/foot'))).toBe(false);
  });

  it('leaves an indoor plant on its bare ground', () => {
    const world = meadow((map, at) => {
      map.setKind(at(8, 8), TileKind.Shrub, mat('bramble'));
      for (const [x, y] of [[8, 8], [7, 8], [9, 8], [8, 7], [8, 9]] as const) for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, false);
    });
    expect(opsAt(build(world, W, W), 8, 8).map(nameOf)[0]).toMatch(/^tile:floor\/rough\/soil /);
  });
});
