/**
 * The weather layer of the graphical map (23 § Graphical mode › Fluids, fire and weather): rain and
 * snow over the outdoor ground in view, the storm's strikes and flash, the fog's banks, and the
 * heatwave and cold-snap veils, in the moving pass. The sprites are T-955's, as `WEATHER_FX` names
 * them for 06's weather state (`art/effects.ts`); the night, gloom and fog steps are the renderer's
 * lighting (`light.ts`), already in every layer's key.
 *
 * The weather falls on the **ground**: a tile the cut shows (not a block) under the open sky
 * (`isOutdoor`) that is not empty air, so each column takes it once, where it lands: a floor, a
 * ramp, stairs, the ground under a plant or a boulder, or a liquid's surface (lifted by its height).
 *
 * - **Rain**: one ground tile in {@link ISO_RAIN_ONE_IN} carries a drop at a time, one in
 *   {@link ISO_STORM_RAIN_ONE_IN} in a storm (the graphical map's own density: glyph mode keeps
 *   `PARTICLE_ONE_IN`). A tile's drop lives {@link ISO_RAIN_CYCLE} sprite frames (`ISO_FRAME_MS`
 *   each): it falls {@link ISO_RAIN_FALL_PX} px for the first {@link ISO_RAIN_FALLING} frames (`fall`)
 *   and splashes for the rest (`splash`, 3 frames). Whether a tile has a drop in a cycle is the hash
 *   of the tile and the cycle (23 § Animation's hash, so a golden stays reproducible); each tile's
 *   cycle starts at its own offset, so the drops do not fall in step, and lands at a point of the
 *   diamond its hash picks.
 * - **Snow**: the same, one tile in {@link ISO_SNOW_ONE_IN}, with a slower cycle
 *   ({@link ISO_SNOW_CYCLE} frames), the flake drifting down {@link ISO_SNOW_FALL_PX} px and turning
 *   through its four `fall` frames.
 * - **Storm**: the presentation clock is cut in slots of {@link ISO_STORM_SLOT} frames; one slot in
 *   {@link ISO_STORM_ONE_IN}, by the slot's hash, strikes: the stroke (`strike`, its four frames through
 *   the slot) lands on the ground tiles whose hash picks them, one in {@link ISO_STRIKE_ONE_IN}, and on
 *   the stroke's frame the outdoors flashes ({@link flashNow}): the renderer lists the outdoor tiles'
 *   pictures (`DrawList.flash`) and the backend adds the drawn picture over itself there
 *   (`ISO_FLASH_GAIN`), so the ground, the goods, the furniture and the trees brighten together.
 * - **Lightning** (06's `LightningStrike`, heard through `layer-events.ts`): the stroke falls on
 *   the strike's tile through its four frames from the first frame after the event, and the
 *   outdoors flashes on its stroke frame, as a storm's own strike does, so the stroke
 *   meets the fire 05 may light there. The renderer remembers each strike until its frames are
 *   done; one heard with Reduced motion is dropped.
 * - **Fog**: soft banks, not a pattern: each ground tile carries a puff (`fx:fog/bank`, a round of
 *   mist two tiles across fading smoothly to its rim), tinted pale and as opaque (between the two of
 *   {@link ISO_FOG_ALPHA}) as a noise field sampled in world space is thick there, its cells
 *   {@link ISO_FOG_BANK_TILES} tiles across; neighbouring puffs overlap, so the banks lie soft over
 *   several tiles. The field drifts {@link ISO_FOG_DRIFT} tiles each veil frame; with Reduced motion
 *   it stands still. The puff is darkened by the night as the ground is.
 * - **Veils** (heatwave, cold snap): one per ground tile, drawn as the fluids layer draws mist
 *   (`veil`): thin, drifting slowly, each tile from its own frame.
 *
 * With Reduced motion no particle, strike or flash is drawn, each veil keeps one frame and the fog
 * stands still.
 */

