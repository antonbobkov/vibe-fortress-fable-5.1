/**
 * T-1059, T-1060, T-1066, T-1070, T-1188: the graphical map's light and weather (23 § Graphical
 * mode › The cut, Fluids, fire and weather). Dusk and dawn darken the outdoors in parts of a step
 * over an hour, not in one frame; a gloomy day darkens it too; rain and snow fall thick enough to
 * read, and a flake reads on snow; fog lies in soft banks, not a dot grid; a cut top under a hill,
 * one level tall or more, darkens with the land round it at night, one under a hall's floor does not.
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
import { DIM_FACTOR, ISO_FOG_ALPHA, ISO_FRAME_MS, ISO_LIGHT_PARTS, ISO_VEIL_SLOW } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { outdoorSteps } from '@render/iso/light';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const granite = registry.table('materials').index('granite');

const W = 24;
const Z = 2;
const SUNRISE = 6;
const SUNSET = 19;
/** A hill on the view's level: a block under an outdoor floor. */
const HILL = [16, 6] as const;
/** Rock two levels deep: a block under a block under an outdoor floor. */
const DEEP = [16, 16] as const;
/** Open ground. */
const GROUND = [8, 8] as const;
/** In the hill two levels tall: a hall dug on level 3 under its floor (`hall` scenes). */
const HALL = [17, 17] as const;
/** In the hill two levels tall: an undiscovered block on level 2 under its discovered rock (`hall` scenes). */
const HIDDEN = [15, 16] as const;
/** Rock three levels under the open sky, a floor on level 5 (`hall` scenes): deeper than `ISO_CUT_SKY_LEVELS`. */
const TALL = [4, 16] as const;

/** 06 as the light reads it: a weather state and a daylight window. */
interface Sky {
  weather: string;
}

interface Scene {
  readonly world: World;
  readonly renderer: IsoRenderer;
  readonly camera: IsoCamera;
  readonly sky: Sky;
  /** Sets the clock (hour and ticks into it) and the daylight 06 would set. */
  at(hour: number, into: number): void;
  build(o?: { reducedMotion?: boolean; animMs?: number }): DrawList;
}

/**
 * Granite rock with an outdoor floor on level 2, open air above; at `HILL` the rock rises a level
 * (a block on level 2 under a floor on level 3), at `DEEP` two (a floor on level 4). Outdoor flags as
 * 03 sets them: each column's tiles down to its first that is not open. With `hall`, a hall dug under
 * the floor at `HALL`, the rock at `HIDDEN` undiscovered, and the rock round `TALL` three levels tall.
 */
function scene(zoom = 1, size: readonly [number, number] = [640, 480], hall = false): Scene {
  const map = new Map3D(W, W, 6);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const tall = hall && x >= 2 && x <= 6 && y >= 14 && y <= 18;
      const top = x >= 14 && x <= 18 && y >= 4 && y <= 8 ? Z + 1 : x >= 14 && x <= 18 && y >= 14 && y <= 18 ? Z + 2 : tall ? Z + 3 : Z;
      map.setKind(map.index(x, y, top), TileKind.Floor, granite);
      for (let z = top + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = top; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  if (hall) {
    map.setKind(map.index(HALL[0], HALL[1], Z + 1), TileKind.Floor, granite);
    const h = map.index(HIDDEN[0], HIDDEN[1], Z);
    map.flags[h] = (map.flags[h] as number) & ~TileFlag.Discovered;
  }
  const world = new World({ seed: 't1059', registry, map, startTick: 0 });
  world.init();
  const sky: Sky = { weather: 'clear' };
  world.readers.register('06', { state: () => sky.weather, daylightHours: () => [SUNRISE, SUNSET] });
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(size[0], size[1]);
  camera.zoom = zoom;
  camera.centreOn(12, 12, Z);
  let clock = 0;
  return {
    world,
    renderer,
    camera,
    sky,
    at(hour, into) {
      while (world.calendar.hour !== hour || world.calendar.tick % TICKS_PER_HOUR !== into) world.calendar.advance(() => undefined);
      world.calendar.isDaylight = hour >= SUNRISE && hour < SUNSET;
    },
    build(o = {}) {
      const reducedMotion = o.reducedMotion ?? true;
      const animMs = o.animMs ?? (reducedMotion ? 0 : (clock += ISO_FRAME_MS));
      return renderer.build({ readers: world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs });
    },
  };
}

/** The first static op drawn at a tile's top centre on level `z`: its terrain. */
function terrainOp(s: Scene, list: DrawList, x: number, y: number, z = Z): SpriteOp {
  const proj = s.camera.projection;
  const { u, v } = proj.viewOf(x, y);
  const p = proj.projectView(u + 0.5, v + 0.5, z);
  for (const level of list.levels) {
    if (level.z !== z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.x === p.sx && op.y === p.sy) return op;
  }
  throw new Error(`no terrain at ${x},${y},${z}`);
}

/** How bright a tint is: its channels summed (no tint is white). */
const bright = (c: Rgb | null): number => (c === null ? 765 : ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255));
const groundAt = (s: Scene, list: DrawList): number => bright(terrainOp(s, list, GROUND[0], GROUND[1]).tint);

