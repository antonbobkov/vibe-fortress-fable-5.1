/**
 * T-1184: where a hill rises two levels over the view's level, its cut has no black pit (23 §
 * Graphical mode › The cut). An undiscovered block of the view's level whose tile straight above is
 * a discovered block is drawn as the cut, in the material of that block above; the rule reads only
 * the tile above, so an undiscovered cave and undiscovered ore under it look alike, and an
 * undiscovered block with nothing discovered above it stays black.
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
import { fontGlyphMasks } from '@render/font-masks';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { IsoCamera } from '@render/iso/camera';
import { CUT_SECTION, CUT_TOP, CUT_UNDER_SEEN, CUT_UNDISCOVERED, IsoCut } from '@render/iso/cut';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { CUT_COLOR, CUT_TINT, mix } from '@render/sprites/raster';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 12;
const H = 8;
const D = 6;
/** The view's level: the wagon's, at the hill's foot. */
const Z = 2;
const Y = 4;
const materials = registry.table<{ id: string; color: string; class?: string }>('materials');
const mat = (id: string): number => materials.index(id);
const colourOf = (id: string): number => palette.color(materials.byId(id)?.color ?? '');
function classTone(cls: string): number {
  const cs = materials.ids().filter((id) => materials.byId(id)?.class === cls).map(colourOf);
  const avg = (s: number): number => Math.round(cs.reduce((t, c) => t + ((c >> s) & 255), 0) / cs.length);
  return (avg(16) << 16) | (avg(8) << 8) | avg(0);
}

const KEYS = ['tile:cut/section', 'tile:undiscovered/rough'];
const KEY_OF_FRAME = new Map<number, string>();
for (const key of KEYS) {
  const s = atlas.resolve(key);
  for (const anim of Object.keys(s.def?.frames ?? { idle: 1 })) KEY_OF_FRAME.set(atlas.frame(s, anim, 0, 0).id, `${key} ${anim}`);
}

/**
 * Granite rock up to the view's level; over it a hill of granite: one level tall (a floor on level 3)
 * at x 6…11, two levels tall (rock on level 3, a floor on level 4) at x 0…5. Everything outdoor and
 * its neighbours discovered, as 03 discovers them: on the view's level the rock under the hill's
 * higher part (x 1…4) is not. Under it lie hidden ore (x 3) and a hidden cave (x 2); at x 1 the
 * hill's rock on level 3 is hidden too (a taller hill's core).
 */
function hill(): World {
  const map = new Map3D(W, H, D);
  const granite = mat('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Open;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let z = 0; z <= Z; z += 1) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) map.setKind(map.index(x, y, z), TileKind.Wall, granite);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (x <= 5) {
        map.setKind(map.index(x, y, 3), TileKind.Wall, granite);
        map.setKind(map.index(x, y, 4), TileKind.Floor, granite);
      } else map.setKind(map.index(x, y, 3), TileKind.Floor, granite);
    }
  }
  const hide = (x: number, y: number, z: number): void => {
    map.flags[map.index(x, y, z)] = (map.flags[map.index(x, y, z)] as number) & ~TileFlag.Discovered;
  };
  for (let y = 0; y < H; y += 1) for (let x = 1; x <= 4; x += 1) for (let z = 0; z <= Z; z += 1) hide(x, y, z);
  for (let y = 0; y < H; y += 1) for (let z = 0; z < Z; z += 1) for (let x = 0; x < W; x += 1) hide(x, y, z);
  map.setKind(map.index(3, Y, Z), TileKind.Wall, mat('hematite'));
  map.setKind(map.index(2, Y, Z), TileKind.Open, granite);
  hide(1, Y, 3);
  const world = new World({ seed: 't1184', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  return world;
}

function build(world: World): DrawList {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 480);
  camera.centreOn(6, Y, Z);
  return new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 });
}

/** The terrain's top pictures at a tile of the view's level: key and animation, and tint. */
function topOps(list: DrawList, world: World, x: number, y: number): { key: string; tint: number | null }[] {
  const p = new IsoCamera(world.readers.map).projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  return (list.levels.find((l) => l.z === Z)?.layers ?? [])
    .flatMap((l) => l.ops)
    .filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === c.sx && op.y === c.sy && KEY_OF_FRAME.has(op.frame.id))
    .map((op) => ({ key: KEY_OF_FRAME.get(op.frame.id) as string, tint: op.tint }));
}

describe('T-1184 the cut under a hill two levels tall has no black pit', () => {
  const world = hill();
  const map = world.readers.map;
  const cut = new IsoCut(map);
  cut.setView(Z, 0);
  const list = build(world);
  // T-1183: the hill's foot is underground (no outdoor tile beside it), so it is shaded as the underground is.
  const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
  const section = [{ key: 'tile:cut/section idle', tint: shade(mix(CUT_COLOR, classTone('stone'), CUT_TINT)) }];

  it('marks an undiscovered block under a discovered block on the view’s level, and no other', () => {
    expect(cut.mask(3, Y, Z) & (CUT_UNDISCOVERED | CUT_UNDER_SEEN | CUT_TOP)).toBe(CUT_UNDISCOVERED | CUT_UNDER_SEEN | CUT_TOP);
    expect(cut.mask(1, Y, Z) & CUT_UNDER_SEEN).toBe(0);
    expect(cut.mask(1, Y, Z) & CUT_UNDISCOVERED).toBe(CUT_UNDISCOVERED);
    expect(cut.mask(7, Y, Z) & (CUT_SECTION | CUT_UNDER_SEEN | CUT_UNDISCOVERED)).toBe(CUT_SECTION);
  });

  it('draws it as the cut, in the tone and hatching of the discovered rock round it', () => {
    expect(topOps(list, world, 4, Y)).toEqual(section);
    expect(topOps(list, world, 7, Y)).toEqual(section);
  });

  it('gives nothing away: hidden ore and a hidden cave under the hill draw as the rock above them', () => {
    expect(topOps(list, world, 3, Y)).toEqual(section);
    expect(topOps(list, world, 2, Y)).toEqual(section);
  });

  it('an undiscovered block with nothing discovered above stays black', () => {
    expect(topOps(list, world, 1, Y)).toEqual([{ key: 'tile:undiscovered/rough top', tint: shade(palette.color('undiscovered')) }]);
  });
});