import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import {
  ISO_FLASH_FRAME,
  ISO_FOG_ALPHA,
  ISO_MERE_BANK_ALPHA,
  ISO_MERE_MIST_ALPHA,
  ISO_MERE_WISP_ALPHA,
  ISO_FOG_BANK_TILES,
  ISO_FOG_DRIFT,
  ISO_FRAME_MS,
  ISO_RAIN_CYCLE,
  ISO_RAIN_FALL_PX,
  ISO_RAIN_FALLING,
  ISO_RAIN_ONE_IN,
  ISO_SNOW_CYCLE,
  ISO_SNOW_FALL_PX,
  ISO_SNOW_ONE_IN,
  ISO_STORM_ONE_IN,
  ISO_STORM_RAIN_ONE_IN,
  ISO_STORM_SLOT,
  ISO_STRIKE_ONE_IN,
  ISO_TILE_H,
  ISO_TILE_W,
  ISO_VEIL_SLOW,
} from '../../constants';
import type { Rgb } from '../../palette';
import type { SceneLayers } from '../../scene/scene';
import { WEATHER_FX } from '../../sprites/art/effects';
import { fluidHeightPx } from '../../sprites/art/fluids';
import { registerEventRule } from '../layer-events';
import { shadeOf } from '../draw-list';
import { pass8Switch } from '../look-switch';
import { worldDelta } from '../projection';
import type { LayerContext, LayerPass, LayerTile, TileSet } from '../renderer';
import { veil } from './fluids';

/** The fog's wash, before the night darkens it. */
const FOG = 0xd8dce4;

/** The strikes heard, for one renderer (one scene): each tile's first frame on the clock, NaN until a frame sees it. */
interface Sky {
  map: unknown;
  readonly strikes: Map<TileIndex, number>;
  /** The clock of the frame the strikes were last brought up to, and whether one flashes in it. */
  at: number;
  flash: boolean;
}

const skies = new WeakMap<SceneLayers, Sky>();

function skyOf(scene: SceneLayers): Sky {
  let sky = skies.get(scene);
  if (sky === undefined) {
    sky = { map: null, strikes: new Map(), at: Number.NaN, flash: false };
    skies.set(scene, sky);
  }
  return sky;
}

registerEventRule((scene, events) => {
  for (const e of events) if (e.type === 'LightningStrike' && typeof e['tile'] === 'number') skyOf(scene).strikes.set(e['tile'] as TileIndex, Number.NaN);
});

/** The strikes of 06 the renderer of `scene` remembers, by tile, with their first frame's clock (for the tests). */
export function strikesOf(scene: SceneLayers): ReadonlyMap<TileIndex, number> {
  return skies.get(scene)?.strikes ?? new Map();
}

/**
 * Bring the strikes up to this frame's clock once: a new strike starts now; one whose four frames
 * are done (or whose clock ran back) goes; with Reduced motion every one goes. Answers the sky.
 */
function strikesNow(ctx: LayerContext): Sky {
  const sky = skyOf(ctx.scene);
  if (sky.map !== ctx.readers.map) {
    if (sky.map !== null) sky.strikes.clear();
    sky.map = ctx.readers.map;
  }
  if (sky.strikes.size === 0) return sky;
  // Reduced motion's clock stands still, so every strike goes as it is heard, not only the first frame's.
  if (ctx.reducedMotion) {
    sky.strikes.clear();
    sky.flash = false;
    return sky;
  }
  // A strike heard since the last look starts on this clock, even in a frame already brought up to it.
  for (const [tile, start] of sky.strikes) if (Number.isNaN(start)) sky.strikes.set(tile, ctx.animMs);
  if (sky.at === ctx.animMs) return sky;
  sky.at = ctx.animMs;
  sky.flash = false;
  for (const [tile, start] of sky.strikes) {
    const k = Math.floor((ctx.animMs - start) / ISO_FRAME_MS);
    if (k < 0 || k >= ISO_STORM_SLOT) sky.strikes.delete(tile);
    else if (k === ISO_FLASH_FRAME) sky.flash = true;
  }
  return sky;
}

