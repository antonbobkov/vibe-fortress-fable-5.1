/**
 * What the interface draws on the map, as data (graphical-mode.md § `MapMark`): the box being
 * drawn and a selection, a zone rectangle's valid and blocked tiles, a room's open border, the
 * depot's gaps, the building ghost, the fuse zones and the blast preview. The fortress screen
 * hands a frame's marks to the map painter of the mode: the glyph mark painter
 * (`ui/map-marks-cells.ts`) writes them as cells, the graphical one draws them in pixels. The glyph
 * compositor draws the map cursor from the view; in graphics mode the app hands the painter the
 * cursor, the pointer's tile and the creature Look shows as three more marks (`cursor`, `hover`,
 * `focus`), which the glyph mark painter never receives.
 */
import type { EntityId, TileIndex } from '@core/types';
import type { TilePoint } from './map-view';

export type { TilePoint };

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
  /** A bridge's hinge runs along this side of the tile. */
  readonly hinge?: 'w' | 'n' | 'e' | 's';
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
   * its footprint's tiles. A drag of a one-tile type is one ghost per tile. `glyph`: the glyph map
   * shows this one in place of the footprint's shade (a planned room's bed and door).
   */
  | { readonly kind: 'ghost'; readonly at: TilePoint; readonly building: string; readonly orientation: number; readonly tiles: readonly GhostTile[]; readonly glyph?: string }
  /** Tiles in a line: `rune`, the line a burst rune's blast clears, in the blast preview. */
  | { readonly kind: 'line'; readonly tiles: readonly TileIndex[]; readonly style: 'rune' }
  /**
   * Graphics mode only: the map cursor shown (the glyph compositor draws its own from the view),
   * on the view's level. The app adds it to the screen's marks for the graphical painter.
   */
  | { readonly kind: 'cursor'; readonly at: TilePoint }
  /** Graphics mode only: the tile under the pointer, outlined when the cursor is not on it. */
  | { readonly kind: 'hover'; readonly at: TilePoint }
  /**
   * Graphics mode only: the creature Look shows, selected or followed (or the one a clip follows),
   * which the renderer draws as a silhouette wherever the pictures in front of it hide any of it.
   */
  | { readonly kind: 'focus'; readonly id: EntityId };
