/**
 * Scaling ladders on the graphical map (18 § Siege breakers, ladders; 23 § Graphical mode ›
 * Projectiles and effects), drawn by the effects layer in its moving pass on the ladder's foot.
 *
 * - **What** the scene shows (`SceneLayers.ladders`): a ladder raised leans from its foot's ground to
 *   the top of its wall, a level up and a little over it, as two rails and rungs in `maple_amber` with a `hostile` rung at
 *   its head so it reads as the enemy's; one pushed down lies on its foot's ground beside the wall.
 * - **Drawn in code** as one-pixel lines between world points (`project`), so it follows the turn.
 *   It is drawn after the creatures of its foot: a raider on the foot stands at the ladder's base.
 */

import type { TileIndex } from '@core/types';
import type { Rgb } from '../../palette';
import type { LayerContext, LayerTile } from '../renderer';

/** The rungs between the rails, the rails' half-spread (tiles), and how far up the wall's top the head leans. */
const RUNGS = 5;
const HALF_SPREAD = 0.28;
const HEAD_RISE = 0.4;

const colors = new WeakMap<object, { wood: Rgb; dark: Rgb; hostile: Rgb }>();

function colorsOf(ctx: LayerContext): { wood: Rgb; dark: Rgb; hostile: Rgb } {
  let c = colors.get(ctx.palette);
  if (c === undefined) {
    c = { wood: ctx.palette.color('maple_amber'), dark: ctx.palette.color('black'), hostile: ctx.palette.color('hostile') };
    colors.set(ctx.palette, c);
  }
  return c;
}

/** The feet of the ladders shown this frame, for the moving pass's tiles. */
export function ladderTiles(ctx: LayerContext): TileIndex[] {
  return ctx.scene.ladders().map((l) => l.foot);
}

/** The ladder standing or lying on this tile, if any. */
export function drawLadder(ctx: LayerContext, tile: LayerTile): void {
  const ladders = ctx.scene.ladders();
  if (ladders.length === 0) return;
  const map = ctx.readers.map;
  for (const l of ladders) {
    if (l.foot !== tile.i) continue;
    const dx = (l.wall % map.w) - tile.x;
    const dy = (Math.floor(l.wall / map.w) % map.h) - tile.y;
    const c = colorsOf(ctx);
    const cx = tile.x + 0.5;
    const cy = tile.y + 0.5;
    // Across the ladder: the side square to the wall.
    const ax = -dy * HALF_SPREAD;
    const ay = dx * HALF_SPREAD;
    // Raised: from the foot's middle to the wall's near edge, a level up. Down: lying toward the wall's foot.
    const b = { x: cx - dx * 0.1, y: cy - dy * 0.1, z: tile.z };
    const t = l.up ? { x: cx + dx * 0.45, y: cy + dy * 0.45, z: tile.z + 1 + HEAD_RISE } : { x: cx + dx * 0.45 + ax * 0.6, y: cy + dy * 0.45 - ay * 0.2, z: tile.z };
    const line = (p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }, color: Rgb, alpha: number, ox = 0): void => {
      const s0 = ctx.projection.project(p.x, p.y, p.z);
      const s1 = ctx.projection.project(q.x, q.y, q.z);
      ctx.push({ kind: 'line', x0: Math.round(s0.sx) + ox, y0: Math.round(s0.sy), x1: Math.round(s1.sx) + ox, y1: Math.round(s1.sy), color, alpha, dash: 0 });
    };
    const at = (k: number, side: number): { x: number; y: number; z: number } => ({
      x: b.x + (t.x - b.x) * k + ax * side, y: b.y + (t.y - b.y) * k + ay * side, z: b.z + (t.z - b.z) * k,
    });
    // The rails two pixels wide with a dark edge either side, so they read at the steep view; then the rungs.
    for (const side of [-1, 1]) {
      line(at(0, side), at(1, side), c.dark, 0.7, -1);
      line(at(0, side), at(1, side), c.dark, 0.7, 2);
      line(at(0, side), at(1, side), c.wood, 1, 0);
      line(at(0, side), at(1, side), c.wood, 1, 1);
    }
    for (let k = 1; k <= RUNGS; k += 1) {
      const f = k / (RUNGS + 1);
      line(at(f, -1), at(f, 1), k === RUNGS && l.up ? c.hostile : c.wood, 1);
    }
  }
}
