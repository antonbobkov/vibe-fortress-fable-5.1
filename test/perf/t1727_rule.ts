/**
 * T-1727: the trap's shock to choose a number by, read from `T1727_RULE` at every trap: `old` (11 and 3, whatever the size),
 * or `<heard, for a party of ten>:<heard at most>:<trap, for a party of ten>:<floor of both>`. Absent or `game`: the game's own.
 */
import type { Party } from '@core/components';
import type { EntityId } from '@core/types';

type Morale = typeof import('@systems/threats/morale');

export function ruled(real: Morale): Morale {
  const shakeByTrap = (P: Party, ownTrap: EntityId = 0): void => {
    const rule = process.env['T1727_RULE'] ?? 'game';
    if (rule === 'game') return real.shakeByTrap(P, ownTrap);
    const first = P.wary === true && ownTrap !== 0 && P.trapsMet?.includes(ownTrap) !== true;
    if (first) (P.trapsMet ??= []).push(ownTrap);
    if (rule === 'old') return real.shake(P, -(first ? 11 : 3));
    const [heard, most, plain, floor] = rule.split(':').map(Number) as [number, number, number, number];
    const size = Math.max(1, P.members.length);
    real.shake(P, -Math.max(floor, first ? Math.min(most, (heard * 10) / size) : Math.min(plain, (plain * 10) / size)));
  };
  return { ...real, shakeByTrap };
}
