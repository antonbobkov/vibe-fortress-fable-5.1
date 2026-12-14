/**
 * T-1194: a hill rising over the view's level shows its top, ghosted on its cut (23 § Graphical mode ›
 * The cut). The cut top of a hill one or two levels tall carries the ground over it (its grass) at
 * `ISO_HILL_GHOST_ALPHA` and its trees fainter, at `ISO_HILL_GHOST_PLANT_ALPHA`, on the cut's plane;
 * it darkens at night with the hill; a taller hill, and a hall's floor over the rock, leave the cut
 * bare; and a hidden cave, under the hill's ground or in its rock, cuts and ghosts as the rock does.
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
import { ISO_HILL_GHOST_ALPHA, ISO_HILL_GHOST_PLANT_ALPHA } from '@render/constants';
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

/** The ghost's ops at a tile: those drawn see-through on the cut's plane. */
const ghostAt = (s: Scene, list: DrawList, at: readonly [number, number]): SpriteOp[] => opsAt(s, list, at).filter((op) => op.alpha < 1);
const grassFrames = new Set(Object.keys(atlas.resolve('tile:floor/grass').def?.frames ?? {}).flatMap((anim) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => atlas.frame(atlas.resolve('tile:floor/grass'), anim, k * 1000, 0).id)));
const bright = (c: Rgb | null): number => (c === null ? 765 : ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255));

describe('T-1194 a hill over the view’s level shows its top ghosted on its cut', () => {
  const s = scene(false);
  s.at(12);
  const day = s.build();
  s.at(23);
  const night = s.build();

  it('ghosts the grass over the cut of a hill one or two levels tall, at ISO_HILL_GHOST_ALPHA', () => {
    for (const at of [HILL, DEEP, UNDER]) {
      const ghost = ghostAt(s, day, at);
      expect(ghost.map((op) => op.alpha), `${at}`).toEqual([ISO_HILL_GHOST_ALPHA]);
      expect(grassFrames.has((ghost[0] as SpriteOp).frame.id), `${at}`).toBe(true);
    }
  });

  it('ghosts a tree on the hill fainter than its ground, and as the same tree on its own level would be drawn', () => {
    const ghost = ghostAt(s, day, TREE);
    expect(ghost.map((op) => op.alpha)).toEqual([ISO_HILL_GHOST_ALPHA, ISO_HILL_GHOST_PLANT_ALPHA]);
    expect(ISO_HILL_GHOST_PLANT_ALPHA).toBeLessThan(ISO_HILL_GHOST_ALPHA);
    // The tree's own picture, as it is drawn on its level (the view a level up): its last op there.
    const camera = new IsoCamera(s.world.readers.map);
    camera.resize(800, 600);
    camera.centreOn(12, 12, Z + 1);
    const up = new IsoRenderer({ registry, palette, atlas }).build({ readers: s.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
    const own = opsAt({ ...s, camera }, up, TREE, Z + 1, Z + 1);
    expect((ghost[1] as SpriteOp).frame.id).toBe((own[own.length - 1] as SpriteOp).frame.id);
  });

  it('leaves the cut bare under a taller hill and under a hall’s floor, and draws no ghost on open ground', () => {
    expect(ghostAt(s, day, TALL)).toEqual([]);
    expect(ghostAt(s, day, HALL)).toEqual([]);
    expect(opsAt(s, day, GROUND, Z).filter((op) => op.alpha < 1)).toEqual([]);
  });

  it('draws no ghost on a level under the land: one level down, the cut under the open ground and the hills stays bare', () => {
    const camera = new IsoCamera(s.world.readers.map);
    camera.resize(800, 600);
    camera.centreOn(12, 12, Z - 1);
    s.at(12);
    const under = new IsoRenderer({ registry, palette, atlas }).build({ readers: s.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
    const ops = (under.levels.find((l) => l.z === Z - 1)?.layers ?? []).flatMap((l) => l.ops);
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.filter((op) => op.kind === 'sprite' && op.alpha < 1)).toEqual([]);
  });

  it('darkens at night with the hill', () => {
    for (const at of [HILL, DEEP, TREE]) {
      const d = ghostAt(s, day, at);
      const n = ghostAt(s, night, at);
      expect(n.length).toBe(d.length);
      n.forEach((op, k) => expect(bright(op.tint), `${at} ${k}`).toBeLessThan(bright((d[k] as SpriteOp).tint)));
    }
  });
});

describe('T-1194 a hidden cave under a hill’s top cuts and ghosts as the rock does', () => {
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
      expect(ghostAt(caves, withCaves, at).length, `${at}`).toBe(1);
    }
    const level = (l: DrawList) => (l.levels.find((v) => v.z === Z)?.layers ?? []).flatMap((x) => x.ops);
    expect(level(withCaves)).toEqual(level(withRock));
  });
});
