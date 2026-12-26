/**
 * The marks layer of the graphical map (23 § Graphical mode › Cursor and marks): the map cursor,
 * the hover outline and the marks the interface hands the map (boxes, zone tiles, the room border,
 * the depot's gaps, the fuse zones, the blast preview, a building's ghost), drawn last, over
 * everything.
 *
 * Called once a frame after every level, with the marks in the order the screen painted them; the
 * hover outline and the cursor go over the rest.
 *
 * - **Where.** A mark of a tile is drawn on the tile's drawn surface on its level: a block's top
 *   (plane `z + 1`, the cut or the natural top the picking answers), else the floor plane `z`.
 *   Boxes and tile lists are drawn on the view's level; a ghost where its tiles lie. A tile of the
 *   view's level in a box, a tile list or the hover outline is drawn on the surface its column shows
 *   ({@link shownPlane}: down an open tile, the first floor, liquid or block top), the one under the
 *   pointer that picked it, so the outline does not float above the ground with the view up a level.
 * - **Boxes.** A box being drawn fills every tile, a selection its border tiles, in `text` at
 *   {@link BOX_FILL_ALPHA} (the glyph map inverts those cells), and both outline the box's edge.
 * - **Tile lists.** Each tile is a diamond filled at {@link MARK_FILL_ALPHA} in the background
 *   colour its cell uses (`text_good`, `text_bad`, `alert`, `ghost_bad`); a tile whose cell shows an
 *   `x` (a blocked zone tile, a room's opening, a depot's gap) has a black cross on it; a fuse zone
 *   is a `ghost_bad` dot on each tile.
 * - **A building ghost** is the building's picture on each footprint tile (the tile's piece of a
 *   workshop, by its footprint's quarter turn as the buildings layer draws it) at
 *   {@link GHOST_ALPHA} tinted `ghost_ok` or `ghost_bad` by the tile's validity, over its diamond
 *   filled in the same colour at {@link GHOST_FLOOR_ALPHA}; a tree the placement fells has a `red`
 *   cross.
 * - **The cursor** is a diamond filled at half opacity and outlined in `world_cursor` (its outline
 *   alone while Look shows a creature, a `focus` mark, so the creature is not washed over), blinking on
 *   the presentation clock (hidden in the odd `FLUID_ANIM_MS` phase, steady with Reduced motion);
 *   over a see-through tile a line drops from it to the surface seen below. **The hover outline**
 *   is the pointer's tile outlined in `text`, unless the cursor is on that tile.
 * - **The foe line.** While Look shows a creature that holds a target (16's), a thin dashed line in
 *   its colour (a hostile's `hostile`, a dwarf's state colour) joins its tile to its target's on
 *   their drawn surfaces, under the hover outline and the cursor; none for a target the map does not
 *   show.
 */

import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { FLUID_ANIM_MS, ISO_TILE_H, ISO_TILE_W } from '../../constants';
import type { MapMark, MapTileStyle, TilePoint } from '../../map-marks';
import { PaletteMemo, type Palette, type Rgb } from '../../palette';
import { isBlock, isSeeThrough } from '../cut';
import { shownPlane } from '../picking';
import type { LayerContext } from '../renderer';
import { pieceOf, quarterTurn } from './buildings';

/** A box's fill (a box being drawn, a selection's border tiles). */
export const BOX_FILL_ALPHA = 0.35;
/** A tile list's fill: the glyph map's `▒`, half its cell in the background colour. */
export const MARK_FILL_ALPHA = 0.5;
/** A ghost's picture (23 › Cursor and marks: 60%). */
export const GHOST_ALPHA = 0.6;
/** The diamond under a ghost's picture. */
export const GHOST_FLOOR_ALPHA = 0.3;
/** The cursor's fill (23 › Cursor and marks: half opacity). */
export const CURSOR_FILL_ALPHA = 0.5;
/** A fuse zone's dot, px. */
const DOT_W = 6;
const DOT_H = 4;
/** Half a cross's arm across and down, px. */
const CROSS_X = 5;
const CROSS_Y = 4;

interface Colors {
  readonly text: Rgb;
  readonly black: Rgb;
  readonly good: Rgb;
  readonly bad: Rgb;
  readonly alert: Rgb;
  readonly ghostOk: Rgb;
  readonly ghostBad: Rgb;
  readonly red: Rgb;
  readonly cursor: Rgb;
}

const colorsOf = new PaletteMemo<Colors>();
function colors(palette: Palette): Colors {
  let c = colorsOf.get(palette);
  if (c === undefined) {
    c = {
      text: palette.color('text'),
      black: palette.color('black'),
      good: palette.color('text_good'),
      bad: palette.color('text_bad'),
      alert: palette.color('alert'),
      ghostOk: palette.color('ghost_ok'),
      ghostBad: palette.color('ghost_bad'),
      red: palette.color('red'),
      cursor: palette.color('world_cursor'),
    };
    colorsOf.set(palette, c);
  }
  return c;
}

