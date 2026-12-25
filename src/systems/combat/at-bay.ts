/**
 * 16 § Fleeing and morale in combat, at bay: a soldier on duty under a `flee` effect who has nowhere to run strikes the foe
 * at arm's length instead of standing and being struck.
 */
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { foesBeside } from './close-up';
import { hasRoomToRun } from './fled';
import type { TargetManager } from './targets';

/** The foe a soldier at bay strikes: the first at arm's length by id, or 0 for one who runs, or has nobody beside it. */
export function foeAtBay(ctx: TickContext, id: EntityId, targets: Pick<TargetManager, 'targetOf'>): EntityId {
  if (ctx.world.entities.get(id, C.Soldier)?.onDuty !== true || hasRoomToRun(ctx, id)) return 0;
  const p = ctx.world.entities.get(id, C.Position);
  return p === undefined ? 0 : foesBeside(ctx, id, ctx.world.map.index(p.x, p.y, p.z), targets)[0]?.id ?? 0;
}
