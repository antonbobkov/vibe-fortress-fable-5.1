/**
 * T-NEW (owner-hill-ghost-off): a hill rising over the view's level shows its inside (23 § Graphical
 * mode › The cut). The owner: "I don't like ghost overlay of above-world cut hills - it should just
 * show the inside like before." Its cut tops are the cut's plane in their own material, with nothing
 * of the hill's top (its grass, its trees) drawn over them, by day or at night, however tall the
 * hill; and a hidden cave, under the hill's ground or in its rock, cuts as the rock does (T-1194's
 * rule, kept).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import { CUT_SECTION, IsoCut } from '@render/iso/cut';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const materials = registry.table('materials');
const granite = materials.index('granite');
const oak = materials.index('oak');

const W = 24;
/** The view's level: the open ground's. */
const Z = 2;
const SUNRISE = 6;
const SUNSET = 19;
/** A hill one level tall (its grass on level 3), a tree on it at `TREE`. */
const HILL = [16, 6] as const;
const TREE = [15, 6] as const;
/** A hill two levels tall (its grass on level 4). */
const DEEP = [16, 16] as const;
/** In the hill two levels tall: rock (or a hidden cave) under its rock on the view's level, and in its rock on level 3. */
const UNDER = [15, 16] as const;
const INSIDE = [17, 15] as const;
/** In the hill two levels tall: a hall's floor dug on level 3. */
const HALL = [17, 17] as const;
/** A hill three levels tall: deeper than `ISO_CUT_SKY_LEVELS`. */
const TALL = [4, 16] as const;
/** Open ground on the view's level. */
const GROUND = [8, 8] as const;

interface Scene {
  readonly world: World;
  readonly camera: IsoCamera;
  at(hour: number): void;
  build(): DrawList;
}

/**
 * Granite rock under open grass on level 2; hills of it one (x 14…18, y 4…8), two (x 14…18, y 14…18)
 * and three (x 2…6, y 14…18) levels tall, grassed, an oak on the low one. With `caves`, the tiles at
 * `UNDER` (level 2) and `INSIDE` (level 3) are hidden caves (open); else hidden rock.
 */
function scene(caves: boolean): Scene {
  const map = new Map3D(W, W, 7);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const top = x >= 14 && x <= 18 && y >= 4 && y <= 8 ? Z + 1 : x >= 14 && x <= 18 && y >= 14 && y <= 18 ? Z + 2 : x >= 2 && x <= 6 && y >= 14 && y <= 18 ? Z + 3 : Z;
      map.setKind(map.index(x, y, top), TileKind.Floor, granite);
      map.setFlag(map.index(x, y, top), TileFlag.Grass, true);
      for (let z = top + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = top; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  map.setKind(map.index(TREE[0], TREE[1], Z + 1), TileKind.Tree, oak);
  map.setKind(map.index(HALL[0], HALL[1], Z + 1), TileKind.Floor, granite);
  const hide = (x: number, y: number, z: number): void => {
    const i = map.index(x, y, z);
    if (caves) map.setKind(i, TileKind.Open, 0);
    map.flags[i] = (map.flags[i] as number) & ~TileFlag.Discovered;
  };
  hide(UNDER[0], UNDER[1], Z);
  hide(INSIDE[0], INSIDE[1], Z + 1);
  const world = new World({ seed: 't1194', registry, map, startTick: 0 });
  world.init();
  world.readers.register('06', { state: () => 'clear', daylightHours: () => [SUNRISE, SUNSET] });
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 600);
  camera.centreOn(12, 12, Z);
  return {
    world,
    camera,
    at(hour) {
      while (world.calendar.hour !== hour || world.calendar.tick % TICKS_PER_HOUR !== 0) world.calendar.advance(() => undefined);
      world.calendar.isDaylight = hour >= SUNRISE && hour < SUNSET;
    },
    build: () => renderer.build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }),
  };
}

