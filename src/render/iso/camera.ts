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
   * `keepW` (screen px), when given, is the width of the view's left part that stays in view when a
   * sidebar opens (the picture keeps its place against the top left): the tile is not moved right of
   * the centre past three quarters of it. Of the centres that keep the tile so, the one nearest to
   * filling the view is taken, and of those the nearest to the tile. A tile far enough from the
   * map's edges is centred exactly. Free moves (the arrows, a drag, a zoom) are not framed.
   */
  frameOn(x: number, y: number, z: number, keepW?: number): void {
    this.centreOn(x, y, z);
    const proj = this.projection;
    const t = proj.viewOfC(this.fx, this.fy);
    // Half the view in world px at zoom 1, and how far along u and v its corners reach from its centre.
    const hw = this.viewW / 2 / this.zoom;
    const hh = this.viewH / 2 / this.zoom;
    const reach = hw / ISO_TILE_W + hh / ISO_TILE_H;
    // The centre moves that fill the view (a box in view tiles, a point when the map is smaller than the view).
    const range = (at: number, extent: number): [number, number] =>
      extent <= 2 * reach ? [extent / 2 - at, extent / 2 - at] : [reach - at, extent - reach - at];
    const [u0, u1] = range(t.u, proj.viewW);
    const [v0, v1] = range(t.v, proj.viewH);
    // Where the tile may lie, world px from the view's centre: the middle half, and left of the kept part's three quarters.
    const keep = keepW === undefined ? hw / 2 : Math.max(0, Math.min(hw / 2, (keepW * 0.75) / this.zoom - hw));
    const move = bestMove({ u0, u1, v0, v1 }, { x0: -hw / 2, x1: keep, y0: -hh / 2, y1: hh / 2 });
    if (move.du === 0 && move.dv === 0) return;
    const c = proj.worldOfC(t.u + move.du, t.v + move.dv);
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

  /**
   * The glyph camera whose `cols × rows` view has this centre tile in its middle, clamped as the
   * glyph view clamps; with `clamped` false not clamped, so a centre nearer an edge than half the
   * glyph view (a framed one) comes back from it whole.
   */
  toGlyph(cols: number, rows: number, clamped = true): GlyphCamera {
    const t = this.centreTile();
    if (!clamped) return { camX: t.x - Math.floor(cols / 2), camY: t.y - Math.floor(rows / 2) };
    return {
      camX: clampTo(t.x - Math.floor(cols / 2), 0, Math.max(0, this.map.w - cols)),
      camY: clampTo(t.y - Math.floor(rows / 2), 0, Math.max(0, this.map.h - rows)),
    };
  }
}

/** A point of view tiles (a centre move `(du, dv)`). */
interface Pt {
  readonly u: number;
  readonly v: number;
}

/**
 * The tile's place on the screen, world px from the view's centre, after the centre moves by
 * `(du, dv)` view tiles: the tile moves the other way.
 */
function tileOffset(p: Pt): { x: number; y: number } {
  return { x: (-(p.u - p.v) * ISO_TILE_W) / 2, y: (-(p.u + p.v) * ISO_TILE_H) / 2 };
}

/** The centre move of a tile offset (the inverse of {@link tileOffset}). */
function moveOf(x: number, y: number): Pt {
  const a = (-2 * x) / ISO_TILE_W;
  const b = (-2 * y) / ISO_TILE_H;
  return { u: (a + b) / 2, v: (b - a) / 2 };
}

/** The point of a segment nearest to `q`. */
function nearestOnSegment(a: Pt, b: Pt, q: Pt): Pt {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  const len = du * du + dv * dv;
  const k = len === 0 ? 0 : clampTo(((q.u - a.u) * du + (q.v - a.v) * dv) / len, 0, 1);
  return { u: a.u + k * du, v: a.v + k * dv };
}

const dist2 = (a: Pt, b: Pt): number => (a.u - b.u) ** 2 + (a.v - b.v) ** 2;

/** A convex polygon clipped to one side of an axis line (Sutherland–Hodgman). */
function clipSide(poly: readonly Pt[], inside: (p: Pt) => boolean, cut: (a: Pt, b: Pt) => Pt): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < poly.length; k += 1) {
    const a = poly[k] as Pt;
    const b = poly[(k + 1) % poly.length] as Pt;
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) out.push(cut(a, b));
  }
  return out;
}

