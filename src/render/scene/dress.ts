/**
 * What a picture of a place is dressed with beyond its map (27 § The tale, *The place*): old bones, nests, rubble, a
 * torch in the ground. None of it is in the world: a reader set that has it registers it under {@link DRESS_ID}, the
 * hall's never does.
 */

import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { SpriteKey } from '../sprites/keys';

export const DRESS_ID = 'dress';

export interface DressThing {
  readonly key: SpriteKey;
  readonly anim?: string;
  /** Which of the animation's frames, for art of several kinds. */
  readonly variant?: number;
  /** A palette colour, for art drawn in greys. */
  readonly color?: string;
  /** World px from the tile's middle. */
  readonly dx?: number;
  readonly dy?: number;
  /** It lies flat on the floor, under everything that stands. */
  readonly flat?: boolean;
  /** Its picture moves (a flame). */
  readonly moves?: boolean;
  readonly alpha?: number;
  /** Which way it is turned, 0 to 3. */
  readonly facing?: number;
  /** How glyph mode shows it, on a tile with nothing else on it, and in which palette colour; absent, it does not. */
  readonly glyph?: readonly [string, string];
}

/** A light that is no building's: `fire-light.ts`'s source. */
export interface DressLight {
  readonly seeds: readonly TileIndex[];
  readonly strength: number;
  readonly reach: number;
}

export interface DressReader {
  /** What is always there. */
  at(i: TileIndex): readonly DressThing[];
  /** What comes and goes, or moves, by tile. */
  moving(): ReadonlyMap<TileIndex, readonly DressThing[]>;
  /** The same list for as long as no light has changed. */
  lights(): readonly DressLight[];
  /** Whether a wall is a hill's outside: it is drawn with the ground that lies on it, a level up. */
  hill(i: TileIndex): boolean;
}

/** The dress of a reader set, or null: the hall's has none. */
export function dressOf(readers: ReaderSet): DressReader | null {
  return readers.has(DRESS_ID) ? readers.of<DressReader>(DRESS_ID) : null;
}
