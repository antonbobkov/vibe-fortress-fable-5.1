/**
 * The graphics mode's {@link MapView} (`01-architecture/graphical-mode.md` § `MapPainter` and
 * `MapView`, § The camera; 23 § Graphical mode › Camera, Picking, Keyboard and mouse).
 *
 * It holds the {@link IsoCamera} the map painter draws with, and answers the fortress screen's
 * questions through it: the tile under a pixel by the drawn surface (`picking.ts`), the creature
 * whose picture is under it, the arrows along the screen, the cursor's steps turned onto the
 * diamond's edges. The saved camera stays the glyph one: the view takes its centre from the glyph
 * view's centre and its level from `z`, and writes them back as it moves (`camX = centre.x −
 * floor(cols / 2)`, clamped as the glyph view clamps). Whatever else moves the glyph camera (a
 * load, a test) moves this view to the same centre on the next question.
 * Presentation only.
 */

import type { MapReader } from '@core/readers';
import type { EntityId } from '@core/types';
import { ISO_TILE_H, ISO_TILE_W, ISO_ZOOM_LEVELS } from '../constants';
import type { MapView, TilePoint } from '../map-view';
import type { GlyphCameraState } from '../map-view-glyph';
import { autoZoom, cursorStep, IsoCamera } from './camera';
import { pickSprite, pickTile, type SpriteBox } from './picking';

/** A rectangle of device px. */
export interface PxRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface IsoViewSource {
  /** The saved camera: read when something else moved it, written back as the view moves. */
  readonly glyph: GlyphCameraState;
  /** The world's map; null before a world. */
  map(): MapReader | null;
  /** The map rect, device px of the canvas. */
  rect(): PxRect;
  /**
   * The glyph view's map rect in cells, whose top-left tile `camX`, `camY` is: the map rect, or with
   * a panel laid over the map (graphics mode alone lays one so) the map rect with the sidebar beside it.
   */
  cells(): { readonly cols: number; readonly rows: number };
  /** The map view's width with the sidebar shut, device px: what the `Auto` zoom measures, so a panel opening does not change it. */
  autoWidth(): number;
  /** The Graphics zoom preference (24 § Settings): `auto` or a level of `ISO_ZOOM_LEVELS`. */
  zoomPref(): number | 'auto';
  /** A zoom step stores its level as the preference. */
  setZoomPref(zoom: number): void;
  /** The creatures' pictures of the last frame, device px of the canvas (the creatures layer reports them). */
  creatureBoxes(): readonly SpriteBox<EntityId>[];
  /**
   * The boxes drawn over the map's picture this frame (the minimap and the level gauge, as one
   * rect), device px of the canvas; null when none is drawn. The keyboard cursor and Look's follow
   * treat it as outside the view.
   */
  occluded?(): PxRect | null;
  /**
   * The panel laid over the map's top right corner (graphics mode, a short panel: 24 § Fortress
   * screen layout), device px of the canvas; null when none is. The keyboard cursor, Look's follow
   * and a click that opens a panel treat it as outside the view, as they treat the boxes.
   */
  panel?(): PxRect | null;
  /**
   * Whether the primary button is held: a press that opened a panel may be dragging a selection, so
   * while it is held a change of the map rect keeps the picture against the rect's top left, and the
   * centre comes back on the release.
   */
  held?(): boolean;
  /**
   * The map view's width with the sidebar beside it, device px, while it is shut or laid over the
   * map (null while it stands beside the map): the
   * middle of the view that stays in view when a panel opens (the view keeps its centre), which
   * `centerOn`'s framing keeps the tile in.
   */
  keepWidth?(): number | null;
  /**
   * The whole cell grid: its columns, rows and cell size. A window resize or a change of Interface
   * size changes it, a panel opening or shutting does not; when it changes, the view keeps its centre.
   */
  grid?(): { readonly cols: number; readonly rows: number; readonly cellPx: number };
}

export class IsoMapView implements MapView {
  readonly mode = 'graphics' as const;
  private cam: IsoCamera | null = null;
  private map: MapReader | null = null;
  /** The glyph camera this view last read or wrote: anything else is a move made elsewhere. */
  private seen: { camX: number; camY: number } | null = null;
  /** The map rect's size at the last question: when a panel narrows it, the view keeps its centre, as in glyph mode. */
  private size: { w: number; h: number } | null = null;
  /** The pan a rect change made while the button was held, to keep the picture still under the pointer, undone on the release. */
  private owed: { x: number; y: number } | null = null;
  /** The whole grid at the last question ({@link IsoViewSource.grid}): when it changes, the window was resized and the centre is kept. */
  private grid: { cols: number; rows: number; cellPx: number } | null = null;
  /** The glyph view's cells the glyph camera was last written back on. */
  private glyphCells: { cols: number; rows: number } | null = null;

