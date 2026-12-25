/** What a place of a tale is dressed with (`scene/dress.ts`): drawn on its floor, before the items; the flames in the moving pass. */

import type { TileIndex } from '@core/types';
import { ISO_LEVEL_PX } from '../../constants';
import { type DressThing, dressOf } from '../../scene/dress';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

const NONE: ReadonlyMap<TileIndex, readonly DressThing[]> = new Map();

function draw(ctx: LayerContext, tile: LayerTile, thing: DressThing, rise: number): void {
  ctx.flat(thing.flat === true && rise === 0);
  ctx.sprite(tile, thing.key, tile.sx + (thing.dx ?? 0), tile.sy + (thing.dy ?? 0) - rise, {
    ...(thing.anim === undefined ? {} : { anim: thing.anim }),
    ...(thing.variant === undefined ? {} : { variant: thing.variant }),
    ...(thing.color === undefined ? {} : { tint: ctx.palette.color(thing.color) }),
    ...(thing.alpha === undefined ? {} : { alpha: thing.alpha }),
    ...(thing.facing === undefined ? {} : { facing: thing.facing }),
    ...(thing.moves === true ? { tMs: ctx.reducedMotion ? 0 : ctx.animMs } : {}),
  });
  ctx.flat(false);
}

export function drawDress(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  const dress = dressOf(ctx.readers);
  if (dress === null) return;
  if (pass === 'moving') {
    for (const thing of dress.moving().get(tile.i) ?? []) draw(ctx, tile, thing, 0);
    return;
  }
  for (const thing of dress.at(tile.i)) draw(ctx, tile, thing, 0);
  // What lies on a hill is drawn with the hill (`terrain.ts`'s mound).
  if (ctx.scene.mound(tile.i)) for (const thing of dress.at(tile.i + ctx.readers.map.w * ctx.readers.map.h)) draw(ctx, tile, thing, ISO_LEVEL_PX);
}

/** Where the moving pass draws: `MovingTilesFn`. */
export function dressTiles(ctx: LayerContext): ReadonlyMap<TileIndex, unknown> {
  return dressOf(ctx.readers)?.moving() ?? NONE;
}