/** How a tile list's style is drawn: its fill colour (null: a dot instead) and whether its tiles carry a cross. */
function styleLook(c: Colors, style: MapTileStyle | 'rune'): { readonly fill: Rgb | null; readonly cross: boolean } {
  switch (style) {
    case 'zone_ok': return { fill: c.good, cross: false };
    case 'zone_bad': return { fill: c.bad, cross: true };
    case 'room': return { fill: c.bad, cross: true };
    case 'depot_gap': return { fill: c.alert, cross: true };
    case 'fuse': return { fill: null, cross: false };
    case 'blast':
    case 'rune': return { fill: c.ghostBad, cross: false };
  }
}

/** A world tile as the marks place it: its coordinates and the world px of its drawn surface's centre. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The plane of its drawn surface: `z + 1` on a block, else `z`. */
  readonly plane: number;
  readonly sx: number;
  readonly sy: number;
  /** Painter's order on the view. */
  readonly order: number;
}

function spot(ctx: LayerContext, x: number, y: number, z: number): Spot {
  const map = ctx.readers.map;
  const plane = isBlock(map, map.index(x, y, z)) ? z + 1 : z;
  const { u, v } = ctx.projection.viewOf(x, y);
  const p = ctx.projection.projectView(u + 0.5, v + 0.5, plane);
  return { x, y, z, plane, sx: p.sx, sy: p.sy, order: (u + v) * 65536 + u };
}

/**
 * A tile as the marks that follow the pointer place it: a tile of the view's level on the surface
 * its column shows (the one picking answers it for: down an open column, the floor or top seen
 * below), any other tile as {@link spot} does.
 */
function shownSpot(ctx: LayerContext, x: number, y: number, z: number): Spot {
  if (z !== ctx.viewZ) return spot(ctx, x, y, z);
  const plane = shownPlane(ctx.readers.map, x, y, z, ctx.fromZ);
  const { u, v } = ctx.projection.viewOf(x, y);
  const p = ctx.projection.projectView(u + 0.5, v + 0.5, plane);
  return { x, y, z, plane, sx: p.sx, sy: p.sy, order: (u + v) * 65536 + u };
}

function spotOf(ctx: LayerContext, i: TileIndex): Spot {
  const map = ctx.readers.map;
  const x = i % map.w;
  const y = Math.floor(i / map.w) % map.h;
  return spot(ctx, x, y, Math.floor(i / (map.w * map.h)));
}

function levelOf(ctx: LayerContext, i: TileIndex): number {
  const map = ctx.readers.map;
  return Math.floor(i / (map.w * map.h));
}

function diamond(ctx: LayerContext, s: Spot, color: Rgb, alpha: number, fill: boolean, w = ISO_TILE_W, h = ISO_TILE_H): void {
  ctx.push({ kind: 'diamond', x: s.sx, y: s.sy, w, h, color, alpha, fill });
}

function cross(ctx: LayerContext, s: Spot, color: Rgb): void {
  const x = Math.round(s.sx);
  const y = Math.round(s.sy);
  ctx.push({ kind: 'line', x0: x - CROSS_X, y0: y - CROSS_Y, x1: x + CROSS_X, y1: y + CROSS_Y, color, alpha: 1, dash: 0 });
  ctx.push({ kind: 'line', x0: x + CROSS_X, y0: y - CROSS_Y, x1: x - CROSS_X, y1: y + CROSS_Y, color, alpha: 1, dash: 0 });
}

/** One edge of a tile's diamond, between two continuous world corners, on a plane. */
function edge(ctx: LayerContext, fx0: number, fy0: number, fx1: number, fy1: number, plane: number, color: Rgb): void {
  const a = ctx.projection.project(fx0, fy0, plane);
  const b = ctx.projection.project(fx1, fy1, plane);
  ctx.push({ kind: 'line', x0: Math.round(a.sx), y0: Math.round(a.sy), x1: Math.round(b.sx), y1: Math.round(b.sy), color, alpha: 1, dash: 0 });
}

const byOrder = (a: Spot, b: Spot): number => a.order - b.order;

