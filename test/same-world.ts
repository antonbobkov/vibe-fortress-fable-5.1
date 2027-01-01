/**
 * Whether two games are the same, for a test that asks it every tick (docs/process/testing-strategy.md § A load plays on).
 *
 * Nine tenths of `game.hash()` go on the map's grids, tile by tile. Two games are compared sooner with the grids byte by
 * byte and the rest by its hash: all that the world hash covers, and no less strict.
 */
import { worldHash, type HeadlessGame } from '@app/headless';
import { expect } from 'vitest';

const GRIDS = ['kind', 'material', 'fluid', 'designation', 'flags', 'tempOverride'] as const;
const NO_TILES = new Uint8Array(0);

const bytes = (grid: Uint8Array | Uint16Array | Int8Array): Buffer => Buffer.from(grid.buffer, grid.byteOffset, grid.byteLength);

/** The world hash with the six grids left out; a grid the hash comes to cover besides them stays in. */
function hashWithoutGrids(game: HeadlessGame): string {
  const map = Object.create(game.map, Object.fromEntries(GRIDS.map((name) => [name, { value: NO_TILES }]))) as HeadlessGame['map'];
  return worldHash({ map, world: game.world } as HeadlessGame);
}

/** A game, or a `TestWorld` round one. */
type Played = HeadlessGame | { readonly game: HeadlessGame };
const gameOf = (of: Played): HeadlessGame => ('game' in of ? of.game : of);

/** True when everything the world hash covers is equal in both. */
export function sameWorld(one: Played, other: Played): boolean {
  const a = gameOf(one);
  const b = gameOf(other);
  return GRIDS.every((name) => bytes(a.map[name]).equals(bytes(b.map[name]))) && hashWithoutGrids(a) === hashWithoutGrids(b);
}

/** `expect(other.hash(), message).toBe(game.hash())`, sooner. */
export function expectSameWorld(other: Played, game: Played, message?: string): void {
  if (sameWorld(other, game)) return;
  expect(gameOf(other).hash(), message).toBe(gameOf(game).hash());
  throw new Error(`${message ?? 'the worlds'}: different, though their hashes are the same`);
}