  constructor(private readonly source: IsoViewSource) {}

  /**
   * The camera, placed for this moment: sized to the map rect, at the preferred zoom, and on the
   * glyph camera's centre when that was moved elsewhere. Null before a world.
   */
  camera(): IsoCamera | null {
    const map = this.source.map();
    if (map === null) return null;
    if (this.cam === null || this.map !== map) {
      this.cam = new IsoCamera(map);
      this.map = map;
      this.seen = null;
    }
    const cam = this.cam;
    const r = this.source.rect();
    cam.resize(r.w, r.h);
    const pref = this.source.zoomPref();
    cam.zoom = pref === 'auto' || !ISO_ZOOM_LEVELS.includes(pref) ? autoZoom(this.source.autoWidth()) : pref;
    const g = this.source.glyph;
    if (cam.z !== g.z) cam.z = g.z;
    const grid = this.source.grid?.() ?? null;
    const was = this.grid;
    const resized = grid !== null && was !== null && (grid.cols !== was.cols || grid.rows !== was.rows || grid.cellPx !== was.cellPx);
    if (grid !== null && (was === null || resized)) this.grid = { cols: grid.cols, rows: grid.rows, cellPx: grid.cellPx };
    const cells = this.source.cells();
    const glyphMoved = this.glyphCells !== null && (this.glyphCells.cols !== cells.cols || this.glyphCells.rows !== cells.rows);
    if (this.seen === null || this.seen.camX !== g.camX || this.seen.camY !== g.camY) {
      cam.fromGlyph(g.camX, g.camY, cells.cols, cells.rows);
      this.glyphCells = { cols: cells.cols, rows: cells.rows };
      this.owed = null;
    } else if (resized || (this.size !== null && (this.size.w !== r.w || this.size.h !== r.h))) {
      // The window was resized, or the sidebar opened or shut: the centre stays (23 § Graphical mode ›
      // Camera), so what the view showed in its middle is in the middle of the map view it leaves,
      // and the glyph camera follows it on the new rect. A sidebar turned under a held press keeps
      // the picture still until the release.
      if (!resized && this.size !== null && this.source.held?.() === true) {
        const dx = (this.size.w - r.w) / 2;
        const dy = (this.size.h - r.h) / 2;
        cam.panPx(dx, dy);
        this.owed = { x: (this.owed?.x ?? 0) - dx, y: (this.owed?.y ?? 0) - dy };
      }
      this.size = { w: r.w, h: r.h };
      cam.clamp();
      this.writeBack();
    } else if (glyphMoved) {
      // A panel laid over the map opened or shut: the map rect is the same, the glyph view's is not; the glyph camera follows the centre.
      this.writeBack();
    }
    if (this.owed !== null && this.source.held?.() !== true) {
      const owed = this.owed;
      this.owed = null;
      if (owed.x !== 0 || owed.y !== 0) cam.panPx(owed.x, owed.y);
      this.writeBack();
    }
    this.size = { w: r.w, h: r.h };
    cam.clamp();
    this.seen = { camX: g.camX, camY: g.camY };
    return cam;
  }

  /** Writes the camera's centre and level back to the glyph camera (each move does). */
  writeBack(): void {
    const cam = this.cam;
    if (cam === null) return;
    const c = this.source.cells();
    // Not clamped: the glyph view clamps its own when it draws, and a load in graphics mode gets this centre back whole.
    const g = cam.toGlyph(c.cols, c.rows, false);
    this.glyphCells = { cols: c.cols, rows: c.rows };
    const glyph = this.source.glyph;
    glyph.camX = g.camX;
    glyph.camY = g.camY;
    glyph.z = cam.z;
    this.seen = { camX: g.camX, camY: g.camY };
  }

  /** A canvas px relative to the map rect, or null outside it. */
  private local(px: number, py: number): { x: number; y: number } | null {
    const r = this.source.rect();
    const x = px - r.x;
    const y = py - r.y;
    return x < 0 || y < 0 || x >= r.w || y >= r.h ? null : { x, y };
  }

  tileAt(px: number, py: number): TilePoint | null {
    const cam = this.camera();
    const at = this.local(px, py);
    if (cam === null || at === null || this.map === null) return null;
    return pickTile(at.x, at.y, cam, this.map);
  }

  tileAtCell(col: number, row: number): TilePoint | null {
    const r = this.source.rect();
    const c = this.source.cells();
    const cell = this.source.grid?.().cellPx ?? (c.cols > 0 ? r.w / c.cols : 1);
    return this.tileAt((col + 0.5) * cell, (row + 0.5) * cell);
  }

