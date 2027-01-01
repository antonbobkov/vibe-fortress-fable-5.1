/**
 * 11 § Assignment, a lever under the Hearth alert, and 17 § Patients and hospitals, *Wounds under the alert*: who of the sheltering
 * goes out to a lever that the player has ordered pulled, or to one with a wound, by the way that is the fewest steps from it and
 * leads over no foe's ground (10 § Eating and drinking, *While a party is on the map*).
 */
import type { EntityId, TileIndex } from '@core/types';
import { RAID_PATH_NODE_LIMIT } from '@systems/dwarves/constants';
import type { GroundView } from '@systems/dwarves/foe-ground';

/** The one of `from` (tile by dwarf) the fewest steps from one of `stands`, the lowest id on a tie; 0 when no way leads to any of them but over `foe`. */
export function nearestTo(view: GroundView, stands: readonly TileIndex[], from: ReadonlyMap<EntityId, TileIndex>, foe: { has(tile: TileIndex): boolean }): EntityId {
  const at = new Map<TileIndex, EntityId>();
  for (const [id, tile] of from) if (!at.has(tile) || id < (at.get(tile) as EntityId)) at.set(tile, id);
  if (at.size === 0) return 0;
  const edges = view.readers.pathing.searchEdges('walker', { faction: 'fortress' });
  const seen = new Set<TileIndex>(stands.filter((t) => !foe.has(t)));
  let frontier = [...seen];
  while (frontier.length > 0) {
    const met = frontier.flatMap((t) => at.get(t) ?? []);
    if (met.length > 0) return Math.min(...met);
    const next: TileIndex[] = [];
    for (const tile of frontier) {
      edges(tile, (to) => {
        if (seen.has(to) || foe.has(to) || seen.size >= RAID_PATH_NODE_LIMIT) return;
        seen.add(to);
        next.push(to);
      });
    }
    frontier = next;
  }
  return 0;
}
