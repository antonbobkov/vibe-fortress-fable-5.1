/**
 * The weather layer of the graphical map (23 § Graphical mode › Fluids, fire and weather): rain and
 * snow over the outdoor ground in view, the storm's strikes and flash, and the fog, heatwave and
 * cold-snap veils, in the moving pass. The sprites are T-955's, as `WEATHER_FX` names them for 06's
 * weather state (`art/effects.ts`); the night and fog steps are the renderer's lighting, already in
 * every layer's key.
 *
 * The weather falls on the **ground**: a tile the cut shows (not a block) under the open sky
 * (`isOutdoor`) that is not empty air, so each column takes it once, where it lands: a floor, a
 * ramp, stairs, the ground under a plant or a boulder, or a liquid's surface (lifted by its height).
 *
 * - **Rain** (and the storm's rain): one ground tile in `PARTICLE_ONE_IN` carries a drop at a time.
 *   A tile's drop lives {@link ISO_RAIN_CYCLE} sprite frames (`ISO_FRAME_MS` each): it falls
 *   {@link ISO_RAIN_FALL_PX} px for the first {@link ISO_RAIN_FALLING} frames (`fall`) and splashes for the
 *   rest (`splash`, 3 frames). Whether a tile has a drop in a cycle is the hash of the tile and the
 *   cycle (23 § Animation's hash, so a golden stays reproducible); each tile's cycle starts at its
 *   own offset, so the drops do not fall in step, and lands at a point of the diamond its hash picks.
 * - **Snow**: the same with a slower cycle ({@link ISO_SNOW_CYCLE} frames), the flake drifting down
 *   {@link ISO_SNOW_FALL_PX} px and turning through its four `fall` frames.
 * - **Storm**: the presentation clock is cut in slots of {@link ISO_STORM_SLOT} frames; one slot in
 *   {@link ISO_STORM_ONE_IN}, by the slot's hash, strikes: the stroke (`strike`, its four frames through
 *   the slot) lands on the ground tiles whose hash picks them, one in {@link ISO_STRIKE_ONE_IN}, and on
 *   the stroke's frame the whole outdoor ground flashes white ({@link ISO_FLASH_ALPHA}).
 * - **Lightning** (06's `LightningStrike`, heard through `layer-events.ts`): the stroke falls on
 *   the strike's tile through its four frames from the first frame after the event, and the
 *   outdoor ground flashes white on its stroke frame, as a storm's own strike does, so the stroke
 *   meets the fire 05 may light there. The renderer remembers each strike until its frames are
 *   done; one heard with Reduced motion is dropped.
 * - **Veils** (fog, heatwave, cold snap): one per ground tile, drawn as the fluids layer draws
 *   mist (`veil`): thin, drifting slowly, each tile from its own frame.
 *
 * With Reduced motion no particle, strike or flash is drawn, and each veil keeps one frame.
 */

import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import {
  ISO_FLASH_ALPHA,
  ISO_FLASH_FRAME,
  ISO_FRAME_MS,
  ISO_RAIN_CYCLE,
  ISO_RAIN_FALL_PX,
  ISO_RAIN_FALLING,
  ISO_SNOW_CYCLE,
  ISO_SNOW_FALL_PX,
  ISO_STORM_ONE_IN,
  ISO_STORM_SLOT,
  ISO_STRIKE_ONE_IN,
  ISO_TILE_H,
  ISO_TILE_W,
} from '../../constants';
import { PARTICLE_ONE_IN } from '../../environment';
import type { SceneLayers } from '../../scene/scene';
import { WEATHER_FX } from '../../sprites/art/effects';
import { fluidHeightPx } from '../../sprites/art/fluids';
import { registerEventRule } from '../layer-events';
import type { LayerContext, LayerPass, LayerTile, TileSet } from '../renderer';
import { veil } from './fluids';

