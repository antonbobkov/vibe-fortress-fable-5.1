/**
 * T-938 and T-986: the fluids and weather layers of the graphical map (23 § Graphical mode ›
 * Fluids, fire and weather) and their art (`art/fluids.ts`). The layers are called with a stand-in
 * context whose scene and readers say what is on each tile, and the sprites they draw are read back.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_FLASH_FRAME, ISO_FRAME_MS, ISO_RAIN_CYCLE, ISO_RAIN_FALLING, ISO_RAIN_ONE_IN, ISO_STORM_SLOT, ISO_VEIL_ALPHA, ISO_VEIL_SLOW, ISO_WATER_ALPHA } from '@render/constants';
import { levelBand } from '@render/environment';
import { fontGlyphMasks } from '@render/font-masks';
import { CUT_BLOCK, CUT_SEEN } from '@render/iso/cut';
import type { DrawOp } from '@render/iso/draw-list';
import { drawFluids, waterLook } from '@render/iso/layers/fluids';
import { drawWeather, flashNow, stormStrikes, strikesOf } from '@render/iso/layers/weather';
import { layerEvents } from '@render/iso/layer-events';
import type { SceneLayers } from '@render/scene/scene';
import { ART_MODULES } from '@render/iso/painter';
import type { LayerContext, LayerPass, LayerTile, SpriteOptions } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SceneFluid } from '@render/scene/types';
import { WEATHER_FX } from '@render/sprites/art/effects';
import { FIRE_FRAMES, FLOW_FRAMES, fluidBand, fluidHeightPx } from '@render/sprites/art/fluids';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

const W = 64;
const index = (x: number, y: number, z: number): number => x + y * W + z * W * W;

/** One tile of the stand-in world. */
interface Spot {
  kind?: TileKind;
  fluid?: Partial<SceneFluid> | null;
  outdoor?: boolean;
  undiscovered?: boolean;
}

interface World {
  /** By world index; a tile not listed is an outdoor floor with nothing on it. */
  readonly spots: Map<number, Spot>;
  weather?: string | null;
  animMs?: number;
  reducedMotion?: boolean;
}

interface Drawn {
  readonly sprites: { key: string; x: number; y: number; o: SpriteOptions }[];
  readonly ops: DrawOp[];
}

const fluidOf = (s: Spot | undefined): SceneFluid | null => {
  if (s?.fluid === undefined || s.fluid === null) return null;
  return { kind: 'water', level: 7, active: false, frozen: false, mist: false, smoke: false, burning: false, ...s.fluid };
};

function context(world: World, out: Drawn): LayerContext {
  const spot = (i: number): Spot | undefined => world.spots.get(i);
  const map = {
    index,
    kindAt: (i: number) => spot(i)?.kind ?? TileKind.Floor,
    flagsAt: (i: number) => (spot(i)?.undiscovered === true ? 0 : TileFlag.Discovered),
    isOutdoor: (i: number) => spot(i)?.outdoor ?? true,
  };
  const scene = {
    fluid: (i: number) => fluidOf(spot(i)),
    weather: world.weather ?? null,
  };
  const projection = {
    inView: (u: number, v: number) => u >= 0 && v >= 0 && u < W && v < W,
    worldOf: (u: number, v: number) => ({ x: u, y: v }),
  };
  return {
    readers: { map },
    scene,
    atlas,
    palette,
    registry,
    projection,
    turn: 0,
    animMs: world.animMs ?? 0,
    reducedMotion: world.reducedMotion ?? false,
    sprite: (_tile: LayerTile, key: string, x: number, y: number, o: SpriteOptions = {}) => {
      out.sprites.push({ key, x, y, o });
    },
    push: (op: DrawOp) => out.ops.push(op),
    flat: () => undefined,
  } as unknown as LayerContext;
}

const tileAt = (x: number, y: number, z = 2, mask = CUT_SEEN): LayerTile => ({ x, y, z, u: x, v: y, i: index(x, y, z), mask, sx: 100, sy: 80, steps: 0 });

function drawFluid(world: World, tile: LayerTile, pass: LayerPass): Drawn {
  const out: Drawn = { sprites: [], ops: [] };
  drawFluids(context(world, out), tile, pass);
  return out;
}