/** The static ops of the view's level anchored at a tile's top centre on plane `plane` (the cut's plane is `Z + 1`). */
function opsAt(s: Scene, list: DrawList, [x, y]: readonly [number, number], plane = Z + 1, level = Z): SpriteOp[] {
  const proj = s.camera.projection;
  const { u, v } = proj.viewOf(x, y);
  const p = proj.projectView(u + 0.5, v + 0.5, plane);
  return (list.levels.find((l) => l.z === level)?.layers ?? []).flatMap((l) => l.ops).filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === p.sx && op.y === p.sy);
}

/** The ops drawn see-through on the cut's plane at a tile: a ghost, were there one. */
const ghostAt = (s: Scene, list: DrawList, at: readonly [number, number]): SpriteOp[] => opsAt(s, list, at).filter((op) => op.alpha < 1);
const sectionFrames = new Set(Object.keys(atlas.resolve('tile:cut/section').def?.frames ?? {}).map((anim) => atlas.frame(atlas.resolve('tile:cut/section'), anim, 0, 0).id));
const bright = (c: Rgb | null): number => (c === null ? 765 : ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255));

describe('T-NEW a hill over the view’s level shows its inside, with no ghost of its top', () => {
  const s = scene(false);
  s.at(12);
  const day = s.build();
  s.at(23);
  const night = s.build();

  it('draws the cut of a hill one, two or three levels tall, with a tree on it or not, as the cut alone', () => {
    for (const list of [day, night]) {
      for (const at of [HILL, TREE, DEEP, UNDER, TALL, HALL]) {
        expect(ghostAt(s, list, at), `${at}`).toEqual([]);
        const ops = opsAt(s, list, at, Z);
        expect(ops.length, `${at}`).toBeGreaterThan(0);
        expect(sectionFrames.has((ops[0] as SpriteOp).frame.id), `${at}`).toBe(true);
      }
    }
  });

  it('draws the hill’s cut as the cut of a level under the land: the same picture, with its tree’s tile no different', () => {
    const plain = opsAt(s, day, HILL, Z).map((op) => op.frame.id);
    expect(opsAt(s, day, TREE, Z).map((op) => op.frame.id)).toEqual(plain);
  });

  it('still darkens the cut of a low hill at night with the land round it', () => {
    for (const at of [HILL, DEEP]) expect(bright((opsAt(s, night, at, Z)[0] as SpriteOp).tint), `${at}`).toBeLessThan(bright((opsAt(s, day, at, Z)[0] as SpriteOp).tint));
  });

  it('draws nothing see-through on the view’s level or a level under the land', () => {
    expect(opsAt(s, day, GROUND, Z).filter((op) => op.alpha < 1)).toEqual([]);
    const camera = new IsoCamera(s.world.readers.map);
    camera.resize(800, 600);
    camera.centreOn(12, 12, Z - 1);
    s.at(12);
    const under = new IsoRenderer({ registry, palette, atlas }).build({ readers: s.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
    const ops = (under.levels.find((l) => l.z === Z - 1)?.layers ?? []).flatMap((l) => l.ops);
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.filter((op) => op.kind === 'sprite' && op.alpha < 1)).toEqual([]);
  });
});

describe('T-1194 a hidden cave under a hill’s top cuts as the rock does', () => {
  const rock = scene(false);
  const caves = scene(true);
  rock.at(12);
  caves.at(12);
  const withRock = rock.build();
  const withCaves = caves.build();

  it('cuts the rock under a hidden cave in the hill as the rock under hidden rock', () => {
    const cut = new IsoCut(caves.world.readers.map);
    cut.setView(Z, 0);
    expect(cut.mask(INSIDE[0], INSIDE[1], Z) & CUT_SECTION).toBe(CUT_SECTION);
  });

  it('draws the view’s level the same, op for op', () => {
    for (const at of [UNDER, INSIDE]) {
      expect(opsAt(caves, withCaves, at), `${at}`).toEqual(opsAt(rock, withRock, at));
      expect(ghostAt(caves, withCaves, at), `${at}`).toEqual([]);
    }
    const level = (l: DrawList) => (l.levels.find((v) => v.z === Z)?.layers ?? []).flatMap((x) => x.ops);
    expect(level(withCaves)).toEqual(level(withRock));
  });
});
