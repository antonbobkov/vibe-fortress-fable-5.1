/**
 * 16 § Melee, the front of a tile: of the creatures of one side that stand on one tile, `STRIKERS_PER_TILE` strike at arm's
 * length; those behind them wait until one of the front falls or goes.
 */
import { C } from '@core/components';
import type { ReaderSetLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { STRIKERS_PER_TILE } from './constants';

/** Whether a creature on `tile` is of its side's front there: fewer than `cap` before it, by id, are on their feet with their target at arm's length. */
export function inFront(readers: Pick<ReaderSetLike, 'entities' | 'spatial'>, id: EntityId, tile: TileIndex, targetOf: (id: EntityId) => EntityId, cap = STRIKERS_PER_TILE): boolean {
  const { entities } = readers;
  const here = readers.spatial.at(tile);
  if (here.length <= cap) return true;
  const at = entities.get(id, C.Position);
  const faction = entities.get(id, C.Creature)?.faction;
  let before = 0;
  for (const other of here) {
    if (other >= id || entities.get(other, C.Creature)?.faction !== faction || entities.get(other, C.Body)?.conscious === false) continue;
    const p = entities.get(targetOf(other), C.Position);
    if (p === undefined || at === undefined || p.z !== at.z || Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) > 1) continue;
    before += 1;
    if (before >= cap) return false;
  }
  return true;
}
