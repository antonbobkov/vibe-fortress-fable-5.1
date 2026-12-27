/**
 * T-1567, MOCK-UP HOOK, NOT FOR MASTER: what the mock-ups of the monsters (`test/mockups/T-1567/`)
 * lay over the game's own drawing. Empty in the game: with nothing in it both renderers and the
 * panels draw as they do on master. The mock-ups fill it before each picture.
 */
import type { TileIndex } from '@core/types';
import type { Rgb } from './palette';

export interface MockCell { glyph: number; fg: Rgb; bg: Rgb }

export interface MockLook {
  // glyph mode
  readonly glyph?: string;
  readonly fg?: Rgb;
  readonly bg?: Rgb;
  // graphics mode
  /** Its picture's key in place of its species'. */
  readonly key?: string;
  /** The colour `key`'s greys are tinted by. */
  readonly tint?: Rgb;
  /** Its picture's animation, whatever it does. */
  readonly anim?: string;
  /** Its ring: a colour, or null for none. */
  readonly ring?: Rgb | null;
  /** The ring's width in px (22 is a dwarf's). */
  readonly ringW?: number;
  readonly shadow?: boolean;
  /** The way it faces: 0 and 1 toward the viewer. */
  readonly facing?: number;
  /** Not drawn at all. */
  readonly hidden?: boolean;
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
  /** T-1823: in place of a floor's own flowers, flat on it; and a standing picture in the plants' static pass; and flat things on the ground after it. */
  flora: ((ctx: never, tile: never, t: never, meadow: boolean) => void) | null;
  standing: ((ctx: never, tile: never) => void) | null;
  /** What the panels draw, by panel. */
  data: Record<string, unknown>;
} = { creatures: new Map(), cell: null, cellLit: null, tile: null, tiles: new Set(), flora: null, standing: null, data: {} };