/** A hash of whole numbers to 32 bits: the tile and a slot of the clock. */
export function weatherHash(x: number, y: number, z: number, slot: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(z + 1, 83492791) ^ Math.imul(slot + 1, 2654435761 | 0);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

/** Whether the weather lands on a tile: outdoors, and not empty air. */
export function isGround(ctx: LayerContext, i: TileIndex): boolean {
  const map = ctx.readers.map;
  if (!map.isOutdoor(i)) return false;
  if (map.kindAt(i) !== TileKind.Open) return true;
  const f = ctx.scene.fluid(i);
  return f !== null && f.kind !== null && f.level > 0;
}

/** World px y of a ground tile's surface: its floor plane, lifted by a liquid's height. */
export function groundY(ctx: LayerContext, tile: LayerTile): number {
  const f = ctx.scene.fluid(tile.i);
  return tile.sy - (f !== null && f.kind !== null && !f.frozen ? fluidHeightPx(f.level) : 0);
}

/** Where a particle lands on a tile, px from its top centre: a point of the diamond picked by its hash. */
function landing(h: number): { dx: number; dy: number } {
  const a = ((h >>> 4) & 0xff) / 255 - 0.5;
  const b = ((h >>> 12) & 0xff) / 255 - 0.5;
  // Within the inner half of the diamond, so a drop never lands on the tile's edge.
  return { dx: Math.round((a - b) * (ISO_TILE_W / 2) * 0.9), dy: Math.round((a + b) * (ISO_TILE_H / 2) * 0.9) };
}

/** Whether a storm slot strikes. */
export function stormStrikes(slot: number): boolean {
  return weatherHash(0, 0, 0, slot) % ISO_STORM_ONE_IN === 0;
}

/** No tile: a set the renderer can list (T-1115), so with no weather it asks none of the cut's tiles. */
const NOWHERE: ReadonlySet<TileIndex> = new Set();
const NOWHERE_ASKED: TileSet = { has: () => false };

/**
 * Where this layer may draw in the moving pass (`MovingTilesFn`): the ground in view while the
 * weather shows or a strike heard plays (its flash lights every ground tile), else nowhere.
 */
export function weatherTiles(ctx: LayerContext): TileSet | null {
  const sky = strikesNow(ctx);
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  if ((keys === undefined || keys.length === 0) && sky.strikes.size === 0 && ctx.scene.misty) return { has: (i) => ctx.scene.mist(i) !== null };
  return (keys === undefined || keys.length === 0) && sky.strikes.size === 0 ? (pass8Switch.keysOff ? NOWHERE_ASKED : NOWHERE) : null;
}

export function drawWeather(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const sky = strikesNow(ctx);
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  const heard = sky.strikes.size > 0;
  const mist = ctx.scene.misty ? ctx.scene.mist(tile.i) : null;
  if ((keys === undefined || keys.length === 0) && !heard && mist === null) return;
  if (!isGround(ctx, tile.i)) return;
  const gx = tile.sx;
  const gy = groundY(ctx, tile);
  const frame = Math.floor(ctx.animMs / ISO_FRAME_MS);
  // 18 § Mist nights: the mist on the black mere, in banks as the fog's.
  if (mist !== null) {
    if (gy !== tile.sy) mistOver(ctx, tile, gy, mist === 'haze' ? ISO_MERE_MIST_ALPHA : ISO_MERE_WISP_ALPHA);
    else if (mist === 'haze') fogBank(ctx, tile, gx, gy, ctx.palette.color('mere_mist'), ISO_MERE_BANK_ALPHA, MERE_MIST_LIFT);
  }
  for (const key of keys ?? []) {
    if (key === 'fx:weather/rain') {
      if (!ctx.reducedMotion) rain(ctx, tile, gx, gy, frame, state === 'storm' ? ISO_STORM_RAIN_ONE_IN : ISO_RAIN_ONE_IN);
    } else if (key === 'fx:weather/snow') {
      if (!ctx.reducedMotion) snow(ctx, tile, gx, gy, frame);
    } else if (key === 'fx:fog/bank') {
      fogBank(ctx, tile, gx, gy, FOG, ISO_FOG_ALPHA, 1);
    } else if (key === 'fx:weather/storm') {
      if (!ctx.reducedMotion) storm(ctx, tile, gx, gy, frame);
    } else {
      veil(ctx, tile, key, gx, gy);
    }
  }
  const start = heard ? sky.strikes.get(tile.i) : undefined;
  if (start !== undefined) ctx.sprite(tile, 'fx:weather/storm', gx, gy, { anim: 'strike', variant: Math.floor((ctx.animMs - start) / ISO_FRAME_MS), steps: 0 });
}

/**
 * Whether the outdoors flashes this frame: the stroke's frame of a strike of 06 heard, or of a
 * storm's own striking slot. Never with Reduced motion.
 */
export function flashNow(ctx: LayerContext): boolean {
  if (ctx.reducedMotion) return false;
  const sky = strikesNow(ctx);
  if (sky.strikes.size > 0 && sky.flash) return true;
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  if (keys === undefined || !keys.includes('fx:weather/storm')) return false;
  const frame = Math.floor(ctx.animMs / ISO_FRAME_MS);
  const slot = Math.floor(frame / ISO_STORM_SLOT);
  return stormStrikes(slot) && frame - slot * ISO_STORM_SLOT === ISO_FLASH_FRAME;
}

/** The particle of a tile in its current cycle, or null: its frame within the cycle and its landing point. */
function particle(tile: LayerTile, frame: number, cycle: number, oneIn: number): { k: number; dx: number; dy: number } | null {
  const offset = weatherHash(tile.x, tile.y, tile.z, -1) % cycle;
  const t = frame + offset;
  const slot = Math.floor(t / cycle);
  const h = weatherHash(tile.x, tile.y, tile.z, slot);
  if (h % oneIn !== 0) return null;
  return { k: t - slot * cycle, ...landing(h) };
}

function rain(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number, oneIn: number): void {
  const p = particle(tile, frame, ISO_RAIN_CYCLE, oneIn);
  if (p === null) return;
  const x = gx + p.dx;
  const y = gy + p.dy;
  if (p.k < ISO_RAIN_FALLING) {
    const up = Math.round((ISO_RAIN_FALL_PX * (ISO_RAIN_FALLING - 1 - p.k)) / (ISO_RAIN_FALLING - 1));
    ctx.sprite(tile, 'fx:weather/rain', x + Math.round(up / 6), y - up, { anim: 'fall' });
    return;
  }
  ctx.sprite(tile, 'fx:weather/rain', x, y, { anim: 'splash', variant: p.k - ISO_RAIN_FALLING });
}

function snow(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): void {
  const p = particle(tile, frame, ISO_SNOW_CYCLE, ISO_SNOW_ONE_IN);
  if (p === null) return;
  const up = Math.round((ISO_SNOW_FALL_PX * (ISO_SNOW_CYCLE - 1 - p.k)) / (ISO_SNOW_CYCLE - 1));
  ctx.sprite(tile, 'fx:weather/snow', gx + p.dx, gy + p.dy - up - 1, { anim: 'fall', variant: p.k });
}

/** A storm's own strike now and then: its stroke on the tiles its slot picks. */
function storm(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): void {
  const slot = Math.floor(frame / ISO_STORM_SLOT);
  if (!stormStrikes(slot)) return;
  const k = frame - slot * ISO_STORM_SLOT;
  if (weatherHash(tile.x, tile.y, tile.z, slot) % ISO_STRIKE_ONE_IN === 0) ctx.sprite(tile, 'fx:weather/storm', gx, gy, { anim: 'strike', variant: k, steps: 0 });
}

/** A lattice value of the fog's noise field, 0 … 1. */
function lattice(x: number, y: number, octave: number): number {
  return (weatherHash(x, y, octave, -7) & 0xffff) / 0xffff;
}

/** The fog's value noise at world tiles `(x, y)`, cells `size` tiles across, smoothly interpolated: 0 … 1. */
function noise(x: number, y: number, size: number, octave: number): number {
  const fx = x / size;
  const fy = y / size;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const sx = fx - x0;
  const sy = fy - y0;
  const ex = sx * sx * (3 - 2 * sx);
  const ey = sy * sy * (3 - 2 * sy);
  const a = lattice(x0, y0, octave) + (lattice(x0 + 1, y0, octave) - lattice(x0, y0, octave)) * ex;
  const b = lattice(x0, y0 + 1, octave) + (lattice(x0 + 1, y0 + 1, octave) - lattice(x0, y0 + 1, octave)) * ex;
  return a + (b - a) * ey;
}

/**
 * The fog's thickness at world tiles `(x, y)` on level `z` at drift `d` (tiles the field has moved):
 * two octaves of the noise, stretched so the banks stand apart with thin air between, 0 … 1.
 */
export function fogDensity(x: number, y: number, z: number, d: number): number {
  const n = 0.75 * noise(x - d, y - d * 0.5, ISO_FOG_BANK_TILES, z) + 0.25 * noise(x - d * 1.6, y + d * 0.3, ISO_FOG_BANK_TILES / 2, z + 101);
  return Math.min(1, Math.max(0, (n - 0.15) / 0.7));
}

/** How many lighting steps the mere's mist stands out of the dark by. */
const MERE_MIST_LIFT = 2;

/** The tile's corners from its middle, in view tiles: top, right, bottom, left as drawn. */
const CORNERS: readonly (readonly [number, number])[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

/**
 * The mere's mist over one tile of its water: the fog's field laid on the surface and blended from
 * the tile's corners, so the water lies under one mist with no seam, and none of it reaches past the
 * tile (what overlaps a puff is drawn again over it, the bank's walls over the raised water before them).
 */
function mistOver(ctx: LayerContext, tile: LayerTile, gy: number, [lo, hi]: readonly [number, number]): void {
  const d = fogDrift(ctx);
  const at = (k: number): number => {
    const [du, dv] = CORNERS[k] as readonly [number, number];
    const { dx, dy } = worldDelta(du, dv, ctx.turn);
    return Math.max(0, lo + (hi - lo) * fogDensity(tile.x + 0.5 + dx, tile.y + 0.5 + dy, tile.z, d)) / hi;
  };
  const shade = shadeOf(at(0), at(1), at(2), at(3));
  if (shade === null) return;
  ctx.push({ kind: 'diamond', x: tile.sx, y: gy, w: ISO_TILE_W, h: ISO_TILE_H, color: ctx.palette.dim(ctx.palette.color('mere_mist'), Math.max(0, tile.steps - MERE_MIST_LIFT)), alpha: hi, fill: true, shade });
}

/** How far the fog's field has drifted, tiles; 0 with Reduced motion. */
function fogDrift(ctx: LayerContext): number {
  return ctx.reducedMotion ? 0 : Math.floor(ctx.animMs / (ISO_FRAME_MS * ISO_VEIL_SLOW)) * ISO_FOG_DRIFT;
}

/** The fog or the mere's mist over one ground tile, `lit` steps out of the dark: a puff at its place, as thick as the field is there (none where the air is clear). */
function fogBank(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, tint: Rgb, [lo, hi]: readonly [number, number], lit: number): void {
  const d = fogDrift(ctx);
  // Whole 32nds, so a frame whose field has not moved draws the same ops.
  const alpha = Math.round((lo + (hi - lo) * fogDensity(tile.x + 0.5, tile.y + 0.5, tile.z, d)) * 32) / 32;
  if (alpha <= 0) return;
  // The puff is darkened by the night and a gloomy day, not by the fog's own step.
  ctx.sprite(tile, 'fx:fog/bank', gx, gy, { tint, alpha, steps: Math.max(0, tile.steps - lit) });
}
