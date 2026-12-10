/**
 * The graphical map's camera (23 § Graphical mode › Camera; graphical-mode.md § The camera).
 *
 * The camera is a ground point `(fx, fy)` on the floor plane of level `z`, which the screen's
 * centre shows, with a quarter turn and an integer zoom. Holding a world point rather than a
 * pixel offset makes the turn and the level change keep the centre by construction: a turn
 * changes only `turn`, a level change only `z`.
 *
 * Screen px are px of the map rect (its top left is `(0, 0)`); world px are the projection's.
 * The origin is rounded to a whole pixel so tiles land on whole pixels at every zoom.
 */

import { ISO_AUTO_MIN_TILES, ISO_TILE_H, ISO_TILE_W, ISO_ZOOM_LEVELS } from '../constants';
import { IsoProjection, toTurn, worldDelta, type Turn } from './projection';

/** The map's extent: `w × h` tiles, `d` levels. A `MapReader` is one. */
export interface IsoMapSize {
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

/** The glyph camera of `UiState`: the glyph view's top-left tile. */
export interface GlyphCamera {
  readonly camX: number;
  readonly camY: number;
}

const clampTo = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/**
 * One keyboard step of the map cursor, as a world step: the screen arrow turned 45° clockwise
 * onto the diamond's edges, so → steps `+u` (down right on screen), ↓ `+v` (down left), ← `−u`
 * and ↑ `−v`, and every tile is one arrow press from its four edge neighbours.
 */
export function cursorStep(dx: number, dy: number, turn: Turn): { dx: number; dy: number } {
  return worldDelta(dx, dy, turn);
}

/** The `Auto` zoom: the largest of `ISO_ZOOM_LEVELS` at which a `viewW` px wide view is at least `ISO_AUTO_MIN_TILES` tiles wide; 1 when none is. */
export function autoZoom(viewW: number): number {
  let best = 1;
  for (const z of ISO_ZOOM_LEVELS) {
    if (viewW / (ISO_TILE_W * z) >= ISO_AUTO_MIN_TILES) best = Math.max(best, z);
  }
  return best;
}

export class IsoCamera {
  /** The ground point at the screen's centre, world tiles (continuous). */
  fx: number;
  fy: number;
  /** The view's level. */
  z: number;
  turn: Turn = 0;
  /** One of `ISO_ZOOM_LEVELS`. */
  zoom: number = ISO_ZOOM_LEVELS[0] ?? 1;
  /** The map rect's size in screen px. */
  viewW = 0;
  viewH = 0;
  private proj: IsoProjection;

  constructor(readonly map: IsoMapSize) {
    this.fx = map.w / 2;
    this.fy = map.h / 2;
    this.z = 0;
    this.proj = new IsoProjection(map.w, map.h, 0);
  }

  /** The projection under the camera's turn. */
  get projection(): IsoProjection {
    if (this.proj.turn !== this.turn) this.proj = this.proj.turned(this.turn);
    return this.proj;
  }

  resize(viewW: number, viewH: number): void {
    this.viewW = viewW;
    this.viewH = viewH;
  }

  /** World px of the centre, unrounded. */
  private centrePx(): { sx: number; sy: number } {
    return this.projection.project(this.fx, this.fy, this.z);
  }

  /** The screen px of world px (0, 0): whole pixels, so every tile corner on a whole plane is a whole pixel. */
  origin(): { x: number; y: number } {
    const c = this.centrePx();
    return { x: Math.round(this.viewW / 2 - c.sx * this.zoom), y: Math.round(this.viewH / 2 - c.sy * this.zoom) };
  }

  /** Screen px of world px. */
  toScreen(sx: number, sy: number): { x: number; y: number } {
    const o = this.origin();
    return { x: o.x + sx * this.zoom, y: o.y + sy * this.zoom };
  }

  /** World px of a screen px. */
  toWorldPx(px: number, py: number): { sx: number; sy: number } {
    const o = this.origin();
    return { sx: (px - o.x) / this.zoom, sy: (py - o.y) / this.zoom };
  }

  /** Screen px of the continuous world point `(fx, fy)` at height `h` (levels). */
  screenOf(fx: number, fy: number, h: number): { x: number; y: number } {
    const p = this.projection.project(fx, fy, h);
    return this.toScreen(p.sx, p.sy);
  }

  /** The continuous world point on the plane at height `plane` (the view's floor plane by default) under a screen px. */
  groundAt(px: number, py: number, plane: number = this.z): { fx: number; fy: number } {
    const w = this.toWorldPx(px, py);
    return this.projection.unproject(w.sx, w.sy, plane);
  }

  /** The tile at the view's centre, on the view's level. */
  centreTile(): { x: number; y: number; z: number } {
    return {
      x: clampTo(Math.floor(this.fx), 0, this.map.w - 1),
      y: clampTo(Math.floor(this.fy), 0, this.map.h - 1),
      z: this.z,
    };
  }

  /** Centres the view on tile `(x, y)` and switches to its level. */
  centreOn(x: number, y: number, z: number): void {
    this.fx = x + 0.5;
    this.fy = y + 0.5;
    this.z = z;
    this.clamp();
  }