/** The point of a convex polygon nearest to `q` (`q` itself when it is inside). */
function nearestInPolygon(poly: readonly Pt[], q: Pt): Pt {
  let inside = poly.length >= 3;
  for (let k = 0; k < poly.length && inside; k += 1) {
    const a = poly[k] as Pt;
    const b = poly[(k + 1) % poly.length] as Pt;
    if ((b.u - a.u) * (q.v - a.v) - (b.v - a.v) * (q.u - a.u) < -1e-9) inside = false;
  }
  if (inside) return q;
  let best = poly[0] as Pt;
  for (let k = 0; k < poly.length; k += 1) {
    const p = nearestOnSegment(poly[k] as Pt, poly[(k + 1) % poly.length] as Pt, q);
    if (dist2(p, q) < dist2(best, q) - 1e-12) best = p;
  }
  return best;
}

/**
 * The centre move for {@link IsoCamera.frameOn}: among the moves that keep the tile inside `place`
 * (world px from the view's centre; it holds the unmoved tile), one that fills the view (inside
 * `fill`, view tiles) and moves least; when none does, the one nearest to filling it.
 */
function bestMove(fill: { u0: number; u1: number; v0: number; v1: number }, place: { x0: number; x1: number; y0: number; y1: number }): { du: number; dv: number } {
  const zero = { u: 0, v: 0 };
  const want = { u: clampTo(0, fill.u0, fill.u1), v: clampTo(0, fill.v0, fill.v1) };
  const at = tileOffset(want);
  const eps = 1e-9;
  if (at.x >= place.x0 - eps && at.x <= place.x1 + eps && at.y >= place.y0 - eps && at.y <= place.y1 + eps) return { du: want.u, dv: want.v };
  // The moves the tile's place allows: a parallelogram in view tiles, counter-clockwise.
  const allowed = [moveOf(place.x0, place.y0), moveOf(place.x0, place.y1), moveOf(place.x1, place.y1), moveOf(place.x1, place.y0)];
  const area = allowed.reduce((sum, a, k) => {
    const b = allowed[(k + 1) % allowed.length] as Pt;
    return sum + a.u * b.v - b.u * a.v;
  }, 0);
  if (area < 0) allowed.reverse();
  const cutU = (u: number) => (a: Pt, b: Pt): Pt => ({ u, v: a.v + ((b.v - a.v) * (u - a.u)) / (b.u - a.u) });
  const cutV = (v: number) => (a: Pt, b: Pt): Pt => ({ u: a.u + ((b.u - a.u) * (v - a.v)) / (b.v - a.v), v });
  let both: Pt[] = allowed;
  both = clipSide(both, (p) => p.u >= fill.u0 - eps, cutU(fill.u0));
  both = clipSide(both, (p) => p.u <= fill.u1 + eps, cutU(fill.u1));
  both = clipSide(both, (p) => p.v >= fill.v0 - eps, cutV(fill.v0));
  both = clipSide(both, (p) => p.v <= fill.v1 + eps, cutV(fill.v1));
  if (both.length > 0) {
    const p = both.length >= 3 ? nearestInPolygon(both, zero) : both.reduce((a, b) => (dist2(b, zero) < dist2(a, zero) ? b : a));
    return { du: p.u, dv: p.v };
  }
  // No allowed move fills the view: the allowed move nearest to the moves that do.
  const box = (p: Pt): Pt => ({ u: clampTo(p.u, fill.u0, fill.u1), v: clampTo(p.v, fill.v0, fill.v1) });
  const corners = [{ u: fill.u0, v: fill.v0 }, { u: fill.u0, v: fill.v1 }, { u: fill.u1, v: fill.v1 }, { u: fill.u1, v: fill.v0 }];
  let best = allowed[0] as Pt;
  let bestD = dist2(best, box(best));
  const consider = (p: Pt): void => {
    const d = dist2(p, box(p));
    if (d < bestD - 1e-12 || (Math.abs(d - bestD) <= 1e-12 && dist2(p, zero) < dist2(best, zero))) {
      best = p;
      bestD = d;
    }
  };
  for (const a of allowed) consider(a);
  for (let k = 0; k < allowed.length; k += 1) {
    for (const c of corners) consider(nearestOnSegment(allowed[k] as Pt, allowed[(k + 1) % allowed.length] as Pt, c));
  }
  return { du: best.u, dv: best.v };
}
