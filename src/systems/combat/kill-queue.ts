/**
 * 16 § Squads, kill orders: the queue is carried out in the order issued, but one that nobody of the squad can
 * come at lets the next go first: a beast on a ledge does not hold the squad back from the one at its throat.
 */

import { C, type Squad, type SquadOrder } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import type { EntityId } from '@core/types';
import { soldierReaches } from './threats';

/** Whether any of the squad's members on duty and on their feet can come at `target` ({@link soldierReaches}); nobody can at one that is off the map. */
function anyReaches(readers: ReaderSetLike, entities: EntityStore, registry: Registry, squad: Squad, target: EntityId): boolean {
  const t = entities.get(target, C.Position);
  if (t === undefined) return false;
  const to = readers.map.index(t.x, t.y, t.z);
  return squad.members.some((m) => {
    const at = entities.get(m, C.Position);
    return at !== undefined && entities.alive(m) && entities.get(m, C.Soldier)?.onDuty === true && entities.get(m, C.Body)?.conscious !== false &&
      soldierReaches(readers, entities, registry, m, readers.map.index(at.x, at.y, at.z), to);
  });
}

/**
 * Puts the first kill of the queue that somebody of the squad can come at before those that nobody can. With one
 * kill, on `hold`, or with none that can be come at, the queue stays as it was issued.
 */
export function bringKillForward(readers: ReaderSetLike, entities: EntityStore, registry: Registry, squad: Squad): void {
  const isKill = (order: SquadOrder | undefined): order is Extract<SquadOrder, { kind: 'kill' }> => order?.kind === 'kill';
  if (squad.stance === 'hold' || !isKill(squad.orders[0]) || !isKill(squad.orders[1])) return;
  const next = squad.orders.findIndex((order) => isKill(order) && entities.alive(order.targetId) && anyReaches(readers, entities, registry, squad, order.targetId));
  if (next <= 0) return;
  squad.orders = [squad.orders[next] as SquadOrder, ...squad.orders.filter((_, i) => i !== next)];
}
