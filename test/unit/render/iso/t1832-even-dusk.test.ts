/**
 * T-1832: night falls evenly (23 § Graphical mode › The cut, Lighting), as the game draws it: a paced
 * renderer, which builds a few layers a frame.
 *
 * - A level last seen by day and opened at night is the night's in the first frame that shows it.
 * - Every frame of dusk is one blend of the day's whole view and the night's, no layer ahead of the
 *   rest, in small steps; a change of the weather's light too.
 * - A light waits a few seconds at most for the view to be ready in it, whatever keeps it (T-1835).
 * - The canvas backend's composer lays the one over the other as the backend drawing op by op does.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { overRaster, RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const granite = registry.table('materials').index('granite');
const SUNSET = 19;
const Z = 2;
const FRAME_MS = 1000 / 60;

/** Granite under an outdoor floor on level 2, a hall dug on level 1, a hill a level tall. */
function scene(slow?: { readonly fps: number }) {
  const W = 48;
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const top = x >= 26 && x <= 34 && y >= 20 && y <= 30 ? Z + 1 : Z;
      map.setKind(map.index(x, y, top), TileKind.Floor, granite);
      for (let z = top + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = top; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
      if (x >= 14 && x <= 20 && y >= 20 && y <= 26) map.setKind(map.index(x, y, Z - 1), TileKind.Floor, granite);
    }
  }
  const world = new World({ seed: 't1832', registry, map, startTick: 0 });
  world.init();
  const sky = { weather: 'clear' };
  world.readers.register('06', { state: () => sky.weather, daylightHours: () => [6, SUNSET] });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(480, 320);
  camera.centreOn(24, 24, Z);
  // `slow`: as the game's map runs, with a clock (every look at it a quarter of a ms on, so a layer takes many frames' spare time) and building ahead.
  let now = 0;
  const renderer = new IsoRenderer({ registry, palette, atlas, paced: true, ...(slow === undefined ? {} : { ahead: true, clock: () => (now += 0.25) }) });
  const frameMs = slow === undefined ? FRAME_MS : 1000 / slow.fps;
  const raster = new RasterBackend(atlas);
  let ms = 0;
  let behind = false;
  const build = (r: IsoRenderer, reducedMotion: boolean): DrawList => r.build({ readers: world.readers, view: { reducedMotion, animFrame: 0 }, camera, marks: [], animMs: ms, behind });
  const advance = (ticks: number): void => {
    for (let n = 0; n < ticks; n += 1) world.calendar.advance(() => undefined);
    world.calendar.isDaylight = world.calendar.hour >= 6 && world.calendar.hour < SUNSET;
  };
  return {
    sky,
    camera,
    renderer,
    raster,
    advance,
    at(hour: number): void {
      while (world.calendar.hour !== hour || world.calendar.tick % TICKS_PER_HOUR !== 0) advance(1);
    },
    /** The backend never done with what it was handed. */
    stall(): void {
      behind = true;
    },
    /** A tile in view changed. */
    dirty(): void {
      renderer.markPaused([map.index(24, 24, Z)], []);
    },
    /** The next frame as the game draws it. */
    frame(): DrawList {
      ms += frameMs;
      return build(renderer, false);
    },
    /** The same view drawn whole in the light of the day or the night (Reduced motion: at once). */
    steady(): Raster {
      return raster.draw(build(new IsoRenderer({ registry, palette, atlas }), true));
    },
  };
}

const worst = (a: Raster, b: Raster): number => {
  let d = 0;
  for (let i = 0; i < a.data.length; i += 1) d = Math.max(d, Math.abs((a.data[i] as number) - (b.data[i] as number)));
  return d;
};
const red = (r: Raster): number => {
  let n = 0;
  for (let i = 0; i < r.data.length; i += 4) n += r.data[i] as number;
  return n / (r.data.length / 4);
};

