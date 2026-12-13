/**
 * T-935: the iso terrain renderer. The draw list of a hand-made map (a room, a shaft, a ramp, a
 * glass floor, an undiscovered pocket) has its ops in 23's order and none for hidden faces; a tile
 * changed bumps only its chunk's layer version and only that layer is built again; the raster
 * backend draws a known 2 × 2 scene pixel for pixel.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { glassMaterialMask } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { LayerCache } from '@render/iso/layer-cache';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { grey, Raster } from '@render/sprites/raster';
import { SpriteRegistry } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);

/** T-1183: a colour as the underground out of every light draws it, half a lighting step darker. */
const shade = (c: number): number => palette.dim(c, ISO_UNDERGROUND_SHADE);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const masks = fontGlyphMasks(font, glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks });

/** The tile keys and animations the terrain layer draws, by the frame ids they resolve to. */
const FRAME_NAMES = new Map<number, string>();
for (const key of ['tile:wall/rough', 'tile:wall/smoothed', 'tile:undiscovered/rough', 'tile:fortification/rough']) {
  for (const anim of ['top', 'u', 'v']) for (let n = 0; n < 3; n += 1) FRAME_NAMES.set(atlas.frame(atlas.resolve(key), anim, n * 125, 0).id, `${key}:${anim}`);
}
for (const key of ['tile:cut/section', 'tile:floor/rough', 'tile:floor/smoothed', 'tile:floor/constructed', 'tile:floor/constructed/glass', 'tile:floor/grass', 'tile:stair/up', 'tile:stair/down', 'tile:stair/updown', 'tile:boulder/rough']) {
  for (let n = 0; n < 3; n += 1) FRAME_NAMES.set(atlas.frame(atlas.resolve(key), 'idle', n * 125, 0).id, key);
}
for (const anim of ['pu', 'pv', 'mu', 'mv']) FRAME_NAMES.set(atlas.frame(atlas.resolve('tile:ramp/rough'), anim, 0, 0).id, `tile:ramp/rough:${anim}`);
const nameOf = (op: DrawOp): string => (op.kind === 'sprite' ? (FRAME_NAMES.get(op.frame.id) ?? `frame ${op.frame.id}`) : op.kind);

const W = 10;
const H = 10;
const D = 6;
const Z = 4;

/**
 * Granite rock, discovered, with on the view's level 4: a room (x 2…5, y 2…5) of floors on the rock
 * below; a ramp at (3, 2) against the room's north wall; a shaft at (7, 7) open on levels 4 and 3
 * down to a floor on level 2; a glass floor at (4, 4) over a pit open on level 3 down to a floor on
 * level 2; an undiscovered pocket at (8, 1) and (8, 2), the rock over (8, 2) on level 5 undiscovered too.
 */
function handMade(): { world: World; map: Map3D } {
  const map = new Map3D(W, H, D);
  map.glassMaterials = glassMaterialMask(registry);
  const granite = registry.table('materials').index('granite');
  const glass = registry.table('materials').index('glass');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  const at = (x: number, y: number, z: number): number => map.index(x, y, z);
  for (let y = 2; y <= 5; y += 1) for (let x = 2; x <= 5; x += 1) map.setKind(at(x, y, Z), TileKind.Floor, granite);
  map.setKind(at(3, 2, Z), TileKind.Ramp, granite);
  map.setKind(at(7, 7, Z), TileKind.Open, 0);
  map.setKind(at(7, 7, Z - 1), TileKind.Open, 0);
  map.setKind(at(7, 7, Z - 2), TileKind.Floor, granite);
  map.setKind(at(4, 4, Z), TileKind.Floor, glass);
  map.setFlag(at(4, 4, Z), TileFlag.Constructed, true);
  map.setKind(at(4, 4, Z - 1), TileKind.Open, 0);
  map.setKind(at(4, 4, Z - 2), TileKind.Floor, granite);
  map.flags[at(8, 1, Z)] = 0;
  map.flags[at(8, 2, Z)] = 0;
  map.flags[at(8, 2, Z + 1)] = 0;
  const world = new World({ seed: 't935', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
  world.init();
  return { world, map };
}

function build(world: World, z = Z, turn = 0, renderer = new IsoRenderer({ registry, palette, atlas })): DrawList {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(640, 480);
  camera.turnBy(turn);
  camera.centreOn(5, 5, z);
  return renderer.build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 });
}

