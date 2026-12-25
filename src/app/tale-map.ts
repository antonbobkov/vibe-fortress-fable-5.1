/**
 * The map of a tale's fight on the screen: the game's own two ways of drawing a map, a second time, over the small map's
 * readers and with a camera of their own (`ui/sorties/tale-show.ts` {@link TalePicture}). The hall's camera, zoom and
 * painters are not touched; only the sprite atlas is shared, which is the same pictures.
 */

import { C } from '@core/components';
import { STATUS_ROWS } from '@core/constants';
import type { GameEvent } from '@core/events';
import { POCKET_H, POCKET_W } from '@core/pocket';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { CanvasFactory, Ctx2D } from '@platform/canvas';
import type { GlyphMask } from '@render/atlas';
import { GLYPH_MAP_HOLE, type Rect } from '@render/cellbuffer';
import { Compositor, type ViewState } from '@render/compositor';
import { FLUID_ANIM_MS, LOG_ROWS } from '@render/constants';
import type { IsoMapPainter } from '@render/iso/painter';
import type { IsoMapView } from '@render/iso/map-view-iso';
import type { MapMark } from '@render/map-marks';
import type { MapView, TilePoint } from '@render/map-view';
import { GlyphMapView } from '@render/map-view-glyph';
import type { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import type { TalePicture } from '@ui/sorties/tale-show';
import type { Surface } from '@ui/surface';
import type { GraphicsKit } from './graphics-slot';
import { LAND } from './tale-place';

export interface TaleMapOptions {
  readonly registry: Registry;
  readonly palette: Palette;
  readonly ctx: Ctx2D;
  readonly createCanvas: CanvasFactory;
  readonly masks: () => readonly GlyphMask[];
  readonly cellPx: () => number;
  /** Graphics mode's code while the game draws in it; null in glyph mode. */
  readonly kit: () => GraphicsKit | null;
  readonly atlas: () => SpriteAtlas;
  /** The place the fight is shown in (`tale-readers.ts`). */
  readonly readers: () => ReaderSet;
  readonly reducedMotion: () => boolean;
}

/** A view of the place in the small map's tiles: out in the land there is nothing to point at. */
function onSmallMap(view: MapView): MapView {
  const back = (p: TilePoint | null): TilePoint | null => {
    if (p === null) return null;
    const [x, y] = [p.x - LAND, p.y - LAND];
    return x < 0 || y < 0 || x >= POCKET_W || y >= POCKET_H ? null : { x, y, z: p.z };
  };
  return new Proxy(view, {
    get: (on, name) => {
      switch (name) {
        case 'tileAt': return (px: number, py: number) => back(on.tileAt(px, py));
        case 'tileAtCell': return (col: number, row: number) => back(on.tileAtCell(col, row));
        case 'screenOf': return (p: TilePoint) => on.screenOf({ x: p.x + LAND, y: p.y + LAND, z: p.z });
        case 'centre': return () => { const c = on.centre(); return { x: c.x - LAND, y: c.y - LAND, z: c.z }; };
        default: {
          const value = Reflect.get(on, name, on) as unknown;
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(on) : value;
        }
      }
    },
  });
}

export class TaleMap implements TalePicture {
  /** The glyph camera: the view's top left tile and its level. */
  private readonly cam = { camX: 0, camY: 0, z: 1 };
  /** The view's centre between tiles, while it glides in glyph mode. */
  private centre: { x: number; y: number } | null = null;
  private rect: Rect = { col: 0, row: 0, cols: 1, rows: 1 };
  /** Closer than the hall's map: the small map is a fifth of its width, and a fight is a few dwarves. */
  private zoom: number | 'auto' = 2;
  private compositor: Compositor | null = null;
  private painter: IsoMapPainter | null = null;
  private iso: IsoMapView | null = null;
  /** The camera's place on the map of an earlier run of the fight, for the next run's: a new run is a new map. */
  private stood: { readonly fx: number; readonly fy: number; readonly turn: 0 | 1 | 2 | 3 } | null = null;
  private map: unknown = null;
  private readonly glyphs: GlyphMapView;

  constructor(private readonly options: TaleMapOptions) {
    this.glyphs = new GlyphMapView({ cam: this.cam, rect: () => this.rect, cellPx: options.cellPx, size: () => options.readers().map });
  }

  private pxRect(): { x: number; y: number; w: number; h: number } {
    const cell = this.options.cellPx();
    return { x: this.rect.col * cell, y: this.rect.row * cell, w: this.rect.cols * cell, h: this.rect.rows * cell };
  }

  /** The graphics view, made when the game first draws a frame of the tale in graphics and dropped when it leaves it. */
  private graphics(): { readonly painter: IsoMapPainter; readonly iso: IsoMapView } | null {
    const kit = this.options.kit();
    if (kit === null) {
      this.painter = null;
      this.iso = null;
      return null;
    }
    const o = this.options;
    this.iso ??= new kit.IsoMapView({
      glyph: this.cam,
      map: () => o.readers().map,
      rect: () => this.pxRect(),
      cells: () => ({ cols: this.rect.cols, rows: this.rect.rows }),
      autoWidth: () => this.pxRect().w,
      zoomPref: () => this.zoom,
      setZoomPref: (zoom) => { this.zoom = zoom; },
      creatureBoxes: () => this.painter?.creatureBoxes() ?? [],
    });
    const iso = this.iso;
    this.painter ??= new kit.IsoMapPainter({ ctx: o.ctx, palette: o.palette, registry: o.registry, masks: o.masks, createCanvas: o.createCanvas, cellPx: o.cellPx, camera: () => iso.camera(), atlas: o.atlas });
    const { map } = o.readers();
    const cam = iso.camera();
    if (cam !== null && this.map !== map) {
      if (this.stood !== null) Object.assign(cam, this.stood);
      iso.writeBack();
    }
    this.map = map;
    if (cam !== null) this.stood = { fx: cam.fx, fy: cam.fy, turn: cam.turn };
    return { painter: this.painter, iso };
  }

  get view(): MapView {
    return onSmallMap(this.place);
  }

  /** The view in the place's own tiles, as its readers count them. */
  get place(): MapView {
    return this.graphics()?.iso ?? this.glyphs;
  }

  onEvents(events: readonly GameEvent[]): void {
    this.painter?.onEvents(events);
    this.compositor?.onEvents(events, Math.floor(Date.now() / FLUID_ANIM_MS));
  }

  lay(s: Surface, rect: Rect, focus: EntityId | null): void {
    this.rect = rect;
    if (this.graphics() !== null) {
      for (let row = rect.row; row < rect.row + rect.rows; row += 1) for (let col = rect.col; col < rect.col + rect.cols; col += 1) s.put(col, row, GLYPH_MAP_HOLE, s.theme.black, s.theme.black);
      return;
    }
    this.compositor ??= new Compositor({ registry: this.options.registry, palette: this.options.palette });
    // The compositor lays out a whole screen: one whose map is this rect.
    const cells = this.compositor.compose(this.options.readers(), this.state(), rect.cols, rect.rows + STATUS_ROWS + LOG_ROWS);
    for (let row = 0; row < rect.rows; row += 1) {
      for (let col = 0; col < rect.cols; col += 1) {
        const k = row * rect.cols + col;
        s.put(rect.col + col, rect.row + row, cells.glyph[k] as number, cells.fg[k] as number, cells.bg[k] as number);
      }
    }
    const p = focus === null ? undefined : this.options.readers().entities.get(focus, C.Position);
    if (p === undefined || p.z !== this.cam.z) return;
    const [col, row] = [p.x - this.cam.camX, p.y - this.cam.camY];
    if (col >= 0 && col < rect.cols && row >= 0 && row < rect.rows) s.invert({ col: rect.col + col, row: rect.row + row, cols: 1, rows: 1 });
  }

  private state(): ViewState {
    return { ...this.cam, sidebarOpen: false, cursor: null, overlays: [], selectedZone: 0, animFrame: Math.floor(Date.now() / FLUID_ANIM_MS), reducedMotion: this.options.reducedMotion() };
  }

  paint(marks: readonly MapMark[]): void {
    const g = this.graphics();
    if (g === null) return;
    g.painter.paint({ readers: this.options.readers(), view: { ...this.state(), holeMap: true }, rect: this.pxRect(), marks, animMs: this.options.reducedMotion() ? 0 : Date.now() });
  }

  settled(): boolean {
    return this.painter?.settled() ?? true;
  }

  glide(goal: TilePoint, part: number): void {
    const to = { x: goal.x + LAND, y: goal.y + LAND, z: goal.z };
    const g = this.graphics();
    if (g !== null) {
      const cam = g.iso.camera();
      if (cam === null) return;
      cam.z = to.z;
      cam.fx += (to.x + 0.5 - cam.fx) * part;
      cam.fy += (to.y + 0.5 - cam.fy) * part;
      cam.clamp();
      g.iso.writeBack();
      return;
    }
    const size = this.options.readers().map;
    const now = this.glyphs.centre();
    // Between tiles the cells cannot follow: the place it has come to is kept here, unless something else moved the view.
    if (this.centre === null || Math.abs(this.centre.x - now.x) > 1 || Math.abs(this.centre.y - now.y) > 1) this.centre = { x: now.x, y: now.y };
    this.centre = { x: this.centre.x + (to.x - this.centre.x) * part, y: this.centre.y + (to.y - this.centre.y) * part };
    // A map smaller than the view stands in its middle.
    if (size.w <= this.rect.cols && size.h <= this.rect.rows) {
      this.cam.camX = -Math.floor((this.rect.cols - size.w) / 2);
      this.cam.camY = -Math.floor((this.rect.rows - size.h) / 2);
      this.cam.z = to.z;
    } else this.glyphs.centreOn({ x: Math.round(this.centre.x), y: Math.round(this.centre.y), z: to.z });
  }
}
