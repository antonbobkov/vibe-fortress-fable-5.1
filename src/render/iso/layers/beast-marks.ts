/**
 * The marks of the great beasts and the nests on the graphical map (23 § Graphical mode ›
 * Creatures), in the moving pass; the scene says where each is (`SceneLayers.monsters`).
 *
 * - **A nest** sits in its tree's crown, drawn after the tree and lit as it: full, with something
 *   bright in it, while it holds anything.
 * - **A beavers' dam** is a heap of logs on the top of each of its tiles, lying from bank to bank.
 * - **An ore sign** is a stain on the ground where a miner noticed ore, in the ore's colour.
 * - **Up there.** On the level in view, the red triangle over what stands on the tile a great beast
 *   is above. It shines: no night dims it.
 * - **Two eyes** where one hides, over the dark, with neither ring nor shadow; they blink now and
 *   then, and never with Reduced motion.
 */

import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { EYES_BLINK_MS, EYES_BLINK_PERIOD_MS, ISO_DAM_DOWN_PX, ISO_NEST_UP_PX, ISO_ORE_SIGN_UP_PX } from '../../constants';
import { viewDelta } from '../projection';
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

/** Where the tops of the beavers' dams are this frame. */
export function damTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  return new Set(ctx.scene.monsters?.damTops() ?? []);
}

export function drawDam(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  const map = ctx.readers.map;
  if (pass !== 'moving' || map.kindAt(tile.i) !== TileKind.Floor || (ctx.scene.monsters?.dam(tile.i) ?? null) === null || !ctx.scene.discovered(tile.i)) return;
  // The logs lie toward the bank or the next tile of dam, across the open water on the other two sides.
  const held = (dx: number, dy: number): number => (map.inBounds(tile.x + dx, tile.y + dy, tile.z) && map.kindAt(map.index(tile.x + dx, tile.y + dy, tile.z)) !== TileKind.Open ? 1 : 0);
  const [dx, dy] = held(-1, 0) + held(1, 0) >= held(0, -1) + held(0, 1) ? [1, 0] : [0, 1];
  ctx.sprite(tile, 'building:beaver_dam', tile.sx, tile.sy + ISO_DAM_DOWN_PX, { facing: viewDelta(dx, dy, ctx.turn).dv !== 0 ? 0 : 1 });
}

/** Where a miner noticed ore (03 § Discovery, ore signs). */
export function oreSignTiles(ctx: LayerContext): ReadonlySet<TileIndex> {
  return new Set(ctx.scene.oreSignTiles());
}

/** The stain of it at the back of the tile, where a tunnel's near wall does not hide it, in the ore's colour, under what lies and stands there. */
export function drawOreSign(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
  const ore = pass === 'moving' && ctx.scene.discovered(tile.i) ? ctx.scene.oreSign(tile.i) : 0;
  if (ore !== 0) ctx.sprite(tile, 'mark:ore_sign', tile.sx, tile.sy - ISO_ORE_SIGN_UP_PX, { tint: ctx.materialColor(ore) });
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