describe('T-1059 dusk and dawn come in parts of a step', () => {
  it('darkens the outdoor ground in at least two steps between the day and the night, over the hour before sunset', () => {
    const s = scene();
    const lit = (): number => groundAt(s, s.build({ reducedMotion: false }));
    s.at(SUNSET - 2, 10);
    const day = lit();
    const seen: number[] = [];
    for (const into of [12, 25, 38]) {
      s.at(SUNSET - 1, into);
      seen.push(lit());
    }
    s.at(SUNSET, 20);
    const night = lit();
    expect(night).toBeLessThan(day);
    const between = new Set(seen.filter((b) => b < day && b > night));
    expect(between.size).toBeGreaterThanOrEqual(2);
    // Falling, never rising, through the evening.
    for (let k = 1; k < seen.length; k += 1) expect(seen[k]).toBeLessThanOrEqual(seen[k - 1] as number);
  });

  it('lightens it the same way over the hour after sunrise', () => {
    const s = scene();
    const lit = (): number => groundAt(s, s.build({ reducedMotion: false }));
    s.at(SUNRISE - 1, 30);
    const night = lit();
    const seen: number[] = [];
    for (const into of [12, 25, 38]) {
      s.at(SUNRISE, into);
      seen.push(lit());
    }
    s.at(SUNRISE + 1, 10);
    const day = lit();
    expect(new Set(seen.filter((b) => b < day && b > night)).size).toBeGreaterThanOrEqual(2);
  });

  it('keeps the single step with Reduced motion', () => {
    const s = scene();
    s.at(SUNSET - 2, 10);
    const day = groundAt(s, s.build());
    s.at(SUNSET - 1, 38);
    expect(groundAt(s, s.build())).toBe(day);
  });

  it('steps in whole parts, so the cached layers are built again a few times an evening, not every frame', () => {
    const s = scene();
    const steps = new Set<number>();
    for (let into = 0; into < TICKS_PER_HOUR; into += 1) {
      s.at(SUNSET - 1, into);
      const v = outdoorSteps(s.world.readers, true, 'clear', false);
      expect(Number.isInteger(v * ISO_LIGHT_PARTS)).toBe(true);
      steps.add(v);
    }
    expect(steps.size).toBeLessThanOrEqual(ISO_LIGHT_PARTS + 1);
    // An hour of frames builds each layer once per part, and holds it between.
    s.at(SUNSET - 1, 30);
    s.renderer.build({ readers: s.world.readers, view: { reducedMotion: false, animFrame: 0 }, camera: s.camera, marks: [], animMs: 0 });
    const kept = s.renderer.layers?.size ?? 0;
    for (let f = 1; f < 5; f += 1) s.renderer.build({ readers: s.world.readers, view: { reducedMotion: false, animFrame: 0 }, camera: s.camera, marks: [], animMs: f * ISO_FRAME_MS });
    expect(s.renderer.layers?.size ?? 0).toBe(kept);
  });
});

