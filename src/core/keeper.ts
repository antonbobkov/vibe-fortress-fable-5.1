/**
 * 18 § Cavern monsters, the keeper of a barrow, and § Great beasts, a beast nobody has struck: whom each
 * minds, asked by every system that would send a creature running from it or after it (10, 11, 16, 18).
 */

import type { Hostile } from './components';
import type { EntityId, TileIndex } from './types';

interface Tiles {
  xOf(i: TileIndex): number;
  yOf(i: TileIndex): number;
  zOf(i: TileIndex): number;
}

/** Tiles between two tiles: Chebyshev, levels counted. */
export function tilesApart(map: Tiles, a: TileIndex, b: TileIndex): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
}

/**
 * Whether a hostile may go for creature `id` on `tile`. Any does but a quiet beast, which minds nobody,
 * and a keeper: it minds nobody while its barrow is quiet, nobody beyond its reach of its home, and nobody it spares.
 */
export function mayMind(map: Tiles, hostile: Hostile | undefined, id: EntityId, tile: TileIndex): boolean {
  if (hostile?.quiet === true) return false;
  const keeper = hostile?.keeper;
  if (keeper === undefined || hostile?.home === undefined) return true;
  return keeper.quiet !== true && tilesApart(map, tile, hostile.home) <= keeper.reach && keeper.spares?.includes(id) !== true;
}

/** Whether it is the keeper of a quiet barrow or a great beast let be, which nobody goes for unasked. */
export function isQuiet(hostile: Hostile | undefined): boolean {
  return hostile?.quiet === true || hostile?.keeper?.quiet === true;
}