/** The static ops of one tile on one level: those whose anchor is the tile's top centre. */
function opsAt(list: DrawList, world: World, x: number, y: number, k: number, turn = 0): DrawOp[] {
  const camera = new IsoCamera(world.readers.map);
  camera.turnBy(turn);
  const p = camera.projection;
  const { u, v } = p.viewOf(x, y);
  const c = p.projectView(u + 0.5, v + 0.5, k);
  const level = list.levels.find((l) => l.z === k);
  if (level === undefined) return [];
  return level.layers.flatMap((l) => l.ops).filter((op) => (op.kind === 'sprite' || op.kind === 'diamond') && op.x === c.sx && op.y === c.sy);
}

describe('T-935 the iso renderer', () => {
  const { world } = handMade();
  const list = build(world);

  it('draws the levels of the cut, bottom to top', () => {
    expect(list.levels.map((l) => l.z)).toEqual([0, 1, 2, 3, 4]);
  });

  it('lists each layer in painter’s order: by u + v, then u (screen row, then x)', () => {
    for (const turn of [0, 1, 2, 3]) {
      const turned = build(world, Z, turn);
      for (const level of turned.levels) {
        for (const layer of level.layers) {
          const anchors = layer.ops.filter((op): op is SpriteOp => op.kind === 'sprite').map((op) => [op.y + level.z * 10, op.x] as const);
          for (let n = 1; n < anchors.length; n += 1) {
            const [ay, ax] = anchors[n - 1] as readonly [number, number];
            const [by, bx] = anchors[n] as readonly [number, number];
            expect(by > ay || (by === ay && bx >= ax), `turn ${turn} level ${level.z} op ${n}`).toBe(true);
          }
        }
      }
    }
  });

  it('draws the rock of the view’s level as the cut, and nothing of the rock under the floors or inside the rock', () => {
    expect(opsAt(list, world, 1, 8, Z).map(nameOf)).toEqual(['tile:cut/section']);
    // The map's side shows its faces (the diorama edge).
    expect(opsAt(list, world, 0, 9, Z).map(nameOf)).toEqual(['tile:cut/section', 'tile:wall/rough:v']);
    expect(opsAt(list, world, 8, 8, Z).map(nameOf)).toEqual(['tile:cut/section']);
    // Under the room's floor, and deep in the rock: not seen, no face open.
    expect(opsAt(list, world, 3, 3, Z - 1)).toEqual([]);
    expect(opsAt(list, world, 5, 5, Z - 2)).toEqual([]);
  });

  it('draws the faces a room and a shaft show, and no other', () => {
    // The rock west of the room faces it with its +u face (turn 0: +u is +x), north of it with +v.
    expect(opsAt(list, world, 1, 3, Z).map(nameOf)).toEqual(['tile:cut/section', 'tile:wall/rough:u']);
    expect(opsAt(list, world, 4, 1, Z).map(nameOf)).toEqual(['tile:cut/section', 'tile:wall/rough:v']);
    // The rock east and south of the room hides its faces from the viewer: only the cut.
    expect(opsAt(list, world, 6, 3, Z).map(nameOf)).toEqual(['tile:cut/section']);
    // The shaft: the rock beside it on level 3 shows the face toward it; the floor at its foot shows.
    expect(opsAt(list, world, 6, 7, Z - 1).map(nameOf)).toEqual(['tile:wall/rough:u']);
    expect(opsAt(list, world, 7, 6, Z - 1).map(nameOf)).toEqual(['tile:wall/rough:v']);
    expect(opsAt(list, world, 8, 7, Z - 1)).toEqual([]);
    expect(opsAt(list, world, 7, 7, Z - 2).map(nameOf)).toEqual(['tile:floor/rough']);
  });

  it('draws the ramp rising toward its wall, the glass floor at half opacity over the pit seen through it', () => {
    // (3, 2) leans on the wall at (3, 1): north, which is −v at turn 0.
    expect(opsAt(list, world, 3, 2, Z).map(nameOf)).toEqual(['tile:ramp/rough:mv']);
    const glass = opsAt(list, world, 4, 4, Z);
    expect(glass.map(nameOf)).toEqual(['tile:floor/constructed/glass']);
    expect((glass[0] as SpriteOp).alpha).toBe(0.5);
    expect(opsAt(list, world, 4, 4, Z - 2).map(nameOf)).toEqual(['tile:floor/rough']);
  });

  it('draws an undiscovered pocket as a plain undiscovered block, never cut; T-1184: as the cut where discovered rock lies over it', () => {
    const ops = opsAt(list, world, 8, 2, Z);
    expect(ops.map(nameOf)).toEqual(['tile:undiscovered/rough:top']);
    expect((ops[0] as SpriteOp).tint).toBe(shade(palette.color('undiscovered')));
    expect(opsAt(list, world, 8, 1, Z).map(nameOf)).toEqual(['tile:cut/section']);
  });

  it('marks the blocks as occluders and draws no moving picture of its own', () => {
    for (const level of list.levels) expect(level.moving).toEqual([]);
  });
});