describe('T-1832 night falls evenly', () => {
  it('a level seen by day and opened at night is dark in the first frame that shows it, and so is a jump and a turn', () => {
    const s = scene();
    s.at(12);
    s.camera.z = Z - 1;
    for (let f = 0; f < 40; f += 1) s.frame();
    const day = red(s.raster.draw(s.frame()));
    s.camera.z = Z;
    for (let f = 0; f < 40; f += 1) s.frame();
    s.at(23);
    for (let f = 0; f < 200; f += 1) s.frame();
    const opens: readonly (() => void)[] = [() => { s.camera.z = Z - 1; }, () => s.camera.turnBy(1), () => s.camera.centreOn(8, 8, Z - 1), () => { s.camera.z = Z; }];
    opens.forEach((open, n) => {
      open();
      let list = s.frame();
      for (let f = 0; f < 200 && (s.renderer.drawnView?.z !== s.camera.z || s.renderer.drawnView.turn !== s.camera.turn); f += 1) list = s.frame();
      expect(list.over, `view ${n}`).toBeUndefined();
      const shown = s.raster.draw(list);
      expect(worst(shown, s.steady()), `view ${n}`).toBe(0);
      if (n === 0) expect(red(shown)).toBeLessThan(day * 0.9);
      for (let f = 0; f < 40; f += 1) s.frame();
    });
  });

  it('every frame of dusk is one blend of the whole view by day and by night, a small step on from the last', () => {
    const s = scene();
    s.at(12);
    const day = s.steady();
    s.at(SUNSET - 4);
    for (let f = 0; f < 60; f += 1) s.frame();
    const night = ((): Raster => {
      const n = scene();
      n.at(23);
      return n.steady();
    })();
    expect(worst(day, night)).toBeGreaterThan(40);
    let last = 0;
    let between = 0;
    // The fastest speed: 80 ticks a second.
    for (let f = 0; f < 60 * 4; f += 1) {
      s.advance(f % 3 === 0 ? 2 : 1);
      const list = s.frame();
      const share = list.over?.share ?? (last > 0.5 ? 1 : 0);
      expect(share, `frame ${f}`).toBeGreaterThanOrEqual(last);
      expect(share - last, `frame ${f}`).toBeLessThan(0.03);
      if (share > 0 && share < 1) between += 1;
      last = share;
      if (f % 12 !== 0) continue;
      const want = { width: day.width, height: day.height, data: Uint8ClampedArray.from(day.data) } as unknown as Raster;
      overRaster(want, night, share);
      expect(worst(s.raster.draw(list), want), `frame ${f}`).toBeLessThanOrEqual(1);
    }
    expect(last).toBe(1);
    expect(between).toBeGreaterThan(80);
  });

  it('a storm coming over by day darkens the whole view the same way, and with Reduced motion at once', () => {
    const s = scene();
    s.at(12);
    for (let f = 0; f < 60; f += 1) s.frame();
    s.sky.weather = 'storm';
    const shares: number[] = [];
    for (let f = 0; f < 300; f += 1) shares.push(s.frame().over?.share ?? -1);
    const passing = shares.filter((x) => x >= 0);
    expect(passing.length).toBeGreaterThan(60);
    for (let k = 1; k < passing.length; k += 1) expect((passing[k] as number) - (passing[k - 1] as number)).toBeLessThan(0.03);
    // Done: the one light again.
    expect(shares.at(-1)).toBe(-1);
  });
});