  /**
   * `centerOn`'s framing (23 § Graphical mode › Camera): centres on tile `(x, y)` of level `z`, then
   * moves the centre toward the map's middle as far as it must for the map's diamond to fill the
   * view, but no farther than keeps the tile inside the middle half of the view (Look's follow box).
   * A tile far enough from the map's edges is centred exactly. Free moves (the arrows, a drag, a
   * zoom) are not framed.
   */
  frameOn(x: number, y: number, z: number): void {
    this.centreOn(x, y, z);
    const proj = this.projection;
    const t = proj.viewOfC(this.fx, this.fy);
    // Half the view in world px at zoom 1, and how far along u and v its corners reach from its centre.
    const hw = this.viewW / 2 / this.zoom;
    const hh = this.viewH / 2 / this.zoom;
    const reach = hw / ISO_TILE_W + hh / ISO_TILE_H;
    const fill = (at: number, extent: number): number => (extent <= 2 * reach ? extent / 2 : clampTo(at, reach, extent - reach));
    const du = fill(t.u, proj.viewW) - t.u;
    const dv = fill(t.v, proj.viewH) - t.v;
    if (du === 0 && dv === 0) return;
    // The move on the screen, world px; the tile moves the other way and stays within the middle half.
    const ox = Math.abs(((du - dv) * ISO_TILE_W) / 2);
    const oy = Math.abs(((du + dv) * ISO_TILE_H) / 2);
    const s = Math.min(1, ox > 0 ? hw / 2 / ox : 1, oy > 0 ? hh / 2 / oy : 1);
    const c = proj.worldOfC(t.u + du * s, t.v + dv * s);
    this.fx = c.x;
    this.fy = c.y;
    this.clamp();
  }

  /**
   * One step of the arrows: the map moves one tile along the screen arrow, a diamond's width
   * (`ISO_TILE_W`) across or its height (`ISO_TILE_H`) up or down, at any zoom. Each such step
   * is a whole view step, so a centre on a tile's middle stays on one.
   */
  pan(dx: number, dy: number): void {
    const s = this.projection.viewStepOfPx(dx * ISO_TILE_W, dy * ISO_TILE_H);
    this.moveView(s.du, s.dv);
  }

  /** A drag: the ground under the pointer follows it by `(dx, dy)` screen px. */
  panPx(dx: number, dy: number): void {
    const s = this.projection.viewStepOfPx(-dx / this.zoom, -dy / this.zoom);
    this.moveView(s.du, s.dv);
  }

  private moveView(du: number, dv: number): void {
    const d = worldDelta(du, dv, this.turn);
    this.fx += d.dx;
    this.fy += d.dy;
    this.clamp();
  }

  /** Steps the level, keeping the same ground column at the view's centre. */
  changeZ(dz: number): void {
    this.z += dz;
    this.clamp();
  }

  /** A quarter turn (`+1` turns the map clockwise on screen), keeping the centre tile. */
  turnBy(delta: number): void {
    this.turn = toTurn(this.turn + delta);
  }

  /**
   * One step through `ISO_ZOOM_LEVELS`, keeping the ground point under screen px `at` (the
   * view's centre by default) where it was.
   */
  zoomAt(delta: 1 | -1, at?: { x: number; y: number }): void {
    const levels = ISO_ZOOM_LEVELS;
    const now = Math.max(0, levels.indexOf(this.zoom));
    const next = levels[clampTo(now + delta, 0, levels.length - 1)] ?? this.zoom;
    if (next === this.zoom) return;
    const px = at?.x ?? this.viewW / 2;
    const py = at?.y ?? this.viewH / 2;
    const c = this.centrePx();
    // The unrounded world px under the pointer, then the centre that puts it back under the pointer.
    const wx = c.sx + (px - this.viewW / 2) / this.zoom;
    const wy = c.sy + (py - this.viewH / 2) / this.zoom;
    this.zoom = next;
    const g = this.projection.unproject(wx - (px - this.viewW / 2) / next, wy - (py - this.viewH / 2) / next, this.z);
    this.fx = g.fx;
    this.fy = g.fy;
    this.clamp();
  }

  /** Keeps the centre on the map (between the middles of its edge tiles), the level in range and the zoom one of the scales. */
  clamp(): void {
    this.fx = clampTo(this.fx, 0.5, this.map.w - 0.5);
    this.fy = clampTo(this.fy, 0.5, this.map.h - 0.5);
    this.z = clampTo(Math.round(this.z), 0, this.map.d - 1);
    if (!ISO_ZOOM_LEVELS.includes(this.zoom)) this.zoom = ISO_ZOOM_LEVELS[0] ?? 1;
  }

  /** Takes the glyph view's centre tile (the middle of a `cols × rows` view at `camX, camY`) as the centre. */
  fromGlyph(camX: number, camY: number, cols: number, rows: number): void {
    this.fx = camX + Math.floor(cols / 2) + 0.5;
    this.fy = camY + Math.floor(rows / 2) + 0.5;
    this.clamp();
  }

  /** The glyph camera whose `cols × rows` view has this centre tile in its middle, clamped as the glyph view clamps. */
  toGlyph(cols: number, rows: number): GlyphCamera {
    const t = this.centreTile();
    return {
      camX: clampTo(t.x - Math.floor(cols / 2), 0, Math.max(0, this.map.w - cols)),
      camY: clampTo(t.y - Math.floor(rows / 2), 0, Math.max(0, this.map.h - rows)),
    };
  }
}
