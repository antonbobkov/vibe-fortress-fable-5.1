/**
 * T-1040: ore and gem veins stand out in the cut (23 § Graphical mode › The cut). The cut of a
 * granite wall on the view's level leans `CUT_TINT` toward its class's tone (stone's: the mean of
 * the stone materials' colours); the cut of a hematite
 * (ore) or an emerald (gem) wall leans `CUT_TINT_VEIN` toward its colour, and its class's hatching
 * is drawn over it (`tile:cut/marks/<class>`) in the material's colour lightened `CUT_VEIN_LIGHT`.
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
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { CUT_COLOR, CUT_TINT, CUT_TINT_VEIN, CUT_VEIN_LIGHT, mix } from '@render/sprites/raster';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 12;
const H = 8;
const D = 4;
const Z = 2;
const materials = registry.table<{ id: string; color: string }>('materials');
const mat = (id: string): number => materials.index(id);
const colourOf = (id: string): number => palette.color(materials.byId(id)?.color ?? '');
/** A material class's tone: the mean of its materials' colours. */
function classTone(cls: string): number {
  const cs = materials.ids().filter((id) => (materials.byId(id) as { class?: string } | undefined)?.class === cls).map(colourOf);
  const avg = (s: number): number => Math.round(cs.reduce((t, c) => t + ((c >> s) & 255), 0) / cs.length);
  return (avg(16) << 16) | (avg(8) << 8) | avg(0);
}

/** The frame of each key the test names, to read a sprite op's key back. */
const KEY_OF_FRAME = new Map<number, string>();
for (const key of ['tile:cut/section', 'tile:cut/section/ore', 'tile:cut/section/gem', 'tile:cut/marks/ore', 'tile:cut/marks/gem']) {
  KEY_OF_FRAME.set(atlas.frame(atlas.resolve(key), 'idle', 0, 0).id, key);
}

/** Granite rock, discovered; on level 2 a room (x 1…10, y 3…6) under rock, its north wall (y 2) hematite at x 3, emerald at x 5, granite at x 7. */
function handMade(): World {
  const map = new Map3D(W, H, D);
  const granite = mat('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  const at = (x: number, y: number): number => map.index(x, y, Z);
  for (let y = 3; y <= 6; y += 1) for (let x = 1; x <= 10; x += 1) map.setKind(at(x, y), TileKind.Floor, granite);
  map.setKind(at(3, 2), TileKind.Wall, mat('hematite'));
  map.setKind(at(5, 2), TileKind.Wall, mat('emerald'));
  const world = new World({ seed: 't1040', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  return world;
}

function build(world: World): DrawList {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 480);
  camera.centreOn(6, 4, Z);
  return new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 });
}

/** The cut's sprite ops at a tile of the view's level, with the key that draws each. */
function cutOps(list: DrawList, world: World, x: number, y: number): { key: string; tint: number | null }[] {
  const p = new IsoCamera(world.readers.map).projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  return (list.levels.find((l) => l.z === Z)?.layers ?? [])
    .flatMap((l) => l.ops)
    .filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === c.sx && op.y === c.sy && KEY_OF_FRAME.has(op.frame.id))
    .map((op) => ({ key: KEY_OF_FRAME.get(op.frame.id) as string, tint: op.tint }));
}

describe('T-1040 ore and gem veins stand out in the cut', () => {
  const world = handMade();
  const list = build(world);

  it('leans a granite wall’s cut CUT_TINT toward the stone class’s tone, with no marks', () => {
    expect(cutOps(list, world, 7, 2)).toEqual([{ key: 'tile:cut/section', tint: shade(mix(CUT_COLOR, classTone('stone'), CUT_TINT)) }]);
  });

  it('leans an ore wall’s cut CUT_TINT_VEIN toward its colour and draws its hatching in that colour lightened', () => {
    const c = colourOf('hematite');
    expect(cutOps(list, world, 3, 2)).toEqual([
      { key: 'tile:cut/section/ore', tint: shade(mix(CUT_COLOR, c, CUT_TINT_VEIN)) },
      { key: 'tile:cut/marks/ore', tint: shade(mix(c, 0xffffff, CUT_VEIN_LIGHT)) },
    ]);
  });

  it('does the same for a gem wall', () => {
    const c = colourOf('emerald');
    expect(cutOps(list, world, 5, 2)).toEqual([
      { key: 'tile:cut/section/gem', tint: shade(mix(CUT_COLOR, c, CUT_TINT_VEIN)) },
      { key: 'tile:cut/marks/gem', tint: shade(mix(c, 0xffffff, CUT_VEIN_LIGHT)) },
    ]);
  });
});