describe('T-1835 a light never waits long to be shown', () => {
  const LONGEST_MS = 3000 + 1500 + 500;
  /** Frames until the one light asked for is shown, each after `each`: at most the wait's bound and the passage's time. */
  const settles = (s: ReturnType<typeof scene>, fps: number, light: number, each: () => void = () => undefined): void => {
    const most = Math.ceil((LONGEST_MS / 1000) * fps);
    for (let f = 0; f < most; f += 1) {
      each();
      const list = s.frame();
      if (list.over === undefined && list.light === light) return;
    }
    throw new Error(`still not in light ${light} after ${most} frames`);
  };
  const DAY = 0;
  const NIGHT = 9;

  describe.each([60, 9])('at %i frames a second', (fps) => {
    /** A game loaded at an hour, its levels just looked through. */
    const loaded = (hour: number): ReturnType<typeof scene> => {
      const s = scene({ fps });
      s.at(hour);
      for (const z of [Z - 1, Z + 1, Z]) {
        s.camera.z = z;
        for (let f = 0; f < 3; f += 1) s.frame();
      }
      return s;
    };

    it('the first day after a load at night, and the first night after one by day, the clock stopped as the light turns', () => {
      const s = loaded(1);
      s.at(12);
      settles(s, fps, DAY);
      s.at(23);
      settles(s, fps, NIGHT);
      const d = loaded(12);
      d.at(23);
      settles(d, fps, NIGHT);
    });

    it('while the ground in view changes every frame', () => {
      const s = loaded(23);
      s.at(12);
      settles(s, fps, DAY, () => s.dirty());
    });

    it('while the backend is never done', () => {
      const s = loaded(23);
      s.stall();
      s.at(12);
      settles(s, fps, DAY);
    });

    it('a change of the weather by day and by night, and one that comes as the light turns', () => {
      const s = loaded(12);
      s.sky.weather = 'rain';
      settles(s, fps, 4);
      s.sky.weather = 'clear';
      settles(s, fps, DAY);
      s.sky.weather = 'storm';
      for (let f = 0; f < 4; f += 1) s.frame();
      s.at(23);
      s.sky.weather = 'clear';
      settles(s, fps, NIGHT);
      s.sky.weather = 'storm';
      settles(s, fps, 17);
    });

    it.each([['dusk', SUNSET - 1, 23, NIGHT], ['dawn', 6, 12, DAY]] as const)('levels changed all through %s, and a pause in it', (_name, during, after, light) => {
      const s = loaded(during === 6 ? 2 : 14);
      s.at(during);
      for (let f = 0; f < fps * 6; f += 1) {
        if (f % Math.ceil(fps / 2) === 0) s.camera.z = Z - (f % 2);
        s.frame();
      }
      // Paused part way: the light stands part way too.
      let list = s.frame();
      for (let f = 0; f < fps * 5; f += 1) list = s.frame();
      expect(list.over?.share).toBeGreaterThan(0);
      expect(list.over?.share).toBeLessThan(1);
      s.at(after);
      settles(s, fps, light);
    });
  });
});

describe('T-1832 the canvas backend draws a view in two lights', () => {
  const view = (light: number, color: number, mover: number): DrawList => {
    const d = (x: number, y: number, c: number, alpha: number): DrawOp => ({ kind: 'diamond', x, y, w: 24, h: 18, color: c, alpha, fill: true });
    const layer = { key: `l${light}`, version: 0, ops: [d(20, 20, color, 1), d(40, 30, color, 0.6)], bounds: { x0: 6, y0: 8, x1: 56, y1: 42 } };
    return { viewW: 160, viewH: 112, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels: [{ z: 0, layers: [layer], moving: [d(30 + mover, 26, color ^ 0x404040, 1)] }], top: [], light };
  };
  const fake = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;

  it.each([1, 2])('as the one drawing op by op does, at zoom %i, and goes on from its frame when the light has passed', (zoom) => {
    const composed = new CanvasBackend({} as SpriteAtlas, pixelCanvasFactory, fake);
    const reference = new CanvasBackend({} as SpriteAtlas, pixelCanvasFactory, fake, { compose: false });
    const at = (l: DrawList): DrawList => ({ ...l, zoom });
    const day = (m: number): DrawList => at(view(0, 0x80a060, m));
    const night = (m: number): DrawList => at(view(9, 0x465835, m));
    const frames: DrawList[] = [day(0), { ...day(1), over: { list: night(1), share: 0.25 } }, { ...day(2), over: { list: night(2), share: 0.75 } }, night(3), night(4)];
    frames.forEach((l, n) => {
      const a = new PixelCanvas(160, 112);
      const b = new PixelCanvas(160, 112);
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      let d = 0;
      for (let i = 0; i < a.data.length; i += 1) d = Math.max(d, Math.abs((a.data[i] as number) - (b.data[i] as number)));
      expect(d, `frame ${n}`).toBeLessThanOrEqual(1);
    });
  });
});
