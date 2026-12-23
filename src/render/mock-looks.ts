/**
 * T-1481, MOCK-UP HOOK, NOT FOR MASTER: what the mock-ups of the unquiet dead (`test/mockups/T-1481/`)
 * lay over the game's own drawing. Empty in the game: with nothing in it both renderers draw as they do
 * on master. The mock-ups fill it before each picture.
 */
import type { TileIndex } from '@core/types';
import type { Rgb } from './palette';

export interface MockCell { glyph: number; fg: Rgb; bg: Rgb }

export interface MockLook {
  // glyph mode
  readonly glyph?: string;
  readonly fg?: Rgb;
  readonly bg?: Rgb;
  /** The glyph's colour moved this far toward the ground's under it (a faint letter). */
  readonly fade?: number;
  /** Alternates with the cell under it, at the rate an unconscious creature alternates with `_`. */
  readonly alternate?: boolean;
  // graphics mode
  /** Its picture's key in place of its species'. */
  readonly key?: string;
  /** Every layer in this one tone, at this opacity. */
  readonly cold?: { readonly tint: Rgb; readonly alpha: number };
  /** Its picture drawn again over itself in one colour. */
  readonly wash?: { readonly color: Rgb; readonly alpha: number };
  /** A dwarf's own picture in a dead one's pallor (`pale`, the items layer's). */
  readonly pale?: boolean;
  /** Eyes over a dwarf's layers (`risen:eyes`). */
  readonly eyes?: Rgb;
  /** Its ring: a colour, or null for none. */
  readonly ring?: Rgb | null;
  readonly shadow?: boolean;
  /** The way it faces: 0 and 1 toward the viewer. */
  readonly facing?: number;
}

export const MOCK: {
  creatures: Map<number, MockLook>;
  /** Over a composed cell, before the night dims it. */
  cell: ((i: TileIndex, cell: MockCell, glyphOf: (ch: string) => number) => MockCell) | null;
  /** The same, after the night. */
  cellLit: ((i: TileIndex, cell: MockCell, glyphOf: (ch: string) => number) => MockCell) | null;
  /** Over a tile of the graphical map, in the creatures' pass: `before` the creatures and after them. */
  tile: ((ctx: never, tile: never, before: boolean) => void) | null;
  tiles: Set<TileIndex>;
  /** Water drawn in another colour on the graphical map, by tile. */
  water: Map<TileIndex, Rgb>;
} = { creatures: new Map(), cell: null, cellLit: null, tile: null, tiles: new Set(), water: new Map() };
