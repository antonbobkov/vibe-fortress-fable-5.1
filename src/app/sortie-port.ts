/**
 * How the hall's raids are fought: the app's side of 27's port (`src/systems/sorties/port.ts`). Only the app
 * may build a second world, so the system hands over what stepped off the map and gets a sealed end back.
 */

import { C } from '@core/components';
import type { PocketHolder, PocketInput, PocketWork } from '@core/pocket';
import { carries, type Departure, type SortiePort, type TurnBack } from '@systems/sorties';
import { placeKey } from '@systems/sorties/places';
import { placeKind } from '@systems/sorties/tables';
import type { HeadlessGame } from './headless';
import { Pocket, partyOf } from './pocket';

export function sortiePort(hall: HeadlessGame): SortiePort {
  return {
    record: (departure) => realFight(hall, departure),
    open: (input) => new Pocket(input),
  };
}

/** How many down turn a party of `n` for home; 0: none. */
const turnBackAt = (when: TurnBack, n: number): number => ({ first: 1, third: Math.ceil(n / 3), half: Math.ceil(n / 2), never: 0 })[when];

/**
 * The record of the real fight. The one place where 27 makes one, so that T-1652's shared function (an order and
 * the hall in, a `PocketInput` out: the trials and the real fight differ only in the seed) takes its place whole.
 */
function realFight(hall: HeadlessGame, go: Departure): PocketInput {
  const { order, place, holders, members, hands, beasts, visit, startTick } = go;
  const key = placeKey(place);
  const works = hands.flatMap((id): { id: number; work: PocketWork }[] => {
    const skill = (name: string): number => hall.world.entities.get(id, C.Skills)?.level[hall.registry.table('skills').index(name)] ?? 0;
    const work = ([['medic', 'medicine'], ['miner', 'mining'], ['handler', 'animal_care']] as const).filter(([, name]) => skill(name) > 0).sort((a, b) => skill(b[1]) - skill(a[1]))[0];
    return work === undefined ? [] : [{ id, work: work[0] }];
  });
  const load = (id: number): number => carries({ entities: hall.world.entities, registry: hall.registry, tick: hall.tick }, id);
  return {
    version: 1,
    seed: `${hall.world.seed}|sortie.fight|${key}|${visit}`,
    ground: { kind: placeKind(hall.registry, place.kind).ground === 'cave' ? 'cave' : 'stockade', seed: `${hall.world.seed}|places.ground|${key}` },
    startTick,
    party: { ...partyOf(hall, order.squads, hands, members), works, beasts: beasts.map((id) => ({ id, carries: load(id) })) },
    holders: holders.flatMap(({ species, n }) => Array.from({ length: n }, (): PocketHolder => ({ kind: 'beast', species, asleep: true }))),
    turnBack: turnBackAt(order.turnBack, members.length + hands.length),
    way: order.way === 'sneak' ? 'sneak' : 'storm',
    first: order.first,
    goods: place.goods,
  };
}