function drawSky(world: World, tiles: readonly LayerTile[]): Drawn {
  const out: Drawn = { sprites: [], ops: [] };
  const ctx = context(world, out);
  for (const t of tiles) drawWeather(ctx, t, 'moving');
  return out;
}

const one = (fluid: Partial<SceneFluid>, extra: Spot = {}): World => ({ spots: new Map([[index(5, 5, 2), { kind: TileKind.Open, fluid, ...extra }]]) });

/** The frame a sprite draws, as the atlas resolves it. */
const frameOf = (s: { key: string; o: SpriteOptions }): number => {
  const r = atlas.resolve(s.key);
  let tMs = s.o.tMs ?? 0;
  if (s.o.variant !== undefined) tMs = s.o.variant * ISO_FRAME_MS;
  return atlas.frame(r, s.o.anim ?? 'idle', tMs, 0).id;
};

describe('T-938 the fluids art', () => {
  it('draws water and magma in greys for the ramp to tint, and their light, fire, mist and smoke in their own colours', () => {
    for (const key of ['fluid:water', 'fluid:water-top', 'fluid:magma', 'fluid:magma-top']) expect(SPRITES.get(key)?.tint, key).toBe('material');
    for (const key of ['fluid:water-light', 'fluid:magma-light', 'fx:fire', 'fx:veil/mist', 'fx:veil/smoke']) expect(SPRITES.get(key)?.tint, key).toBe('none');
    expect(SPRITES.get('fluid:water-light')?.frames).toEqual({ still: 3, flow: FLOW_FRAMES });
    expect(SPRITES.get('fx:fire')?.frames).toEqual({ burn: FIRE_FRAMES });
    expect(FIRE_FRAMES).toBe(3);
    expect(FLOW_FRAMES).toBe(4);
  });

  it('draws no drops or flakes of its own: the weather is T-955\'s', () => {
    const own = SPRITES.all().map((d) => d.key).filter((k) => k.startsWith('fluid:') || k === 'fx:fire' || k === 'fx:veil/mist' || k === 'fx:veil/smoke');
    expect(own.sort()).toEqual(['fluid:magma', 'fluid:magma-light', 'fluid:magma-top', 'fluid:water', 'fluid:water-light', 'fluid:water-top', 'fx:fire', 'fx:veil/mist', 'fx:veil/smoke']);
  });

  it('lifts a surface by its level, a level in seven, in whole px', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(fluidHeightPx)).toEqual([0, 1, 3, 4, 6, 7, 9, 10]);
    for (let l = 1; l <= FLUID_MAX_LEVEL; l += 1) expect(fluidBand(l), `level ${l}`).toBe(levelBand(l));
  });

  it('draws each flow and flame frame differently', () => {
    const pixels = (key: string, anim: string, k: number): string => atlas.pixels(atlas.frame(atlas.resolve(key), anim, k * ISO_FRAME_MS, 0)).data.join(',');
    for (const [key, anim, n] of [['fluid:water-light', 'flow', 4], ['fluid:magma-light', 'flow', 4], ['fx:fire', 'burn', 3], ['fx:veil/mist', 'drift', 4], ['fx:veil/smoke', 'drift', 4]] as const) {
      expect(new Set(Array.from({ length: n }, (_v, k) => pixels(key, anim, k))).size, key).toBe(n);
    }
  });
});