describe('T-1060 a gloomy day, and rain and snow that read', () => {
  it('draws the outdoor ground darker in a storm by day than on a clear day, and overcast and rain between', () => {
    const s = scene();
    s.at(12, 0);
    const b = (weather: string): number => {
      s.sky.weather = weather;
      return groundAt(s, s.build());
    };
    const clear = b('clear');
    const overcast = b('overcast');
    const rain = b('rain');
    const storm = b('storm');
    expect(overcast).toBeLessThan(clear);
    expect(rain).toBe(overcast);
    expect(storm).toBeLessThan(rain);
    // A storm by day is a whole step, as a clear night is.
    expect(storm).toBeLessThanOrEqual(Math.ceil(clear * DIM_FACTOR) + 3);
  });

  it('holds enough drops in a rainy view at zoom 2 to read as rain, and more in a storm', () => {
    const s = scene(2, [640, 400]);
    s.at(12, 0);
    const rainIds = new Set([0, 1, 2, 3].map((k) => atlas.frame(atlas.resolve('fx:weather/rain'), k === 0 ? 'fall' : 'splash', (k === 0 ? 0 : k - 1) * ISO_FRAME_MS, 0).id));
    const drops = (weather: string): number => {
      s.sky.weather = weather;
      let n = 0;
      const frames = 16;
      for (let f = 1; f <= frames; f += 1) {
        const list = s.build({ reducedMotion: false, animMs: f * ISO_FRAME_MS });
        for (const level of list.levels) for (const op of level.moving) if (op.kind === 'sprite' && rainIds.has(op.frame.id)) n += 1;
      }
      return n / frames;
    };
    const rain = drops('rain');
    expect(rain).toBeGreaterThanOrEqual(18);
    expect(drops('storm')).toBeGreaterThan(rain * 1.5);
  });

  it('draws a snowflake five pixels across with a lit centre and a shade, so it reads on snow', () => {
    const def = SPRITES.get('fx:weather/snow') as SpriteDef;
    for (let frame = 0; frame < 4; frame += 1) {
      const r = new Raster(def.size.w, def.size.h);
      def.draw(r, { facing: 0, anim: 'fall', frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
      let x0 = Infinity;
      let x1 = -Infinity;
      let lit = 0;
      let shade = 0;
      for (let y = 0; y < r.height; y += 1) {
        for (let x = 0; x < r.width; x += 1) {
          if (r.alphaAt(x, y) === 0) continue;
          const c = r.get(x, y).c;
          if (bright(c) > 720) {
            lit += 1;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
          } else if (bright(c) < 600) shade += 1;
        }
      }
      expect(x1 - x0 + 1, `frame ${frame}`).toBeGreaterThanOrEqual(5);
      expect(lit, `frame ${frame}`).toBeGreaterThanOrEqual(5);
      expect(shade, `frame ${frame}`).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('T-1066 fog lies in soft banks', () => {
  const puffs = (list: DrawList): SpriteOp[] => {
    const id = atlas.frame(atlas.resolve('fx:fog/bank'), 'idle', 0, 0).id;
    const out: SpriteOp[] = [];
    for (const level of list.levels) for (const op of level.moving) if (op.kind === 'sprite' && op.frame.id === id) out.push(op);
    return out;
  };

  it('thins and thickens over the ground smoothly, tile to tile, into banks with clearer air between', () => {
    const s = scene();
    s.sky.weather = 'fog';
    s.at(12, 0);
    const ops = puffs(s.build());
    expect(ops.length).toBeGreaterThan(100);
    const byPlace = new Map(ops.map((o) => [`${o.x},${o.y}`, o.alpha]));
    let worst = 0;
    for (const o of ops) {
      // The neighbours across the diamond's edges, on screen.
      for (const [dx, dy] of [[16, 12], [-16, 12]] as const) {
        const n = byPlace.get(`${o.x + dx},${o.y + dy}`);
        if (n !== undefined) worst = Math.max(worst, Math.abs(n - o.alpha));
      }
    }
    expect(worst).toBeLessThanOrEqual(0.1);
    const alphas = ops.map((o) => o.alpha);
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeGreaterThan((ISO_FOG_ALPHA[1] - ISO_FOG_ALPHA[0]) / 3);
  });

  it('changes the ground it lies over smoothly as it drifts: no pixel pattern, no dots', () => {
    const s = scene();
    s.sky.weather = 'fog';
    s.at(12, 0);
    const veil = ISO_FRAME_MS * ISO_VEIL_SLOW;
    const draw = (animMs: number): Raster => {
      return new RasterBackend(atlas).draw(s.build({ reducedMotion: false, animMs }));
    };
    s.camera.resize(320, 240);
    const a = draw(veil);
    const b = draw(veil * 5);
    // The difference of the two: what the fog's drift changed. Smooth when the fog is a wash, a
    // field of single-pixel steps when it is a dither.
    const d = (x: number, y: number): number => bright(a.get(x, y).c) - bright(b.get(x, y).c);
    let mag = 0;
    let rough = 0;
    let n = 0;
    for (let y = 20; y < 220; y += 1) {
      for (let x = 20; x < 300; x += 1) {
        mag += Math.abs(d(x, y));
        rough += Math.abs(d(x + 1, y) - d(x, y)) + Math.abs(d(x, y + 1) - d(x, y));
        n += 1;
      }
    }
    expect(mag / n).toBeGreaterThan(0.5);
    expect(rough / mag).toBeLessThan(0.5);
  });

  it('stands still with Reduced motion', () => {
    const s = scene();
    s.sky.weather = 'fog';
    s.at(12, 0);
    const still = (animMs: number): number[] => puffs(s.build({ reducedMotion: true, animMs })).map((o) => o.alpha);
    expect(still(10_000)).toEqual(still(0));
  });

  it('draws the puff as a smooth wash with no dither', () => {
    const def = SPRITES.get('fx:fog/bank') as SpriteDef;
    const r = new Raster(def.size.w, def.size.h);
    def.draw(r, { facing: 0, anim: 'idle', frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
    let worst = 0;
    for (let y = 1; y < r.height - 1; y += 1) for (let x = 1; x < r.width - 1; x += 1) worst = Math.max(worst, Math.abs(r.alphaAt(x + 1, y) - r.alphaAt(x, y)), Math.abs(r.alphaAt(x, y + 1) - r.alphaAt(x, y)));
    // Coverage bytes: no step between neighbours of more than about a seventh.
    expect(worst).toBeLessThan(40);
  });
});

describe('T-1070 a cut top under the open sky darkens at night', () => {
  it('draws a hill cut by the view darker at night than by day', () => {
    const s = scene();
    s.at(12, 0);
    const dayList = s.build();
    const hillDay = bright(terrainOp(s, dayList, HILL[0], HILL[1]).tint);
    s.at(23, 0);
    const nightList = s.build();
    expect(bright(terrainOp(s, nightList, HILL[0], HILL[1]).tint)).toBeLessThan(hillDay);
  });
});

describe('T-1188 the cut under a hill two levels tall darkens at night as the hill round it', () => {
  const s = scene(1, [640, 480], true);
  s.at(12, 0);
  const dayList = s.build();
  s.at(23, 0);
  const nightList = s.build();
  const tint = (list: DrawList, at: readonly [number, number]): Rgb | null => terrainOp(s, list, at[0], at[1]).tint;

  it('takes the light steps of the cut under a hill one level tall, by night and by day', () => {
    expect(bright(tint(nightList, DEEP))).toBeLessThan(bright(tint(dayList, DEEP)));
    expect(tint(nightList, DEEP)).toBe(tint(nightList, HILL));
    expect(tint(dayList, DEEP)).toBe(tint(dayList, HILL));
  });

  it('lights an undiscovered block drawn as the cut there the same', () => {
    expect(tint(nightList, HIDDEN)).toBe(tint(nightList, HILL));
  });

  it('takes none under a dug hall’s floor, or deeper than ISO_CUT_SKY_LEVELS under the sky: the night leaves them as the day', () => {
    expect(tint(nightList, HALL)).toBe(tint(dayList, HALL));
    // The underground is never darkened (T-1183's decision A): by day the hall's cut is drawn as the hill's.
    expect(tint(dayList, HALL)).toBe(tint(dayList, HILL));
    expect(tint(nightList, TALL)).toBe(tint(dayList, TALL));
    expect(tint(dayList, TALL)).toBe(tint(dayList, HALL));
  });
});