/** A box on the view's level: its tiles (all, or the border of a selection) filled, then its edge outlined. */
function box(ctx: LayerContext, a: TilePoint, b: TilePoint, style: 'drawing' | 'selection', c: Colors): void {
  const map = ctx.readers.map;
  const x0 = Math.max(0, Math.min(a.x, b.x));
  const y0 = Math.max(0, Math.min(a.y, b.y));
  const x1 = Math.min(map.w - 1, Math.max(a.x, b.x));
  const y1 = Math.min(map.h - 1, Math.max(a.y, b.y));
  if (x1 < x0 || y1 < y0) return;
  const z = ctx.viewZ;
  const spots: Spot[] = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const border = x === x0 || x === x1 || y === y0 || y === y1;
      if (style === 'selection' && !border) continue;
      spots.push(shownSpot(ctx, x, y, z));
    }
  }
  spots.sort(byOrder);
  for (const s of spots) diamond(ctx, s, c.text, BOX_FILL_ALPHA, true);
  for (const s of spots) {
    if (s.x === x0) edge(ctx, x0, s.y, x0, s.y + 1, s.plane, c.text);
    if (s.x === x1) edge(ctx, x1 + 1, s.y, x1 + 1, s.y + 1, s.plane, c.text);
    if (s.y === y0) edge(ctx, s.x, y0, s.x + 1, y0, s.plane, c.text);
    if (s.y === y1) edge(ctx, s.x, y1 + 1, s.x + 1, y1 + 1, s.plane, c.text);
  }
}

/** A tile list in its style, the tiles of the view's level only. */
function tiles(ctx: LayerContext, list: readonly TileIndex[], style: MapTileStyle | 'rune', c: Colors): void {
  const look = styleLook(c, style);
  const spots: Spot[] = [];
  const map = ctx.readers.map;
  for (const i of list) if (levelOf(ctx, i) === ctx.viewZ) spots.push(shownSpot(ctx, i % map.w, Math.floor(i / map.w) % map.h, ctx.viewZ));
  spots.sort(byOrder);
  for (const s of spots) {
    if (look.fill === null) {
      diamond(ctx, s, c.ghostBad, 1, true, DOT_W, DOT_H);
      continue;
    }
    diamond(ctx, s, look.fill, MARK_FILL_ALPHA, true);
    if (look.cross) cross(ctx, s, c.black);
  }
}

/** The hinge a bridge's ghost turns on: a line three px thick along that side of the tile. */
function hingeLine(ctx: LayerContext, s: Spot, side: 'w' | 'n' | 'e' | 's', color: Rgb): void {
  const [x0, y0, x1, y1] = side === 'w' ? [0, 0, 0, 1] : side === 'e' ? [1, 0, 1, 1] : side === 'n' ? [0, 0, 1, 0] : [0, 1, 1, 1];
  const a = ctx.projection.project(s.x + x0, s.y + y0, s.plane);
  const b = ctx.projection.project(s.x + x1, s.y + y1, s.plane);
  for (const d of [-1, 0, 1]) ctx.push({ kind: 'line', x0: Math.round(a.sx), y0: Math.round(a.sy) + d, x1: Math.round(b.sx), y1: Math.round(b.sy) + d, color, alpha: 1, dash: 0 });
}

/** A building ghost: each footprint tile's picture at 60%, tinted by its validity, where the tile lies. */
function ghost(ctx: LayerContext, mark: Extract<MapMark, { kind: 'ghost' }>, c: Colors): void {
  if (mark.tiles.length === 0) return;
  const spots = mark.tiles.map((g) => ({ g, s: spotOf(ctx, g.tile) }));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { s } of spots) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const sprite = ctx.atlas.resolve(`building:${mark.building}`);
  const pieces = sprite.def !== null && sprite.def.frames['0,0'] !== undefined;
  spots.sort((p, q) => byOrder(p.s, q.s));
  for (const { g, s } of spots) {
    const color = g.ok ? c.ghostOk : c.ghostBad;
    diamond(ctx, s, color, GHOST_FLOOR_ALPHA, true);
    let anim = 'idle';
    let facing = quarterTurn(mark.orientation, ctx.turn);
    if (pieces) {
      const p = pieceOf(s.x - minX, s.y - minY, w, h, mark.orientation, ctx.turn);
      if (sprite.def?.frames[p.anim] !== undefined) anim = p.anim;
      facing = p.facing;
    }
    const frame = ctx.atlas.frame(sprite, anim, 0, facing);
    ctx.push({ kind: 'sprite', frame, x: s.sx, y: s.sy, tint: color, alpha: GHOST_ALPHA });
    if (g.fells) cross(ctx, s, c.red);
    if (g.hinge !== undefined) hingeLine(ctx, s, g.hinge, c.alert);
  }
}

/** Whether the cursor shows this frame: it blinks on the presentation clock, steady with Reduced motion. */
export function cursorShown(animMs: number, reducedMotion: boolean): boolean {
  return reducedMotion || Math.floor(animMs / FLUID_ANIM_MS) % 2 === 0;
}