  creatureAt(px: number, py: number): EntityId | null {
    if (this.local(px, py) === null) return null;
    return pickSprite(px, py, this.source.creatureBoxes());
  }

  screenOf(p: TilePoint): { x: number; y: number } | null {
    const cam = this.camera();
    if (cam === null) return null;
    const r = this.source.rect();
    const s = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    return s.x < 0 || s.y < 0 || s.x >= r.w || s.y >= r.h ? null : { x: r.x + s.x, y: r.y + s.y };
  }

  centre(): TilePoint {
    const cam = this.camera();
    return cam === null ? { x: 0, y: 0, z: this.source.glyph.z } : cam.centreTile();
  }

  /** `centerOn`: the tile centred, framed so the map fills the view where it can (`IsoCamera.frameOn`); `exact`, centred as it is. */
  centreOn(p: TilePoint, exact = false): void {
    const cam = this.camera();
    if (exact) cam?.centreOn(p.x, p.y, p.z);
    else cam?.frameOn(p.x, p.y, p.z, this.source.keepWidth?.() ?? undefined);
    this.writeBack();
  }

  pan(dx: number, dy: number): void {
    this.camera()?.pan(dx, dy);
    this.writeBack();
  }

  panPx(dx: number, dy: number): void {
    this.camera()?.panPx(dx, dy);
    this.writeBack();
  }

  changeZ(dz: number): void {
    this.camera()?.changeZ(dz);
    this.writeBack();
  }

  zoom(delta: 1 | -1, at?: { x: number; y: number }): void {
    const cam = this.camera();
    if (cam === null) return;
    const local = at === undefined ? null : this.local(at.x, at.y);
    cam.zoomAt(delta, local ?? undefined);
    this.source.setZoomPref(cam.zoom);
    this.writeBack();
  }

  turn(delta: 1 | -1): void {
    this.camera()?.turnBy(delta);
  }

  /** The world box of the tiles the map rect shows on the view's level: its four corners on the floor plane. */
  columns(): { x0: number; y0: number; x1: number; y1: number } {
    const cam = this.camera();
    if (cam === null || this.map === null) return { x0: 0, y0: 0, x1: -1, y1: -1 };
    const r = this.source.rect();
    const corners = [cam.groundAt(0, 0), cam.groundAt(r.w, 0), cam.groundAt(0, r.h), cam.groundAt(r.w, r.h)];
    const fx = corners.map((g) => g.fx);
    const fy = corners.map((g) => g.fy);
    const clampTo = (n: number, hi: number): number => Math.max(0, Math.min(hi, n));
    return {
      x0: clampTo(Math.floor(Math.min(...fx)), this.map.w - 1),
      y0: clampTo(Math.floor(Math.min(...fy)), this.map.h - 1),
      x1: clampTo(Math.floor(Math.max(...fx)), this.map.w - 1),
      y1: clampTo(Math.floor(Math.max(...fy)), this.map.h - 1),
    };
  }

  cursorStep(dx: number, dy: number): { dx: number; dy: number } {
    const cam = this.camera();
    return cam === null ? { dx, dy } : cursorStep(dx, dy, cam.turn);
  }

  /**
   * The arrows' steps that bring a tile's diamond at least `margin` cursor steps inside the map
   * rect: a cursor step moves a diamond half its width across and half its height down. The boxes
   * over the map (the minimap and the level gauge, {@link IsoViewSource.occluded}) count as outside
   * it: a diamond that would lie within the margin of them is moved up or left, whichever takes
   * fewer steps, until it is clear; so does a panel laid over the map ({@link IsoViewSource.panel}),
   * left by moving the diamond down or left. A way that would bring it onto the other box is not
   * taken while the other way leaves it clear of both.
   */
  marginPan(p: TilePoint, margin: number): { dx: number; dy: number } {
    const cam = this.camera();
    if (cam === null) return { dx: 0, dy: 0 };
    const r = this.source.rect();
    const s = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    const mx = ((margin + 1) * ISO_TILE_W * cam.zoom) / 2;
    const my = ((margin + 1) * ISO_TILE_H * cam.zoom) / 2;
    const stepX = ISO_TILE_W * cam.zoom;
    const stepY = ISO_TILE_H * cam.zoom;
    const steps = (v: number, size: number, m: number, step: number): number => {
      if (size <= 2 * m) return 0;
      if (v < m) return -Math.ceil((m - v) / step);
      if (v > size - m) return Math.ceil((v - (size - m)) / step);
      return 0;
    };
    const dx = steps(s.x, r.w, mx, stepX);
    const dy = steps(s.y, r.h, my, stepY);
    // Where the diamond's centre is once the edges' steps are taken; a step moves the picture the other way.
    const clear = this.clearOfBoxes(s.x - dx * stepX, s.y - dy * stepY, mx, my);
    if (clear === null) return { dx, dy };
    const ux = Math.ceil(clear.x / stepX);
    const uy = Math.sign(clear.y) * Math.ceil(Math.abs(clear.y) / stepY);
    const left = { dx: dx + ux, dy };
    const vertical = { dx, dy: dy + uy };
    const free = (p: { dx: number; dy: number }): boolean => this.clearOfBoxes(s.x - p.dx * stepX, s.y - p.dy * stepY, mx, my) === null;
    if (ux <= Math.abs(uy)) return free(left) || !free(vertical) ? left : vertical;
    return free(vertical) || !free(left) ? vertical : left;
  }

