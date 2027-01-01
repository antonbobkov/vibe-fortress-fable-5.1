/**
 * 16 § Squads, a beast at one of ours: what one who keeps the post does about the beast the rest of his squad went for by itself.
 */
import type { Squad } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { strikesFromHere } from './close-up';
import type { TargetManager } from './targets';

/**
 * Whether one who keeps the post leaves this foe to those who went: it is a beast his squad is out for by itself, it goes neither for
 * him nor for another who keeps the post (`keeps`), and he cannot strike it from where he stands. Any other foe he meets as ever.
 */
export function leavesBeast(ctx: TickContext, squad: Pick<Squad, 'orders' | 'members'>, m: EntityId, tile: TileIndex, foe: EntityId, targets: TargetManager, keeps: (id: EntityId) => boolean): boolean {
  if (foe === 0 || !squad.orders.some((o) => o.kind === 'kill' && o.unasked === true && o.targetId === foe)) return false;
  const prey = targets.targetOf(foe);
  return prey !== m && !(squad.members.includes(prey) && keeps(prey)) && !strikesFromHere(ctx, m, tile, foe);
}
