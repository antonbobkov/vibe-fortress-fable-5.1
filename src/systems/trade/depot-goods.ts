/** 20 § Moving goods to the depot: how a good of the hall comes to lie at a depot, a hauler's load or a beast in its cage. */
import { C, ItemFlag, type Tame } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';

/** Lay a fortress good in a depot, among the goods the merchants are shown. */
export function layInDepot(ctx: TickContext, id: EntityId, depotId: EntityId): void {
  if (!ctx.world.entities.has(depotId, C.Container)) ctx.world.entities.add(depotId, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
  ctx.world.services.items?.putIn(id, depotId);
  ctx.world.services.items?.setFlag(id, ItemFlag.AtDepot, true);
}

/** 08 § Cages, *Sold*: an animal without its mark. */
export function unmarkSale(tame: Tame): Tame {
  const next = { ...tame };
  delete next.forSale;
  return next;
}