describe('T-938 the fluids layer', () => {
  it('draws a water tile at each level in its band: the ramp\'s colour, its opacity, its height', () => {
    const ramp = ['water_1', 'water_2', 'water_3', 'water_7'].map((id) => palette.color(id));
    for (let level = 1; level <= FLUID_MAX_LEVEL; level += 1) {
      const d = drawFluid(one({ level }), tileAt(5, 5), 'static');
      const top = d.sprites.find((s) => s.key === 'fluid:water-top');
      const band = levelBand(level);
      expect(top, `level ${level}`).toBeDefined();
      // The shallows by band; deep water (FLUID_DEEP_LEVEL to 7) one colour by level (T-1061's and T-1104's tests pin it).
      expect(top?.o.tint).toBe(level < FLUID_DEEP_LEVEL ? ramp[band] : waterLook(palette, level).tint);
      expect(top?.o.alpha).toBe(level < FLUID_DEEP_LEVEL ? ISO_WATER_ALPHA[band] : waterLook(palette, level).alpha);
      expect(top?.y).toBe(80 - fluidHeightPx(level));
      expect(d.sprites.some((s) => s.key === 'fluid:water-light' && s.o.anim === 'still')).toBe(true);
    }
    // The shallows show the floor through them; the deep water hardly.
    expect(ISO_WATER_ALPHA[0]).toBeLessThan(0.7);
    expect(ISO_WATER_ALPHA[3]).toBeGreaterThanOrEqual(0.85);
  });

  it('draws magma by band, opaque, unlit by the night', () => {
    const ramp = ['magma_1', 'magma_2', 'magma_3', 'magma_7'].map((id) => palette.color(id));
    for (let level = 1; level <= FLUID_MAX_LEVEL; level += 1) {
      const d = drawFluid(one({ kind: 'magma', level }), { ...tileAt(5, 5), steps: 2 }, 'static');
      const top = d.sprites.find((s) => s.key === 'fluid:magma-top');
      expect(top?.o.anim, `level ${level}`).toBe('top');
      expect(top?.o.tint, `level ${level}`).toBe(ramp[levelBand(level)]);
      expect(top?.o.steps).toBe(0);
      expect(top?.o.alpha ?? 1).toBe(1);
      for (const side of d.sprites.filter((s) => s.key === 'fluid:magma')) expect(side.o.tint).toBe(ramp[levelBand(level)]);
    }
  });

  it('draws the sides the view sees: toward open ground or shallower water, not toward a wall or deeper water', () => {
    const sides = (front: Spot): string[] => {
      const world = one({ level: 5 });
      world.spots.set(index(6, 5, 2), front);
      world.spots.set(index(5, 6, 2), { kind: TileKind.Wall });
      return drawFluid(world, tileAt(5, 5), 'static').sprites.filter((s) => s.key === 'fluid:water').map((s) => s.o.anim ?? '');
    };
    expect(sides({ kind: TileKind.Floor })).toEqual(['u5']);
    expect(sides({ kind: TileKind.Open, fluid: { level: 2 } })).toEqual(['u5']);
    expect(sides({ kind: TileKind.Open, fluid: { level: 5 } })).toEqual([]);
    expect(sides({ kind: TileKind.Wall })).toEqual([]);
    expect(sides({ kind: TileKind.Open, undiscovered: true })).toEqual([]);
  });

  it('animates an active surface in the moving pass, and leaves a settled one still in the static pass', () => {
    const at = (active: boolean, animMs: number): Drawn => drawFluid({ ...one({ level: 7, active }), animMs }, tileAt(5, 5), 'moving');
    expect(at(false, 250).sprites).toEqual([]);
    const flows = [0, 125, 250, 375].map((t) => at(true, t).sprites.find((s) => s.key === 'fluid:water-light'));
    expect(flows.every((s) => s?.o.anim === 'flow')).toBe(true);
    expect(new Set(flows.map((s) => frameOf(s as { key: string; o: SpriteOptions }))).size).toBe(4);
    // The static pass draws the same still surface either way.
    expect(drawFluid(one({ level: 7, active: true }), tileAt(5, 5), 'static').sprites).toEqual(drawFluid(one({ level: 7, active: false }), tileAt(5, 5), 'static').sprites);
  });

  it('draws mist and smoke veils and a burning tile\'s flames in the moving pass; a burning tree burns in its crown too', () => {
    const d = drawFluid({ ...one({ kind: null, level: 0, mist: true, smoke: true, burning: true }), animMs: 500 }, tileAt(5, 5), 'moving');
    expect(d.sprites.map((s) => `${s.key}/${s.o.anim}`)).toEqual(['fx:veil/mist/drift', 'fx:veil/smoke/drift', 'fx:fire/burn']);
    expect(d.sprites[0]?.o.alpha).toBe(ISO_VEIL_ALPHA);
    // A veil drifts a frame every ISO_VEIL_SLOW sprite frames, from its tile's own frame.
    const drift = (animMs: number): number | undefined => drawFluid({ ...one({ kind: null, level: 0, mist: true }), animMs }, tileAt(5, 5), 'moving').sprites[0]?.o.tMs;
    expect((drift(500) as number) - (drift(0) as number)).toBe(500 / ISO_VEIL_SLOW);
    expect(d.sprites[2]?.o.steps).toBe(0);
    const tree = drawFluid({ spots: new Map([[index(5, 5, 2), { kind: TileKind.Tree, fluid: { kind: null, level: 0, burning: true } }]]) }, tileAt(5, 5), 'moving');
    expect(tree.sprites.filter((s) => s.key === 'fx:fire').length).toBe(2);
    expect(drawFluid(one({ kind: null, level: 0, burning: true }), tileAt(5, 5), 'static').sprites).toEqual([]);
  });

  it('draws nothing for ice, a block or a dry tile', () => {
    expect(drawFluid(one({ level: 7, frozen: true }), tileAt(5, 5), 'static').sprites).toEqual([]);
    expect(drawFluid(one({ level: 7, frozen: true, active: true }), tileAt(5, 5), 'moving').sprites).toEqual([]);
    expect(drawFluid(one({ level: 7 }), tileAt(5, 5, 2, CUT_SEEN | CUT_BLOCK), 'static').sprites).toEqual([]);
    expect(drawFluid({ spots: new Map() }, tileAt(5, 5), 'static').sprites).toEqual([]);
  });

  it('stills both with Reduced motion: the flow and the flames keep their first frame, a veil one frame of its own', () => {
    const d = drawFluid({ ...one({ level: 7, active: true, mist: true, burning: true }), animMs: 0, reducedMotion: true }, tileAt(5, 5), 'moving');
    expect(d.sprites.map((s) => s.key)).toEqual(['fluid:water-light', 'fx:veil/mist', 'fx:fire']);
    expect(d.sprites[0]?.o.tMs).toBe(0);
    expect(d.sprites[2]?.o.tMs).toBe(0);
    // The veil does not drift: the same frame at any clock.
    const still = (animMs: number): SpriteOptions | undefined => drawFluid({ ...one({ kind: null, level: 0, mist: true }), animMs, reducedMotion: true }, tileAt(5, 5), 'moving').sprites[0]?.o;
    expect(still(0)?.tMs).toBeUndefined();
    expect(still(0)?.variant).toBe(still(5000)?.variant);
  });

  it('starts neighbouring veils on different frames, so a field of mist does not line up into stripes', () => {
    const frames = new Set<number>();
    for (let x = 0; x < 8; x += 1) {
      const d = drawFluid({ spots: new Map([[index(x, 5, 2), { kind: TileKind.Open, fluid: { kind: null, level: 0, mist: true } }]]), animMs: 0, reducedMotion: true }, tileAt(x, 5), 'moving');
      frames.add(d.sprites[0]?.o.variant ?? -1);
    }
    expect(frames.size).toBeGreaterThan(1);
  });
});

