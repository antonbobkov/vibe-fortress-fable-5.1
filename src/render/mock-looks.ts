/**
 * T-1518, MOCK-UP HOOK, NOT FOR MASTER: the fake artifacts and the look options of
 * `test/mockups/T-1518/`. Empty in the game: with nothing in it everything draws as on master.
 */
import type { EntityId } from '@core/types';

export interface MockTrait { readonly name: string; readonly points: number; readonly line: string }
export interface MockArt {
  readonly name: string;
  /** "bronze great axe". */
  readonly item: string;
  readonly traits: readonly MockTrait[];
  readonly quirk?: MockTrait;
  /** "made Year 4 by Brynja Coldhammer" */
  readonly from: string;
  readonly bearer?: string;
  readonly bearers?: readonly string[];
  readonly kills?: number;
  readonly place?: string;
  /** The stone set in it: "Cut ruby: burns what it strikes." */
  readonly stone?: string;
}

export const MOCK: {
  /** The artifacts, by item. */
  arts: Map<EntityId, MockArt>;
  /** Inspired dwarves: waiting for an answer, held, or at the work. */
  inspired: Map<EntityId, 'offered' | 'held' | 'working'>;
  /** The option of each look, by its item; '' or absent: the game as it is. */
  opt: Record<string, string>;
  data: Record<string, unknown>;
} = { arts: new Map(), inspired: new Map(), opt: {}, data: {} };

export const ARTIFACT_GOLD = 0xffd24a;
export const ARTIFACT_GROUND = 0x6a4a00;
export const INSPIRED_VIOLET = 0xc79bff;
