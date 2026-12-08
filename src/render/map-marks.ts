/**
 * What the interface draws on the map, as data (graphical-mode.md § `MapMark`): the box being
 * drawn and a selection, a zone rectangle's valid and blocked tiles, a room's open border, the
 * depot's gaps, the building ghost, the fuse zones and the blast preview. The fortress screen
 * hands a frame's marks to the map painter of the mode: the glyph mark painter
 * (`ui/map-marks-cells.ts`) writes them as cells, the graphical one draws them in pixels. The glyph
 * compositor draws the map cursor from the view; in graphics mode the app hands the painter the
 * cursor and the pointer's tile as two more marks (`cursor`, `hover`), which the glyph mark painter
 * never receives.
 */
import type { TileIndex } from '@core/types';

/** A tile by its coordinates (the same shape as `render/map-view.ts`'s and the panels' `TilePoint`). */
export interface TilePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * The styles of a tile list:
 * - `zone_ok`, `zone_bad`: a zone rectangle's tiles the zone may hold and those it may not;
 * - `room`: a selected room's open border tiles;
 * - `depot_gap`: where a caravan's way to the selected depot breaks, both sides of the break;
 * - `fuse`: a charge's fuse zone, or the ring of the blast preview;
 * - `blast`: the cube the blast preview's kegs clear.
 */
export type MapTileStyle = 'zone_ok' | 'zone_bad' | 'room' | 'depot_gap' | 'fuse' | 'blast';

/** One tile of a building ghost: whether the building may stand there, and whether a tree there is felled first. */
export interface GhostTile {
  readonly tile: TileIndex;
  readonly ok: boolean;
  readonly fells: boolean;
}

export type MapMark =
  /**
   * A box by two corners. `drawing`: the box a designation drag or click spans, shown on every
   * level it covers; `selection`: a selected rectangle, shown by its border on its level. The
   * screen hands a box only on a level where it shows.
   */
  | { readonly kind: 'box'; readonly a: TilePoint; readonly b: TilePoint; readonly style: 'drawing' | 'selection' }
  /** Tiles in a style; a painter shows those of the level it draws. */
  | { readonly kind: 'tiles'; readonly tiles: readonly TileIndex[]; readonly style: MapTileStyle }
  /**
   * A building ghost: the type, its origin and orientation as a placement would give them, and
   * its footprint's tiles. A drag of a one-tile type is one ghost per tile.
   */
  | { readonly kind: 'ghost'; readonly at: TilePoint; readonly building: string; readonly orientation: number; readonly tiles: readonly GhostTile[] }
  /** Tiles in a line: `rune`, the line a burst rune's blast clears, in the blast preview. */
  | { readonly kind: 'line'; readonly tiles: readonly TileIndex[]; readonly style: 'rune' }
  /**
   * Graphics mode only: the map cursor shown (the glyph compositor draws its own from the view),
   * on the view's level. The app adds it to the screen's marks for the graphical painter.
   */
  | { readonly kind: 'cursor'; readonly at: TilePoint }
  /** Graphics mode only: the tile under the pointer, outlined when the cursor is not on it. */
  | { readonly kind: 'hover'; readonly at: TilePoint };