/** A field of outdoor floor tiles, 40 × 40. */
const FIELD: LayerTile[] = Array.from({ length: 1600 }, (_v, n) => tileAt(n % 40, Math.floor(n / 40)));

describe('T-986 the weather layer draws T-955\'s rain, snow, storm and veils', () => {
  it('draws each state\'s WEATHER_FX sprites over the outdoor ground', () => {
    for (const [state, keys] of Object.entries(WEATHER_FX)) {
      const drawn = new Set<string>();
      if (state === 'storm') {
        let slot = 1;
        while (!stormStrikes(slot)) slot += 1;
        for (let k = 0; k < ISO_STORM_SLOT; k += 1) for (const s of drawSky({ spots: new Map(), weather: state, animMs: (slot * ISO_STORM_SLOT + k) * ISO_FRAME_MS }, FIELD).sprites) drawn.add(s.key);
      } else {
        for (let f = 0; f < 4; f += 1) for (const s of drawSky({ spots: new Map(), weather: state, animMs: f * ISO_FRAME_MS }, FIELD).sprites) drawn.add(s.key);
      }
      expect([...drawn].sort(), state).toEqual([...keys].sort());
    }
  });

  it('puts a veil on every ground tile, in the veil\'s own animation', () => {
    for (const [state, anim] of [['heatwave', 'shimmer'], ['cold_snap', 'rime']] as const) {
      const d = drawSky({ spots: new Map(), weather: state, animMs: 1000 }, FIELD);
      expect(d.sprites.length, state).toBe(FIELD.length);
      expect(d.sprites.every((s) => s.o.anim === anim && s.o.alpha === ISO_VEIL_ALPHA)).toBe(true);
    }
  });

  it('drops rain on one ground tile in ISO_RAIN_ONE_IN at a time, falling then splashing', () => {
    const counts: number[] = [];
    const anims = new Set<string>();
    for (let f = 0; f < ISO_RAIN_CYCLE * 2; f += 1) {
      const d = drawSky({ spots: new Map(), weather: 'rain', animMs: f * ISO_FRAME_MS }, FIELD);
      counts.push(d.sprites.length);
      for (const s of d.sprites) anims.add(s.o.anim ?? '');
    }
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(mean).toBeGreaterThan(FIELD.length / ISO_RAIN_ONE_IN / 2);
    expect(mean).toBeLessThan((FIELD.length / ISO_RAIN_ONE_IN) * 2);
    expect([...anims].sort()).toEqual(['fall', 'splash']);
    expect(ISO_RAIN_FALLING).toBeLessThan(ISO_RAIN_CYCLE);
  });

  it('draws the same weather for the same clock: a golden stays reproducible', () => {
    const a = drawSky({ spots: new Map(), weather: 'snow', animMs: 2375 }, FIELD);
    const b = drawSky({ spots: new Map(), weather: 'snow', animMs: 2375 }, FIELD);
    expect(a.sprites.map((s) => [s.x, s.y, s.o.variant])).toEqual(b.sprites.map((s) => [s.x, s.y, s.o.variant]));
    expect(a.sprites.length).toBeGreaterThan(0);
  });

  it('falls only outdoors and only on the ground: not under a roof, not in empty air', () => {
    const spots = new Map<number, Spot>();
    for (const t of FIELD) spots.set(t.i, t.x < 20 ? { outdoor: false } : { kind: TileKind.Open });
    // A lake's surface is ground.
    for (const t of FIELD) if (t.x >= 30) spots.set(t.i, { kind: TileKind.Open, fluid: { level: 7 } });
    for (const state of ['rain', 'snow', 'fog']) {
      for (let f = 0; f < 8; f += 1) {
        const d = drawSky({ spots, weather: state, animMs: f * ISO_FRAME_MS }, FIELD);
        // Particles land on their tile's diamond, within 16 px of its centre's x (100).
        expect(d.sprites.every((s) => s.x >= 100 - 24 && s.x <= 100 + 24)).toBe(true);
      }
      const veils = drawSky({ spots, weather: 'fog', animMs: 0 }, FIELD);
      expect(veils.sprites.length).toBe(FIELD.filter((t) => t.x >= 30).length);
    }
  });

  it('flashes the outdoors on a striking slot\'s stroke frame, and not otherwise (T-1185: the picture brightened, no wash drawn)', () => {
    let slot = 1;
    while (!stormStrikes(slot)) slot += 1;
    const at = (frame: number): Drawn => drawSky({ spots: new Map(), weather: 'storm', animMs: frame * ISO_FRAME_MS }, FIELD);
    const flashes = (frame: number): boolean => flashNow(context({ spots: new Map(), weather: 'storm', animMs: frame * ISO_FRAME_MS }, { sprites: [], ops: [] }));
    expect(flashes(slot * ISO_STORM_SLOT + ISO_FLASH_FRAME)).toBe(true);
    expect(at(slot * ISO_STORM_SLOT + ISO_FLASH_FRAME).ops.length).toBe(0);
    expect(flashes(slot * ISO_STORM_SLOT + ISO_FLASH_FRAME + 1)).toBe(false);
    let calm = 1;
    while (stormStrikes(calm)) calm += 1;
    expect(flashes(calm * ISO_STORM_SLOT + ISO_FLASH_FRAME)).toBe(false);
  });

  it('drops the particles, strikes and flash with Reduced motion, and keeps the veils on their first frame', () => {
    for (const state of ['rain', 'snow', 'storm']) {
      const d = drawSky({ spots: new Map(), weather: state, animMs: 0, reducedMotion: true }, FIELD);
      expect(d.sprites.length + d.ops.length, state).toBe(0);
    }
    const frost = drawSky({ spots: new Map(), weather: 'cold_snap', animMs: 0, reducedMotion: true }, FIELD);
    expect(frost.sprites.length).toBe(FIELD.length);
    expect(frost.sprites.every((s) => s.o.tMs === undefined && s.o.variant !== undefined)).toBe(true);
    expect(drawSky({ spots: new Map(), weather: 'clear', animMs: 500 }, FIELD).sprites).toEqual([]);
    expect(drawSky({ spots: new Map(), weather: null, animMs: 500 }, FIELD).sprites).toEqual([]);
  });
});

