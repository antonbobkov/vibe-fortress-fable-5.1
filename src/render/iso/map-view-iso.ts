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
 * load, the sidebar's widening, a test) moves this view to the same centre on the next question.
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
  /** The map rect in cells: the glyph view whose top-left tile `camX`, `camY` is. */
  cells(): { readonly cols: number; readonly rows: number };
  /** The map view's width with the sidebar shut, device px: what the `Auto` zoom measures, so a panel opening does not change it. */
  autoWidth(): number;
  /** The Graphics zoom preference (24 § Settings): `auto` or a level of `ISO_ZOOM_LEVELS`. */
  zoomPref(): number | 'auto';
  /** A zoom step stores its level as the preference. */
  setZoomPref(zoom: number): void;
  /** The creatures' pictures of the last frame, device px of the canvas (the creatures layer reports them). */
  creatureBoxes(): readonly SpriteBox<EntityId>[];
}

export class IsoMapView implements MapView {
  readonly mode = 'graphics' as const;
  private cam: IsoCamera | null = null;
  private map: MapReader | null = null;
  /** The glyph camera this view last read or wrote: anything else is a move made elsewhere. */
  private seen: { camX: number; camY: number } | null = null;
  /** The map rect's size at the last question: when a panel narrows it, the ground keeps its place by the rect's top left, as in glyph mode. */
  private size: { w: number; h: number } | null = null;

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
    if (this.seen === null || this.seen.camX !== g.camX || this.seen.camY !== g.camY) {
      const c = this.source.cells();
      cam.fromGlyph(g.camX, g.camY, c.cols, c.rows);
    } else if (this.size !== null && (this.size.w !== r.w || this.size.h !== r.h)) {
      // The sidebar opened or shut: the picture stays where it was against the rect's top left.
      cam.panPx((this.size.w - r.w) / 2, (this.size.h - r.h) / 2);
      this.size = { w: r.w, h: r.h };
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
    const g = cam.toGlyph(c.cols, c.rows);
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
    const cell = c.cols > 0 ? r.w / c.cols : 1;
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

  centreOn(p: TilePoint): void {
    this.camera()?.centreOn(p.x, p.y, p.z);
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
   * rect: a cursor step moves a diamond half its width across and half its height down.
   */
  marginPan(p: TilePoint, margin: number): { dx: number; dy: number } {
    const cam = this.camera();
    if (cam === null) return { dx: 0, dy: 0 };
    const r = this.source.rect();
    const s = cam.screenOf(p.x + 0.5, p.y + 0.5, p.z);
    const mx = ((margin + 1) * ISO_TILE_W * cam.zoom) / 2;
    const my = ((margin + 1) * ISO_TILE_H * cam.zoom) / 2;
    const steps = (v: number, size: number, m: number, step: number): number => {
      if (size <= 2 * m) return 0;
      if (v < m) return -Math.ceil((m - v) / step);
      if (v > size - m) return Math.ceil((v - (size - m)) / step);
      return 0;
    };
    return { dx: steps(s.x, r.w, mx, ISO_TILE_W * cam.zoom), dy: steps(s.y, r.h, my, ISO_TILE_H * cam.zoom) };
  }

  /** Look's follow box on the screen: the tile kept inside the middle half of the map rect, on its level. */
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
    const dx = out(s.x, r.w);
    const dy = out(s.y, r.h);
    if (dx !== 0 || dy !== 0) cam.panPx(-dx, -dy);
    this.writeBack();
  }
}