describe('T-935 the layer cache', () => {
  it('a tile changed bumps only its chunk’s version; one on a chunk edge the chunk across it too', () => {
    const cache = new LayerCache(64, 64);
    const map = new Map3D(64, 64, 2);
    cache.onEvents([{ type: 'TilesChanged', tiles: [map.index(20, 20, 1)] }]);
    for (let cy = 0; cy < 4; cy += 1) for (let cx = 0; cx < 4; cx += 1) expect(cache.version(cx, cy), `${cx},${cy}`).toBe(cx === 1 && cy === 1 ? 1 : 0);
    cache.onEvents([{ type: 'TilesChanged', tiles: [map.index(CHUNK_SIZE, 20, 0)] }]);
    expect([cache.version(0, 1), cache.version(1, 1), cache.version(2, 1)]).toEqual([1, 2, 0]);
    cache.onEvents([{ type: 'FluidsChanged', chunks: [map.chunkOf(map.index(40, 50, 1))] }]);
    expect(cache.version(2, 3)).toBe(1);
  });

  it('builds again only the layers of the chunk a tile changed in', () => {
    const big = new Map3D(40, 40, 3);
    const granite = registry.table('materials').index('granite');
    for (let i = 0; i < big.tileCount; i += 1) {
      big.kind[i] = TileKind.Wall;
      big.material[i] = granite;
      big.flags[i] = TileFlag.Discovered;
    }
    const world = new World({ seed: 't935-cache', registry, map: big, startTick: START_HOUR * TICKS_PER_HOUR });
    world.init();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(world.readers.map);
    camera.resize(2000, 1500);
    camera.centreOn(20, 20, 2);
    const frame = { readers: world.readers, view: {}, camera, marks: [], animMs: 0 };
    const before = renderer.build(frame);
    const tile = big.index(20, 20, 2);
    big.setKind(tile, TileKind.Floor, granite);
    renderer.onEvents([{ type: 'TilesChanged', tiles: [tile] }]);
    const after = renderer.build(frame);
    const top = (l: DrawList) => (l.levels.find((v) => v.z === 2)?.layers ?? []);
    // A chunk's flat and standing pictures are two layers (T-1026): both of chunk (1, 1), no other.
    const changed = top(after).filter((layer, n) => layer !== top(before)[n]).map((layer) => layer.key.split(',').slice(0, 2).join(','));
    expect(changed).toEqual(['flat:1,1', '1,1']);
  });
});

describe('T-935 the raster backend', () => {
  it('draws a known 2 × 2 scene pixel for pixel', () => {
    // A 2 × 2 sprite of white, a grey, a dark grey and an empty pixel; its anchor its top left.
    const sprites = new SpriteRegistry();
    sprites.define({ key: 'test:pixels', size: { w: 2, h: 2 }, anchor: { x: 0, y: 0 }, facings: 1, frames: { idle: 1 }, tint: 'material', draw(r: Raster) {
      r.set(0, 0, grey(255));
      r.set(1, 0, grey(128));
      r.set(0, 1, grey(64));
    } });
    const small = SpriteAtlas.build(registry, palette, null, { masks, sprites });
    const frame = small.frame(small.resolve('test:pixels'), 'idle', 0, 0);
    const list: DrawList = {
      viewW: 6, viewH: 6, originX: 1, originY: 1, zoom: 2, background: 0x000010,
      levels: [{ z: 0, layers: [{ key: 'k', version: 0, ops: [{ kind: 'sprite', frame, x: 0, y: 0, tint: 0x00ff00, alpha: 1 }], bounds: { x0: 0, y0: 0, x1: 2, y1: 2 } }], moving: [] }],
      top: [{ kind: 'line', x0: 2, y0: 0, x1: 2, y1: 1, color: 0xff0000, alpha: 0.5, dash: 0 }],
    };
    const out = new RasterBackend(small).draw(list);
    const B = 0x000010;
    const G = 0x00ff00;
    const g = 0x008000;
    const d = 0x004000;
    const R = 0x800008; // red at half over the background, rounded as the raster blends
    const expected = [
      [B, B, B, B, B, B],
      [B, G, G, g, g, R],
      [B, G, G, g, g, R],
      [B, d, d, B, B, R],
      [B, d, d, B, B, R],
      [B, B, B, B, B, B],
    ];
    const got = expected.map((row, y) => row.map((_c, x) => out.get(x, y).c));
    expect(got).toEqual(expected);
    expect(out.get(0, 0).a).toBe(1);
  });
});
