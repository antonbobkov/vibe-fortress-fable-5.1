/**
 * T-1183: the fire light of the graphical map (23 § Graphical mode › The cut). A warm pool round each
 * hearth, burning workshop, candle stand, lantern and burning tile, stopped by walls and shut doors,
 * warming and brightening what it falls on; outdoors at night it lifts the dark. Nothing is darkened:
 * the underground outside every light is drawn as with no fire light (T-1183's owner decision: A,
 * no underground shade). The light lies in the cached layers: a still frame builds nothing, and a fire
 * that starts dirties the chunks it lights.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import type { GameEvent } from '@core/events';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_FIRE_LIGHT_PARTS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { lightParts, lightSources } from '@render/iso/fire-light';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { blend, blue, green, Palette, red, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { BuildingsReader } from '@systems/buildings';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** The first static op drawn at a tile's top centre on its level: its floor. */
function floorOp(camera: IsoCamera, list: DrawList, x: number, y: number, z: number): SpriteOp {
  const proj = camera.projection;
  const { u, v } = proj.viewOf(x, y);
  const p = proj.projectView(u + 0.5, v + 0.5, z);
  for (const level of list.levels) {
    if (level.z !== z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === p.sx && op.y === p.sy) return op;
  }
  throw new Error(`no floor at ${x},${y},${z}`);
}

const tintOf = (op: SpriteOp): Rgb => op.tint ?? 0xffffff;

/**
 * A floor as it looks at its middle: its sprite's tint, with the shaded diamonds laid over it there
 * (its night veil, T-1304, then its fire light, T-1283) blended in, in order, each at its opacity in
 * the middle (its corners' mean).
 */
function floorLook(camera: IsoCamera, list: DrawList, x: number, y: number, z: number): Rgb {
  const floor = floorOp(camera, list, x, y, z);
  let look = tintOf(floor);
  for (const level of list.levels) {
    if (level.z !== z) continue;
    for (const layer of level.layers) {
      for (const op of layer.ops) {
        if (op.kind !== 'diamond' || op.shade === undefined || op.x !== floor.x || op.y !== floor.y) continue;
        const mean = (op.shade[0] + op.shade[1] + op.shade[2] + op.shade[3]) / 4;
        look = blend(look, op.color, op.alpha * mean);
      }
    }
  }
  return look;
}
/** How warm a colour is: its red over its blue. */
const warmthOf = (c: Rgb): number => red(c) - blue(c);
const brightness = (c: Rgb): number => red(c) + green(c) + blue(c);

describe('T-1183 a hearth lights the hall round it, and the rest of the underground is drawn as without it', async () => {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm'))), { registry, now: () => 0 });
  const readers = game.world.readers;
  const map = game.map;
  const b = readers.of<BuildingsReader>('14');
  const hearth = b.get(b.hearth());
  if (hearth === undefined) throw new Error('played-halls has no hearth');
  const hx = map.xOf(hearth.origin);
  const hy = map.yOf(hearth.origin);
  const hz = map.zOf(hearth.origin);
  const { parts } = lightParts(readers, lightSources(readers));
  const level = parts.get(hz) as Uint8Array;
  const plane = map.w * map.h;
  const at = (x: number, y: number): number => level[map.index(x, y, hz) - hz * plane] ?? 0;
  const floorTile = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Floor && b.at(i) === 0 && !readers.map.isOutdoor(i);
  // A floor beside the hearth, and one of the same level out of every light.
  let near: [number, number] | null = null;
  let far: [number, number] | null = null;
  for (let r = 1; r <= 12 && (near === null || far === null); r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const x = hx + dx;
        const y = hy + dy;
        if (x < 0 || y < 0 || x >= map.w || y >= map.h || !floorTile(map.index(x, y, hz))) continue;
        if (near === null && r === 1) near = [x, y];
        if (far === null && r >= 6 && at(x, y) === 0) far = [x, y];
      }
    }
  }
  if (near === null || far === null) throw new Error('no floors round the hearth');
  const [nx, ny] = near;
  const [fx, fy] = far;
  const draw = (fireLight: boolean): { list: DrawList; camera: IsoCamera } => {
    const renderer = new IsoRenderer({ registry, palette, atlas, fireLight });
    const camera = new IsoCamera(map);
    camera.resize(1280, 800);
    camera.centreOn(hx, hy, hz);
    return { list: renderer.build({ readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }), camera };
  };
  const lit = draw(true);
  const plain = draw(false);

  it('lights the hearth\'s own tile whole, a floor beside it strongly, and nothing past its reach', () => {
    expect(at(hx, hy)).toBe(ISO_FIRE_LIGHT_PARTS);
    expect(at(nx, ny)).toBeGreaterThanOrEqual(ISO_FIRE_LIGHT_PARTS / 2);
    expect(at(fx, fy)).toBe(0);
  });

  it('draws a floor beside the hearth warmer and brighter than the same floor with no light', () => {
    const with_ = floorLook(lit.camera, lit.list, nx, ny, hz);
    const without = tintOf(floorOp(plain.camera, plain.list, nx, ny, hz));
    expect(warmthOf(with_)).toBeGreaterThan(warmthOf(without));
    expect(red(with_)).toBeGreaterThan(red(without));
  });

  it('draws a floor far from every light as with no fire light (not darkened), and warmer near the hearth than there', () => {
    // Its picture as with no light (a light laid over it near a lit floor only warms it).
    expect(tintOf(floorOp(lit.camera, lit.list, fx, fy, hz))).toBe(tintOf(floorOp(plain.camera, plain.list, fx, fy, hz)));
    const farTint = floorLook(lit.camera, lit.list, fx, fy, hz);
    const farPlain = tintOf(floorOp(plain.camera, plain.list, fx, fy, hz));
    expect(brightness(farTint)).toBeGreaterThanOrEqual(brightness(farPlain));
    const nearTint = floorLook(lit.camera, lit.list, nx, ny, hz);
    const nearPlain = tintOf(floorOp(plain.camera, plain.list, nx, ny, hz));
    expect(warmthOf(nearTint) - warmthOf(nearPlain)).toBeGreaterThan(warmthOf(farTint) - warmthOf(farPlain));
  });
});