  /**
   * The px a point of the map rect (relative to it) must move left (`x`) or up (`y`; down where
   * negative) to lie at least `(mx, my)` from the boxes over the map and the panel laid over it;
   * null when it does already, or when none is drawn. The boxes at the view's foot are left by
   * going up, the panel under the stock bar by going down.
   */
  private clearOfBoxes(x: number, y: number, mx: number, my: number): { x: number; y: number } | null {
    const r = this.source.rect();
    const boxes = this.source.occluded?.() ?? null;
    for (const o of [boxes, this.source.panel?.() ?? null]) {
      if (o === null || o.w <= 0 || o.h <= 0) continue;
      const x0 = o.x - r.x - mx;
      const y0 = o.y - r.y - my;
      const x1 = o.x - r.x + o.w + mx;
      const y1 = o.y - r.y + o.h + my;
      if (x <= x0 || y <= y0 || x >= x1 || y >= y1) continue;
      return { x: x - x0, y: o === boxes ? y - y0 : y - y1 };
    }
    return null;
  }

  /**
   * Look's follow box on the screen: the tile kept inside the middle half of the map rect, on its
   * level. The middle half can reach the boxes over the map (at 1280 × 800 with the sidebar open
   * the minimap's top left lies inside it, and at the smallest map rect that still draws them they
   * cover most of it), so a tile under them, with half a diamond round it, is moved up or left,
   * whichever is shorter, until it is clear.
   */
  follow(p: TilePoint): void {
    const cam = this.camera();
    if (cam === null) return;
    cam.z = p.z;
    cam.clamp();
    const r = this.source.rect();
    const s = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    const out = (v: number, size: number): number => {
      const lo = size / 4;
      const hi = size - size / 4;
      return v < lo ? v - lo : v > hi ? v - hi : 0;
    };
    let dx = out(s.x, r.w);
    let dy = out(s.y, r.h);
    const clear = this.clearOfBoxes(s.x - dx, s.y - dy, (ISO_TILE_W * cam.zoom) / 2, (ISO_TILE_H * cam.zoom) / 2);
    if (clear !== null) {
      if (clear.x <= Math.abs(clear.y)) dx += clear.x;
      else dy += clear.y;
    }
    if (dx !== 0 || dy !== 0) cam.panPx(-dx, -dy);
    this.writeBack();
  }

  /**
   * A tile a click opened a panel on, past the map rect's right or left edge or with its diamond
   * within `margin` diamond widths of it (the panel covers the right, and the view keeping its
   * centre as the rect narrows leaves the left), or under the panel laid over the map or within the
   * margin of its left edge: the picture moves sideways until the tile is in the middle of the
   * rect's width (of the part left of that panel, for a tile under it), then up or left (whichever is shorter) when the boxes over the map lie there.
   */
  reveal(p: TilePoint, margin: number): boolean {
    const cam = this.camera();
    if (cam === null || p.z !== cam.z) return false;
    const r = this.source.rect();
    const s = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    const tileW = ISO_TILE_W * cam.zoom;
    const edge = (margin + 0.5) * tileW;
    const panel = this.source.panel?.() ?? null;
    // Under the panel laid over the map, or within the margin of it.
    const under = panel !== null && s.x >= panel.x - r.x - edge && s.y >= panel.y - r.y && s.y < panel.y - r.y + panel.h + (ISO_TILE_H * cam.zoom) / 2;
    if (s.x >= edge && s.x <= r.w - edge && !under) return false;
    // To the middle of the rect's width, or of the part left of the panel laid over it.
    let dx = s.x - (under && panel !== null ? (panel.x - r.x) / 2 : r.w / 2);
    let dy = 0;
    const clear = this.clearOfBoxes(s.x - dx, s.y, tileW / 2, (ISO_TILE_H * cam.zoom) / 2);
    if (clear !== null) {
      if (clear.x <= Math.abs(clear.y)) dx += clear.x;
      else dy += clear.y;
    }
    cam.panPx(-dx, -dy);
    this.writeBack();
    const now = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    return now.x !== s.x || now.y !== s.y;
  }
}