const WHITE = 0xffffff;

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
  if (sky.strikes.size === 0 || sky.at === ctx.animMs) return sky;
  sky.at = ctx.animMs;
  sky.flash = false;
  for (const [tile, start] of sky.strikes) {
    if (ctx.reducedMotion) {
      sky.strikes.delete(tile);
      continue;
    }
    if (Number.isNaN(start)) sky.strikes.set(tile, ctx.animMs);
    const k = Number.isNaN(start) ? 0 : Math.floor((ctx.animMs - start) / ISO_FRAME_MS);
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

const NOWHERE: TileSet = { has: () => false };

/**
 * Where this layer may draw in the moving pass (`MovingTilesFn`): the ground in view while the
 * weather shows or a strike heard plays (its flash lights every ground tile), else nowhere.
 */
export function weatherTiles(ctx: LayerContext): TileSet | null {
  const sky = strikesNow(ctx);
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  return (keys === undefined || keys.length === 0) && sky.strikes.size === 0 ? NOWHERE : null;
}

export function drawWeather(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const sky = strikesNow(ctx);
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  const heard = sky.strikes.size > 0;
  if ((keys === undefined || keys.length === 0) && !heard) return;
  if (!isGround(ctx, tile.i)) return;
  const f = ctx.scene.fluid(tile.i);
  const lift = f !== null && f.kind !== null && !f.frozen ? fluidHeightPx(f.level) : 0;
  const gx = tile.sx;
  const gy = tile.sy - lift;
  const frame = Math.floor(ctx.animMs / ISO_FRAME_MS);
  let flash = heard && sky.flash;
  for (const key of keys ?? []) {
    if (key === 'fx:weather/rain') {
      if (!ctx.reducedMotion) rain(ctx, tile, gx, gy, frame);
    } else if (key === 'fx:weather/snow') {
      if (!ctx.reducedMotion) snow(ctx, tile, gx, gy, frame);
    } else if (key === 'fx:weather/storm') {
      if (!ctx.reducedMotion) flash = storm(ctx, tile, gx, gy, frame) || flash;
    } else {
      veil(ctx, tile, key, gx, gy);
    }
  }
  const start = heard ? sky.strikes.get(tile.i) : undefined;
  if (start !== undefined) ctx.sprite(tile, 'fx:weather/storm', gx, gy, { anim: 'strike', variant: Math.floor((ctx.animMs - start) / ISO_FRAME_MS), steps: 0 });
  if (flash) ctx.push({ kind: 'diamond', x: gx, y: gy, w: ISO_TILE_W, h: ISO_TILE_H, color: WHITE, alpha: ISO_FLASH_ALPHA, fill: true });
}

/** The particle of a tile in its current cycle, or null: its frame within the cycle and its landing point. */
function particle(tile: LayerTile, frame: number, cycle: number): { k: number; dx: number; dy: number } | null {
  const offset = weatherHash(tile.x, tile.y, tile.z, -1) % cycle;
  const t = frame + offset;
  const slot = Math.floor(t / cycle);
  const h = weatherHash(tile.x, tile.y, tile.z, slot);
  if (h % PARTICLE_ONE_IN !== 0) return null;
  return { k: t - slot * cycle, ...landing(h) };
}

function rain(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): void {
  const p = particle(tile, frame, ISO_RAIN_CYCLE);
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
  const p = particle(tile, frame, ISO_SNOW_CYCLE);
  if (p === null) return;
  const up = Math.round((ISO_SNOW_FALL_PX * (ISO_SNOW_CYCLE - 1 - p.k)) / (ISO_SNOW_CYCLE - 1));
  ctx.sprite(tile, 'fx:weather/snow', gx + p.dx, gy + p.dy - up - 1, { anim: 'fall', variant: p.k });
}

/** A storm's own strike now and then: its stroke on the tiles its slot picks; answers whether the outdoors flashes this frame. */
function storm(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): boolean {
  const slot = Math.floor(frame / ISO_STORM_SLOT);
  if (!stormStrikes(slot)) return false;
  const k = frame - slot * ISO_STORM_SLOT;
  if (weatherHash(tile.x, tile.y, tile.z, slot) % ISO_STRIKE_ONE_IN === 0) ctx.sprite(tile, 'fx:weather/storm', gx, gy, { anim: 'strike', variant: k, steps: 0 });
  return k === ISO_FLASH_FRAME;
}
