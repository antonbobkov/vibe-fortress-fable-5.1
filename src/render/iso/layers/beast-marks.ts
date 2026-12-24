/**
 * The marks of the great beasts and the nests on the graphical map (23 § Graphical mode ›
 * Creatures), in the moving pass; the scene says where each is (`SceneLayers.monsters`).
 *
 * - **A nest** sits in its tree's crown, drawn after the tree and lit as it: full, with something
 *   bright in it, while it holds anything.
 * - **Up there.** On the level in view, the red triangle over what stands on the tile a great beast
 *   is above. It shines: no night dims it.
 * - **Two eyes** where one hides, over the dark, with neither ring nor shadow; they blink now and
 *   then, and never with Reduced motion.
 */

import type { TileIndex } from '@core/types';
import { EYES_BLINK_MS, EYES_BLINK_PERIOD_MS, ISO_NEST_UP_PX } from '../../constants';
import type { LayerContext, LayerPass, LayerTile } from '../renderer';

/** Where the nests may be drawn this frame. */
export function nestTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  return new Set(ctx.scene.monsters?.nestTiles() ?? []);
}

export function drawNest(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  if (pass !== 'moving') return;
  const held = ctx.scene.monsters?.nest(tile.i) ?? null;
  if (held === null || !ctx.scene.discovered(tile.i)) return;
  ctx.sprite(tile, 'mark:nest', tile.sx, tile.sy - ISO_NEST_UP_PX, { anim: held > 0 ? 'full' : 'idle' });
}

/** Where a beast's marks may be drawn this frame. */
export function beastMarkTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  return new Set(ctx.scene.monsters?.tiles(ctx.viewZ) ?? []);
}

export function drawBeastMarks(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  const marks = ctx.scene.monsters;
  if (pass !== 'moving' || marks === null || !ctx.scene.discovered(tile.i)) return;
  if (marks.eyes(tile.i) && (ctx.reducedMotion || ctx.animMs % EYES_BLINK_PERIOD_MS >= EYES_BLINK_MS)) ctx.sprite(tile, 'mark:eyes', tile.sx, tile.sy);
  if (tile.z === ctx.viewZ && marks.above(tile.i) !== null) ctx.sprite(tile, 'mark:above', tile.sx, tile.sy);
}
