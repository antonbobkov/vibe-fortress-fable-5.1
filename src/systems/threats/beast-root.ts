/**
 * 18 § Great beasts, old root's two ways: where it walks a wood grows after it (`sows`), and fire takes it (`catches`).
 */

import { C, type BeastVisit } from '@core/components';
import { FLUID_WADE_LEVEL } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { positionOf } from './ai';
import { inOpen, type Beast } from './beast-aims';
import { greatBeastRow } from './beast-schedule';
import { BEAST_ALIGHT_TICKS, BEAST_SOW_TILES } from './constants';
import { wetWeather } from './wreck';

/** Every `BEAST_SOW_TILES` tiles it has walked it leaves a sapling: 07 plants it where one can stand. */
export function sow(b: Beast): void {
  const { ctx, visit, row, pos } = b;
  if (row.manner?.includes('sows') !== true || visit.trod?.tile === pos) return;
  const steps = (visit.trod?.steps ?? 0) + 1;
  visit.trod = { tile: pos, steps: steps % BEAST_SOW_TILES };
  if (steps >= BEAST_SOW_TILES) ctx.emit({ type: 'SaplingSown', tile: pos, id: b.id });
}

function visitOf(ctx: TickContext, id: EntityId): BeastVisit | undefined {
  const H = ctx.world.entities.get(id, C.Hostile);
  return H === undefined ? undefined : ctx.world.entities.get(H.partyId, C.Party)?.beast;
}

/** Fire has touched one that `catches`, a bolt's, a blade's, a rune's or a burning tile's: it burns for `BEAST_ALIGHT_TICKS`. Its own fire does not feed itself. */
export function beastCatches(ctx: TickContext, id: EntityId, struck: boolean): void {
  const visit = visitOf(ctx, id);
  if (visit === undefined || greatBeastRow(ctx.registry, visit.species)?.manner?.includes('catches') !== true || wetWeather(ctx)) return;
  // What burns it now may be the last of the fire it stood in when it went out.
  if (!struck && visit.alight !== undefined && ctx.tick < visit.alight + 2 * BEAST_ALIGHT_TICKS) return;
  visit.alight = ctx.tick;
}

/** Alight, it sets the ground under it on fire as it goes, under the open sky; rain and water put it out. */
export function smoulder(b: Beast): void {
  const { ctx, visit, id } = b;
  if (visit.alight === undefined || ctx.tick - visit.alight >= BEAST_ALIGHT_TICKS) return;
  const tile = positionOf(id, ctx);
  const { map } = ctx.world;
  if (wetWeather(ctx) || map.fluidLevelAt(tile) >= FLUID_WADE_LEVEL) {
    visit.alight = ctx.tick - BEAST_ALIGHT_TICKS;
    return;
  }
  if (inOpen(ctx, tile) && !map.hasFlag(tile, TileFlag.Burning)) ctx.emit({ type: 'TileIgnited', tile, dwarfId: 0, set: true });
}
