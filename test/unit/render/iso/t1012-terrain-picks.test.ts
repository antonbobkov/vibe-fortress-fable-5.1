/**
 * T-1012: the terrain layer picks each tile picture by its material (23 § Graphical mode › The
 * sprite atlas): `<key>/<material id>`, else `<key>/<material class>`, else `<key>`; and draws a web
 * over the terrain of a tile that has one. A hand-made map with an ore wall, an ice wall, a wooden
 * wall, sand, loam, granite and mud floors, a wooden stair, grassy, bare and built ramps, a bone
 * boulder and a web draws each by its refined key; granite still draws the base keys.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { glassMaterialMask } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { refinedTileKeys, TILE_REFINEMENTS } from '@render/sprites/art/tiles';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** Every frame of every terrain key, base and refined, by the key that draws it. */
const KEY_OF_FRAME = new Map<number, string>();
{
  const keys = ['tile:undiscovered/rough', 'tile:floor/grass', 'tile:floor/moss', 'tile:floor/mud', 'tile:ramp/grass', 'fx:web'];
  for (const [base, by] of TILE_REFINEMENTS) keys.push(base, ...by.map((b) => `${base}/${b}`));
  for (const key of keys) {
    const s = atlas.resolve(key);
    for (const anim of ['idle', 'top', 'u', 'v', 'pu', 'pv', 'mu', 'mv']) {
      for (let n = 0; n < 4; n += 1) {
        const id = atlas.frame(s, anim, n * 125, 0).id;
        if (!KEY_OF_FRAME.has(id)) KEY_OF_FRAME.set(id, key);
      }
    }
  }
}
const keyOf = (op: DrawOp): string => (op.kind === 'sprite' ? (KEY_OF_FRAME.get(op.frame.id) ?? `frame ${op.frame.id}`) : op.kind);

const W = 14;
const H = 8;
const D = 4;
const Z = 2;
const mat = (id: string): number => registry.table('materials').index(id);

/**
 * Granite rock, discovered; on level 2 a room (x 1…12, y 2…5) of granite floors. In the room's north
 * wall (y 1): hematite at x 2, ice at x 4, granite at x 6, a constructed oak wall at x 10. In the
 * room: floors of sand (2, 3), loam (3, 3), granite (4, 3) and muddy loam (9, 4); oak stairs up
 * (5, 3); ramps against the north wall of loam with grass (7, 2), bare loam (8, 2) and constructed
 * oak (9, 2); a bone boulder (6, 4); a web on the granite floor at (8, 4).
 */
function handMade(): World {
  const map = new Map3D(W, H, D);
  map.glassMaterials = glassMaterialMask(registry);
  const granite = mat('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  const at = (x: number, y: number): number => map.index(x, y, Z);
  for (let y = 2; y <= 5; y += 1) for (let x = 1; x <= 12; x += 1) map.setKind(at(x, y), TileKind.Floor, granite);
  map.setKind(at(2, 1), TileKind.Wall, mat('hematite'));
  map.setKind(at(4, 1), TileKind.Wall, mat('ice'));
  map.setKind(at(10, 1), TileKind.Wall, mat('oak'));
  map.setFlag(at(10, 1), TileFlag.Constructed, true);
  map.setKind(at(2, 3), TileKind.Floor, mat('sand'));
  map.setKind(at(3, 3), TileKind.Floor, mat('loam'));
  map.setKind(at(9, 4), TileKind.Floor, mat('loam'));
  map.setFlag(at(9, 4), TileFlag.Mud, true);
  map.setKind(at(5, 3), TileKind.StairsUp, mat('oak'));
  map.setKind(at(7, 2), TileKind.Ramp, mat('loam'));
  map.setFlag(at(7, 2), TileFlag.Grass, true);
  map.setKind(at(8, 2), TileKind.Ramp, mat('loam'));
  map.setKind(at(9, 2), TileKind.Ramp, mat('oak'));
  map.setFlag(at(9, 2), TileFlag.Constructed, true);
  map.setKind(at(6, 4), TileKind.Boulder, mat('bone'));
  map.setFlag(at(8, 4), TileFlag.Web, true);
  const world = new World({ seed: 't1012', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  return world;
}

function build(world: World): DrawList {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 480);
  camera.centreOn(7, 4, Z);
  return new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 });
}

