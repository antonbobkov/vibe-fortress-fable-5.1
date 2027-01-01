import type { TileIndex } from '@core/types';
import type { TestWorld } from '../../scenarios/test-world';

/**
 * Shuts a tile to the fortress's own walks alone: neither the labels nor the board know of it, as with the ground about a
 * lit charge, and like that one it marks its chunk as it opens. (Forbidden traffic is no such thing: the board knows what it cuts off.) Returns what opens it again.
 */
export function shutToWalks(w: TestWorld, tile: TileIndex): () => void {
  const { hooks } = w.game.pathing.graph;
  const given = hooks.blocksMovementAt;
  hooks.blocksMovementAt = (i, cls, faction, mover) => (i === tile && faction === 'fortress') || given(i, cls, faction, mover);
  return () => {
    hooks.blocksMovementAt = given;
    w.map.markChunkDirty(tile, true, true);
  };
}