/** Open ground on level 2 over granite, outdoor; the 05 reader's burning tiles are `burning`; 06's night. */
function surface(): { world: World; map: Map3D; readers: ReaderSet; burning: Set<TileIndex>; renderer: IsoRenderer; camera: IsoCamera; build(): DrawList } {
  const W = 32;
  const Z = 2;
  const granite = registry.table('materials').index('granite');
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1183', registry, map, startTick: 0 });
  world.init();
  world.calendar.isDaylight = false;
  world.readers.register('06', { state: () => 'clear', daylightHours: () => [6, 19] });
  const burning = new Set<TileIndex>();
  world.readers.register('05', { isBurning: (i: TileIndex) => burning.has(i), burningTiles: () => [...burning].sort((a, c) => a - c), temperatureAt: () => 10 });
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 600);
  camera.centreOn(16, 16, Z);
  return { world, map, readers: world.readers, burning, renderer, camera, build: () => renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }) };
}

describe('T-1183 a fire on the surface at night lifts the dark round it', () => {
  it('draws the ground beside a burning tile brighter and warmer than the night ground far from it, once the fire starts', () => {
    const s = surface();
    const map = s.readers.map;
    const before = s.build();
    const nearBefore = tintOf(floorOp(s.camera, before, 17, 16, 2));
    expect(nearBefore).toBe(tintOf(floorOp(s.camera, before, 26, 16, 2)));
    // The fire starts: its event dirties the chunks it lights, and the next frame draws them lit.
    const fire = map.index(16, 16, 2);
    s.burning.add(fire);
    s.renderer.onEvents([{ type: 'FireStarted', tile: fire } as unknown as GameEvent]);
    const after = s.build();
    const near = floorLook(s.camera, after, 17, 16, 2);
    const farTint = floorLook(s.camera, after, 26, 16, 2);
    expect(farTint).toBe(nearBefore);
    expect(brightness(near)).toBeGreaterThan(brightness(farTint));
    expect(warmthOf(near)).toBeGreaterThan(warmthOf(farTint));
  });

  it('builds nothing again on a still frame: the light is in the cached layers', () => {
    const s = surface();
    s.burning.add(s.readers.map.index(16, 16, 2));
    s.build();
    const layers = s.renderer.layers;
    if (layers === null) throw new Error('no layers');
    const versions = (): number[] => {
      const out: number[] = [];
      for (let cy = 0; cy < layers.rows; cy += 1) for (let cx = 0; cx < layers.cols; cx += 1) out.push(layers.levelVersion(cx, cy, 2));
      return out;
    };
    const was = versions();
    const size = layers.size;
    for (let f = 0; f < 3; f += 1) s.build();
    // A burning tile's events that leave the sources as they were move nothing.
    s.renderer.onEvents([{ type: 'JobCompleted' } as unknown as GameEvent, { type: 'DayPassed' } as unknown as GameEvent]);
    s.build();
    expect(versions()).toEqual(was);
    expect(layers.size).toBe(size);
  });

  it('is stopped by a wall: the floor behind it takes none of the light', () => {
    const s = surface();
    const map = s.map;
    for (let y = 10; y <= 22; y += 1) map.setKind(map.index(18, y, 2), TileKind.Wall, map.material[map.index(17, y, 2)] as number);
    s.burning.add(map.index(16, 16, 2));
    const { parts } = lightParts(s.readers, lightSources(s.readers));
    const level = parts.get(2) as Uint8Array;
    const plane = map.w * map.h;
    expect(level[map.index(17, 16, 2) - 2 * plane]).toBeGreaterThan(0);
    // The wall takes half the light of the floor before it; the floor behind it none.
    expect(level[map.index(18, 16, 2) - 2 * plane]).toBeGreaterThan(0);
    expect(level[map.index(18, 16, 2) - 2 * plane]).toBeLessThan(level[map.index(17, 16, 2) - 2 * plane] as number);
    expect(level[map.index(19, 16, 2) - 2 * plane]).toBe(0);
  });

  it('lights the floor behind a wall once the wall is dug out, and only after the tile\'s change is heard', () => {
    const s = surface();
    const map = s.map;
    const granite = map.material[map.index(17, 16, 2)] as number;
    for (let y = 10; y <= 22; y += 1) map.setKind(map.index(18, y, 2), TileKind.Wall, granite);
    const fire = map.index(16, 16, 2);
    s.burning.add(fire);
    s.renderer.onEvents([{ type: 'FireStarted', tile: fire } as unknown as GameEvent]);
    const before = floorLook(s.camera, s.build(), 19, 16, 2);
    // A change far from every light moves nothing.
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [map.index(2, 2, 2)] } as unknown as GameEvent]);
    expect(floorLook(s.camera, s.build(), 19, 16, 2)).toBe(before);
    map.setKind(map.index(18, 16, 2), TileKind.Floor, granite);
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [map.index(18, 16, 2)] } as unknown as GameEvent]);
    const after = floorLook(s.camera, s.build(), 19, 16, 2);
    expect(warmthOf(after)).toBeGreaterThan(warmthOf(before));
  });
});
