/**
 * The seams of the two display modes (`01-architecture/graphical-mode.md` § The seams).
 *
 * The app draws the map rectangle through a {@link MapPainter} in graphics mode and through the
 * compositor's cells in glyph mode; the fortress screen reaches the map only through a
 * {@link MapView}. Both are presentation only: nothing here writes the world.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { ViewState } from './compositor';
import type { MapMark } from './map-marks';

/** How the game draws: the glyph grid of 23 and 24, or the graphical mode (23 § Graphical mode). */
export type DisplayMode = 'glyphs' | 'graphics';

export interface TilePoint { readonly x: number; readonly y: number; readonly z: number }

/** What the app hands the map painter each frame. */
export interface MapFrame {
  readonly readers: ReaderSet;
  /** 23's ViewState, with the camera of the mode. */
  readonly view: ViewState;
  /** The map rect, device px. */
  readonly rect: { x: number; y: number; w: number; h: number };
  /** What the UI draws on the map (`render/map-marks.ts`). */
  readonly marks: readonly MapMark[];
  /** The presentation clock in ms; 0 with reduced motion. */
  readonly animMs: number;
}

export interface MapPainter {
  readonly mode: DisplayMode;
  paint(frame: MapFrame): void;
  /** Render-dirty marks, flashes. */
  onEvents(events: readonly GameEvent[]): void;
  /**
   * A command given while time is paused: the tiles it names and the events it has queued are
   * render-dirty now, since its events wait for the next tick (23 § Graphical mode › Performance).
   * Glyph mode composes every frame and has none.
   */
  markPaused?(tiles: readonly TileIndex[], pending: readonly GameEvent[]): void;
}

/** The map as the fortress screen sees it, in either mode. Pixel arguments are canvas device px. */
export interface MapView {
  readonly mode: DisplayMode;
  /** The tile of the view's level under a pixel (the drawn surface), or null off the map. */
  tileAt(px: number, py: number): TilePoint | null;
  /** The tile under a cell's centre: a pointer that came without its pixel. */
  tileAtCell(col: number, row: number): TilePoint | null;
  /** The creature whose sprite is under a pixel (graphics), or null; glyph mode answers null. */
  creatureAt(px: number, py: number): EntityId | null;
  /** The pixel at a tile's top centre, or null when it is not in view. */
  screenOf(p: TilePoint): { x: number; y: number } | null;
  /** The tile at the view's centre, on the view's level. */
  centre(): TilePoint;
  /** `centerOn`: graphics mode frames the map unless `exact` (a minimap press, which follows the pointer). */
  centreOn(p: TilePoint, exact?: boolean): void;
  /** One step of the arrows: glyph mode moves the camera a cell; graphics a tile along the screen arrow. */
  pan(dx: number, dy: number): void;
  /** A drag by `(dx, dy)` px: the ground under the pointer follows it (glyph mode: whole cells). */
  panPx(dx: number, dy: number): void;
  changeZ(dz: number): void;
  zoom(delta: 1 | -1, at?: { x: number; y: number }): void;
  /** A quarter turn of the camera; glyph mode does nothing. */
  turn(delta: 1 | -1): void;
  /** The world box of the columns in view on the view's level, for follow, edge scroll and the cursor margin. */
  columns(): { x0: number; y0: number; x1: number; y1: number };
  /** A keyboard step of the map cursor in screen terms, as a world step: glyph mode (dx, dy); graphics turned. */
  cursorStep(dx: number, dy: number): { dx: number; dy: number };
  /** The `pan` steps that bring a tile at least `margin` tiles inside the view's edges; zero when it is. */
  marginPan(p: TilePoint, margin: number): { dx: number; dy: number };
  /** Look's follow: the view moves only as far as it must to keep a tile inside its middle half, and goes to its level. */
  follow(p: TilePoint): void;
  /**
   * A tile a click opened a panel on: when it lies past the view's right or left edge or within
   * `margin` tiles of either, the view moves sideways, keeping its level and turn, so the tile is in the middle
   * of the view's width (graphics: and clear of the boxes over the map). True when the view moved.
   */
  reveal(p: TilePoint, margin: number): boolean;
}