describe("T-1008 the stroke falls where 06's lightning strikes", () => {
  /** One renderer's frames: the same scene and readers, the clock and the weather moving on. */
  function sky(): { scene: { fluid: (i: number) => SceneFluid | null; weather: string | null }; frame: (animMs: number, reducedMotion?: boolean) => Drawn & { flash: boolean } } {
    const world: World = { spots: new Map() };
    const base = context(world, { sprites: [], ops: [] });
    const scene = { fluid: () => null, weather: 'storm' as string | null };
    const readers = base.readers;
    return {
      scene,
      frame: (animMs, reducedMotion = false) => {
        const out: Drawn = { sprites: [], ops: [] };
        const ctx = { ...context({ ...world, animMs, reducedMotion }, out), scene, readers } as unknown as LayerContext;
        const flash = flashNow(ctx);
        for (const t of FIELD) drawWeather(ctx, t, 'moving');
        return { ...out, flash };
      },
    };
  }
  /** A clock on which the storm's own strikes are calm for the next eight frames. */
  function calm(): number {
    let slot = 1;
    while (stormStrikes(slot) || stormStrikes(slot + 1)) slot += 1;
    return slot * ISO_STORM_SLOT * ISO_FRAME_MS;
  }

  it("draws a LightningStrike's stroke on its tile for four frames, and flashes on its stroke frame", () => {
    const s = sky();
    const t0 = calm();
    const tile = index(7, 9, 2);
    layerEvents(s.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile } as never]);
    for (let k = 0; k < ISO_STORM_SLOT; k += 1) {
      const d = s.frame(t0 + k * ISO_FRAME_MS);
      const strokes = d.sprites.filter((x) => x.key === 'fx:weather/storm');
      expect(strokes, `frame ${k}`).toHaveLength(1);
      expect(strokes[0]?.o).toMatchObject({ anim: 'strike', variant: k, steps: 0 });
      expect(d.flash, `frame ${k}`).toBe(k === ISO_FLASH_FRAME);
      expect(d.ops.filter((o) => o.kind === 'diamond'), `frame ${k}`).toEqual([]);
    }
    const after = s.frame(t0 + ISO_STORM_SLOT * ISO_FRAME_MS);
    expect(after.sprites.filter((x) => x.key === 'fx:weather/storm')).toEqual([]);
    expect(strikesOf(s.scene as unknown as SceneLayers).size).toBe(0);
  });

  it('draws it whatever the weather is by then, and none with Reduced motion', () => {
    const s = sky();
    s.scene.weather = null;
    layerEvents(s.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile: index(3, 3, 2) } as never]);
    expect(s.frame(1000).sprites.filter((x) => x.key === 'fx:weather/storm')).toHaveLength(1);
    const r = sky();
    layerEvents(r.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile: index(3, 3, 2) } as never]);
    const d = r.frame(0, true);
    expect(d.sprites.length + d.ops.length).toBe(0);
    expect(strikesOf(r.scene as unknown as SceneLayers).size).toBe(0);
  });

  it('play-test 7: drops a later strike with Reduced motion too, and starts one heard within a frame already drawn', () => {
    // Reduced motion's clock stands at 0: a second strike once kept its NaN start and threw on every frame.
    const r = sky();
    layerEvents(r.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile: index(3, 3, 2) } as never]);
    r.frame(0, true);
    layerEvents(r.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile: index(4, 4, 2) } as never]);
    const d = r.frame(0, true);
    expect(d.sprites.length + d.ops.length).toBe(0);
    expect(strikesOf(r.scene as unknown as SceneLayers).size).toBe(0);
    const s = sky();
    const t0 = calm();
    s.frame(t0);
    layerEvents(s.scene as unknown as SceneLayers, [{ type: 'LightningStrike', tile: index(5, 5, 2) } as never]);
    const again = s.frame(t0).sprites.filter((x) => x.key === 'fx:weather/storm');
    expect(again).toHaveLength(1);
    expect(again[0]?.o).toMatchObject({ anim: 'strike', variant: 0 });
  });
});
