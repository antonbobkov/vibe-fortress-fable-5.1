/** T-1655: the camps of bandits and goblins that parties of `sortie-caves.ts` go to, for the fight's tests and its table of odds. */
import type { PocketCaptive, PocketInput } from '@core/pocket';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { campFight } from '@systems/sorties/camp';
import { hourOfFight } from '@systems/sorties/fight';
import { placeHolders } from '@systems/sorties/holders';
import type { SortieSending } from './sortie-caves';

export interface SortieCamp {
  readonly kind: 'bandit_camp' | 'goblin_camp';
  readonly strength: number;
  /** The region's peril; 2 if not said. */
  readonly peril?: number;
  readonly wary?: boolean;
  readonly goods?: PocketInput['goods'];
  readonly kin?: readonly PocketCaptive[];
  /** Another morale than the kind's, to tune by. */
  readonly morale?: number;
  /** Another hour of the day than the way's own. */
  readonly hour?: number;
  /** A storm by the narrow gap. */
  readonly narrow?: boolean;
}

/** What a camp of the table has: a middling draw of its rows. */
export const CAMP_GOODS: Readonly<Record<SortieCamp['kind'], NonNullable<PocketInput['goods']>>> = {
  bandit_camp: [
    { what: 'item', good: 'cloth', material: 'wool_cloth', count: 8, on: 'hoard' },
    { what: 'item', good: 'leather_piece', material: 'leather', count: 6, on: 'hoard' },
    { what: 'item', good: 'cheese', material: 'cheese', count: 10, on: 'hoard' },
    { what: 'item', good: 'drink', material: 'ale', count: 30, on: 'hoard' },
    { what: 'item', good: 'log', material: 'oak', count: 5, on: 'fire' },
    { what: 'animal', good: 'cow', count: 1, on: 'pen' },
    { what: 'captive', count: 1, on: 'cage' },
  ],
  goblin_camp: [
    { what: 'arms', count: 1, on: 'holder' },
    { what: 'item', good: 'bar', material: 'iron', count: 5, on: 'hoard' },
    { what: 'stolen', count: 350, on: 'hoard' },
    { what: 'captive', count: 1, on: 'cage' },
  ],
};

export function sortieOnCamp(sending: SortieSending, camp: SortieCamp, n: number, order: Partial<Pick<PocketInput, 'way' | 'first' | 'turnBack'>> = {}): PocketInput {
  const { registry } = sending.hall.game;
  const { kind, strength, peril = 2, wary = false, goods = CAMP_GOODS[kind] } = camp;
  const region = { peril, civDistance: {} } as unknown as Parameters<typeof placeHolders>[2];
  const holders = placeHolders({ kind, grain: 500 }, strength, region, registry);
  const way = order.way ?? 'storm';
  const seed = `t1655|${kind}|${strength}|${n}`;
  return {
    version: 1, seed, startTick: 3 * TICKS_PER_DAY + (camp.hour ?? hourOfFight(holders, way, registry)) * TICKS_PER_HOUR, party: sending.party, turnBack: 0, way, goods,
    ...campFight({ kind, holders, way, goods, seed, peril, wary, ...(camp.kin === undefined ? {} : { kin: camp.kin }) }, registry),
    ...(camp.morale === undefined ? {} : { morale: camp.morale }), ...(camp.narrow === true ? { narrow: true as const } : {}), ...order,
  };
}
