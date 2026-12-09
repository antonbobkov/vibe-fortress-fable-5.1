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
 *   A tile's drop lives {@link RAIN_CYCLE} sprite frames (`ISO_FRAME_MS` each): it falls
 *   {@link RAIN_FALL_PX} px for the first {@link RAIN_FALLING} frames (`fall`) and splashes for the
 *   rest (`splash`, 3 frames). Whether a tile has a drop in a cycle is the hash of the tile and the
 *   cycle (23 § Animation's hash, so a golden stays reproducible); each tile's cycle starts at its
 *   own offset, so the drops do not fall in step, and lands at a point of the diamond its hash picks.
 * - **Snow**: the same with a slower cycle ({@link SNOW_CYCLE} frames), the flake drifting down
 *   {@link SNOW_FALL_PX} px and turning through its four `fall` frames.
 * - **Storm**: the presentation clock is cut in slots of {@link STORM_SLOT} frames; one slot in
 *   {@link STORM_ONE_IN}, by the slot's hash, strikes: the stroke (`strike`, its four frames through
 *   the slot) lands on the ground tiles whose hash picks them, one in {@link STRIKE_ONE_IN}, and on
 *   the stroke's frame the whole outdoor ground flashes white ({@link FLASH_ALPHA}).
 * - **Veils** (fog, heatwave, cold snap): one per ground tile, drawn as the fluids layer draws
 *   mist (`veil`): thin, drifting slowly, each tile from its own frame.
 *
 * With Reduced motion no particle, strike or flash is drawn, and each veil keeps one frame.
 */

import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { ISO_FRAME_MS, ISO_TILE_H, ISO_TILE_W } from '../../constants';
import { PARTICLE_ONE_IN } from '../../environment';
import { WEATHER_FX } from '../../sprites/art/effects';
import { fluidHeightPx } from '../../sprites/art/fluids';
import type { LayerContext, LayerPass, LayerTile, TileSet } from '../renderer';
import { veil } from './fluids';

/** A drop's life in sprite frames, and the frames of it spent falling (the rest splash). */
export const RAIN_CYCLE = 8;
export const RAIN_FALLING = 5;
/** How far a drop falls, world px at zoom 1. */
export const RAIN_FALL_PX = 36;
/** A flake's life in sprite frames, and how far it drifts down. */
export const SNOW_CYCLE = 16;
export const SNOW_FALL_PX = 40;
/** A storm slot's length in sprite frames (the stroke's four), one slot in this many strikes, and one ground tile in this many takes the stroke. */
export const STORM_SLOT = 4;
export const STORM_ONE_IN = 12;
export const STRIKE_ONE_IN = 256;
/** The stroke's frame that flashes the outdoors, and how white. */
export const FLASH_FRAME = 1;
export const FLASH_ALPHA = 0.45;

const WHITE = 0xffffff;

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
  return weatherHash(0, 0, 0, slot) % STORM_ONE_IN === 0;
}

const NOWHERE: TileSet = { has: () => false };

/** Where this layer may draw in the moving pass (`MovingTilesFn`): the ground in view while the weather shows, else nowhere. */
export function weatherTiles(ctx: LayerContext): TileSet | null {
  const state = ctx.scene.weather;
  const keys = state === null ? undefined : WEATHER_FX[state];
  return keys === undefined || keys.length === 0 ? NOWHERE : null;
}

export function drawWeather(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const state = ctx.scene.weather;
  if (state === null) return;
  const keys = WEATHER_FX[state];
  if (keys === undefined || keys.length === 0) return;
  if (!isGround(ctx, tile.i)) return;
  const f = ctx.scene.fluid(tile.i);
  const lift = f !== null && f.kind !== null && !f.frozen ? fluidHeightPx(f.level) : 0;
  const gx = tile.sx;
  const gy = tile.sy - lift;
  const frame = Math.floor(ctx.animMs / ISO_FRAME_MS);
  for (const key of keys) {
    if (key === 'fx:weather/rain') {
      if (!ctx.reducedMotion) rain(ctx, tile, gx, gy, frame);
    } else if (key === 'fx:weather/snow') {
      if (!ctx.reducedMotion) snow(ctx, tile, gx, gy, frame);
    } else if (key === 'fx:weather/storm') {
      if (!ctx.reducedMotion) storm(ctx, tile, gx, gy, frame);
    } else {
      veil(ctx, tile, key, gx, gy);
    }
  }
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
  const p = particle(tile, frame, RAIN_CYCLE);
  if (p === null) return;
  const x = gx + p.dx;
  const y = gy + p.dy;
  if (p.k < RAIN_FALLING) {
    const up = Math.round((RAIN_FALL_PX * (RAIN_FALLING - 1 - p.k)) / (RAIN_FALLING - 1));
    ctx.sprite(tile, 'fx:weather/rain', x + Math.round(up / 6), y - up, { anim: 'fall' });
    return;
  }
  ctx.sprite(tile, 'fx:weather/rain', x, y, { anim: 'splash', variant: p.k - RAIN_FALLING });
}

function snow(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): void {
  const p = particle(tile, frame, SNOW_CYCLE);
  if (p === null) return;
  const up = Math.round((SNOW_FALL_PX * (SNOW_CYCLE - 1 - p.k)) / (SNOW_CYCLE - 1));
  ctx.sprite(tile, 'fx:weather/snow', gx + p.dx, gy + p.dy - up - 1, { anim: 'fall', variant: p.k });
}

function storm(ctx: LayerContext, tile: LayerTile, gx: number, gy: number, frame: number): void {
  const slot = Math.floor(frame / STORM_SLOT);
  if (!stormStrikes(slot)) return;
  const k = frame - slot * STORM_SLOT;
  if (weatherHash(tile.x, tile.y, tile.z, slot) % STRIKE_ONE_IN === 0) ctx.sprite(tile, 'fx:weather/storm', gx, gy, { anim: 'strike', variant: k, steps: 0 });
  if (k === FLASH_FRAME) ctx.push({ kind: 'diamond', x: gx, y: gy, w: ISO_TILE_W, h: ISO_TILE_H, color: WHITE, alpha: FLASH_ALPHA, fill: true });
}