/** The plane of the surface seen below a see-through tile: the first tile down that is not see-through, else the lowest level drawn. */
function surfaceBelow(ctx: LayerContext, x: number, y: number, z: number): number {
  const map = ctx.readers.map;
  for (let k = z - 1; k >= ctx.fromZ; k -= 1) {
    const i = map.index(x, y, k);
    if (!isSeeThrough(map, i)) return isBlock(map, i) ? k + 1 : k;
  }
  return ctx.fromZ;
}

/** The cursor; `filled` false while Look shows a creature, whose tile it marks: its outline alone, so the creature shows. */
function cursor(ctx: LayerContext, at: TilePoint, c: Colors, filled: boolean): void {
  const map = ctx.readers.map;
  if (!map.inBounds(at.x, at.y, ctx.viewZ)) return;
  if (!cursorShown(ctx.animMs, ctx.reducedMotion)) return;
  const s = spot(ctx, at.x, at.y, ctx.viewZ);
  if (filled) diamond(ctx, s, c.cursor, CURSOR_FILL_ALPHA, true);
  diamond(ctx, s, c.cursor, 1, false);
  if (!isSeeThrough(map, map.index(at.x, at.y, ctx.viewZ))) return;
  const below = surfaceBelow(ctx, at.x, at.y, ctx.viewZ);
  if (below >= s.plane) return;
  const { u, v } = ctx.projection.viewOf(at.x, at.y);
  const p = ctx.projection.projectView(u + 0.5, v + 0.5, below);
  ctx.push({ kind: 'line', x0: Math.round(s.sx), y0: Math.round(s.sy), x1: Math.round(p.sx), y1: Math.round(p.sy), color: c.cursor, alpha: 1, dash: 0 });
}

function hover(ctx: LayerContext, at: TilePoint, c: Colors): void {
  if (!ctx.readers.map.inBounds(at.x, at.y, ctx.viewZ)) return;
  diamond(ctx, shownSpot(ctx, at.x, at.y, ctx.viewZ), c.text, 1, false);
}

/** The foe line's dashes, px on and off. */
export const FOE_LINE_DASH = 3;

/** The tile a creature the map shows stands on, and its scene entry; null for one it does not show. */
function shownAt(ctx: LayerContext, id: EntityId): { readonly x: number; readonly y: number; readonly z: number; readonly state: string | null; readonly hostile: boolean } | null {
  const map = ctx.readers.map;
  const p = ctx.readers.entities.get(id, C.Position);
  if (p === undefined || !map.inBounds(p.x, p.y, p.z)) return null;
  const c = ctx.scene.creatures(map.index(p.x, p.y, p.z)).find((sc) => sc.entity === id);
  return c === undefined ? null : { x: p.x, y: p.y, z: p.z, state: c.state, hostile: c.hostile };
}

/** The line from the creature Look shows to the target it holds, in its colour, on the floor. */
function foeLine(ctx: LayerContext, id: EntityId, c: Colors): void {
  if (!ctx.readers.has('16')) return;
  const foe = ctx.readers.of<{ targetOf(id: EntityId): EntityId }>('16').targetOf(id);
  if (foe === 0 || foe === id) return;
  const a = shownAt(ctx, id);
  const b = a === null ? null : shownAt(ctx, foe);
  if (a === null || b === null) return;
  const color = a.state !== null ? ctx.palette.color(`dwarf_${a.state}`) : a.hostile ? ctx.palette.color('hostile') : c.cursor;
  const from = spot(ctx, a.x, a.y, a.z);
  const to = spot(ctx, b.x, b.y, b.z);
  ctx.push({ kind: 'line', x0: Math.round(from.sx), y0: Math.round(from.sy), x1: Math.round(to.sx), y1: Math.round(to.sy), color, alpha: 1, dash: FOE_LINE_DASH });
}

export function drawMarks(ctx: LayerContext, marks: readonly MapMark[]): void {
  const c = colors(ctx.palette);
  let cursorAt: TilePoint | null = null;
  let hoverAt: TilePoint | null = null;
  let focus = false;
  for (const mark of marks) {
    switch (mark.kind) {
      case 'box':
        box(ctx, mark.a, mark.b, mark.style, c);
        break;
      case 'tiles':
      case 'line':
        tiles(ctx, mark.tiles, mark.style, c);
        break;
      case 'ghost':
        ghost(ctx, mark, c);
        break;
      case 'cursor':
        cursorAt = mark.at;
        break;
      case 'hover':
        hoverAt = mark.at;
        break;
      // The creature Look shows: the creatures layer draws its silhouette (`LayerContext.focus`).
      case 'focus':
        focus = true;
        foeLine(ctx, mark.id, c);
        break;
    }
  }
  if (hoverAt !== null && (cursorAt === null || cursorAt.x !== hoverAt.x || cursorAt.y !== hoverAt.y)) hover(ctx, hoverAt, c);
  if (cursorAt !== null) cursor(ctx, cursorAt, c, !focus);
}