/** The static ops anchored at a tile's top centre on the view's level, by the key that draws each. */
function keysAt(list: DrawList, world: World, x: number, y: number): string[] {
  const p = new IsoCamera(world.readers.map).projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, Z);
  const level = list.levels.find((l) => l.z === Z);
  if (level === undefined) return [];
  return level.layers
    .flatMap((l) => l.ops)
    .filter((op) => op.kind === 'sprite' && op.x === c.sx && op.y === c.sy)
    .map(keyOf);
}

describe('T-1012 the terrain layer picks the tile pictures by material', () => {
  const world = handMade();
  const list = build(world);

  it('tries the material id, then its class, then the base key', () => {
    expect(refinedTileKeys('tile:floor/rough', 'sand', 'soil')).toEqual(['tile:floor/rough/sand', 'tile:floor/rough/soil', 'tile:floor/rough']);
    // A sand floor by its id, a loam floor by its class (soil), a granite floor by the base key.
    expect(keysAt(list, world, 2, 3)).toEqual(['tile:floor/rough/sand']);
    expect(keysAt(list, world, 3, 3)).toEqual(['tile:floor/rough/soil']);
    expect(keysAt(list, world, 4, 3)).toEqual(['tile:floor/rough']);
  });

  it('draws an ore wall, an ice wall and a built wooden wall, faces and cut, by their class; granite by the base key', () => {
    // On the view's level the wall's top is the cut; its +v face looks into the room.
    expect(keysAt(list, world, 2, 1)).toEqual(['tile:cut/section/ore', 'tile:cut/marks/ore', 'tile:wall/rough/ore']);
    expect(keysAt(list, world, 4, 1)).toEqual(['tile:cut/section/ice', 'tile:wall/rough/ice']);
    expect(keysAt(list, world, 10, 1)).toEqual(['tile:cut/section/wood', 'tile:wall/constructed/wood']);
    expect(keysAt(list, world, 6, 1)).toEqual(['tile:cut/section', 'tile:wall/rough']);
  });

  it('keeps the cut tinted toward the material and the faces in the material’s colour', () => {
    const ops = (x: number, y: number): SpriteOp[] => {
      const p = new IsoCamera(world.readers.map).projection;
      const { u, v } = p.viewOf(x, y);
      const c = p.projectView(u + 0.5, v + 0.5, Z);
      return (list.levels.find((l) => l.z === Z)?.layers ?? []).flatMap((l) => l.ops).filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === c.sx && op.y === c.sy);
    };
    const [cut, , face] = ops(2, 1);
    expect(face?.tint).toEqual(shade(palette.color(registry.table<{ id: string; color: string }>('materials').byId('hematite')?.color ?? '')));
    expect(cut?.tint).not.toEqual(face?.tint);
  });

  it('draws a wooden stair, a bone boulder, and grassy, bare and built ramps by their refined keys', () => {
    expect(keysAt(list, world, 5, 3)).toEqual(['tile:stair/up/wood']);
    expect(keysAt(list, world, 6, 4)).toEqual(['tile:floor/rough', 'tile:boulder/rough/bone']);
    expect(keysAt(list, world, 7, 2)).toEqual(['tile:ramp/grass']);
    expect(keysAt(list, world, 8, 2)).toEqual(['tile:ramp/rough/soil']);
    expect(keysAt(list, world, 9, 2)).toEqual(['tile:ramp/constructed/wood']);
  });

  it('does not refine a floor a surface covers', () => {
    expect(keysAt(list, world, 9, 4)).toEqual(['tile:floor/mud']);
  });

  it('draws a web over the terrain of a tile that has one, untinted but for the underground’s shade', () => {
    expect(keysAt(list, world, 8, 4)).toEqual(['tile:floor/rough', 'fx:web']);
    expect(keysAt(list, world, 7, 4)).toEqual(['tile:floor/rough']);
    const level = list.levels.find((l) => l.z === Z);
    const web = level?.layers.flatMap((l) => l.ops).find((op): op is SpriteOp => op.kind === 'sprite' && keyOf(op) === 'fx:web');
    expect(web?.tint).toBe(shade(0xffffff));
  });

  it('draws the same pictures when the layer is built again', () => {
    const again = build(world);
    const flat = (l: DrawList): string[] => l.levels.flatMap((lv) => lv.layers.flatMap((ly) => ly.ops.map(keyOf)));
    expect(flat(again)).toEqual(flat(list));
  });
});
