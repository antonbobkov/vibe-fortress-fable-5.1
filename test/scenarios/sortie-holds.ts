/** T-1658: the goblin holds that parties of `sortie-caves.ts` go to, for the fight's tests and its table of odds. */
import type { PocketCaptive, PocketInput, PocketMeans } from '@core/pocket';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { hourOfFight } from '@systems/sorties/fight';
import { HOLD, holdFight } from '@systems/sorties/hold';
import { placeHolders } from '@systems/sorties/holders';
import type { SortieSending } from './sortie-caves';

export interface SortieHold {
  readonly strength: number;
  /** The region's peril; 3 if not said. */
  readonly peril?: number;
  readonly wary?: boolean;
  readonly goods?: PocketInput['goods'];
  readonly kin?: readonly PocketCaptive[];
  readonly morale?: number;
}

/** What a hold of the table has: a middling draw of its rows. */
export const HOLD_GOODS: NonNullable<PocketInput['goods']> = [
  { what: 'arms', count: 1, on: 'holder' },
  { what: 'item', good: 'bar', material: 'steel', count: 7, on: 'cellar' },
  { what: 'item', good: 'log', material: 'ironwood', count: 6, on: 'yard' },
  { what: 'item', good: 'log', material: 'yew', count: 4, on: 'yard' },
  { what: 'item', good: 'rune_vial', material: 'rune', count: 10, on: 'cellar' },
  { what: 'item', good: 'powder_keg', material: 'oak', count: 3, on: 'cellar' },
  { what: 'item', good: 'cut_gem', material: 'ruby', count: 5, on: 'cellar' },
  { what: 'captive', count: 1, on: 'cages' },
  { what: 'item', good: 'ring', material: 'gold', count: 7, on: 'cellar' },
  { what: 'stolen', count: 1000, on: 'cellar' },
];

export function sortieOnHold(sending: SortieSending, hold: SortieHold, n: number, order: Partial<Pick<PocketInput, 'way' | 'first' | 'turnBack' | 'means'>> = {}): PocketInput {
  const { registry } = sending.hall.game;
  const { strength, peril = 3, wary = false, goods = HOLD_GOODS } = hold;
  const region = { peril, civDistance: {} } as unknown as Parameters<typeof placeHolders>[2];
  const holders = placeHolders({ kind: HOLD, grain: 500 }, strength, region, registry);
  const way = order.way ?? 'storm';
  const means: PocketMeans = order.means ?? (way === 'sneak' ? 'ropes' : 'powder_keg');
  const seed = `t1658|${strength}|${n}`;
  return {
    version: 1, seed, startTick: 3 * TICKS_PER_DAY + hourOfFight(holders, way, registry) * TICKS_PER_HOUR, party: sending.party, turnBack: 0, way, means, goods,
    ...holdFight({ kind: HOLD, holders, way, goods, seed, peril, wary, ...(hold.kin === undefined ? {} : { kin: hold.kin }) }, registry),
    ...(hold.morale === undefined ? {} : { morale: hold.morale }), ...order,
  };
}
