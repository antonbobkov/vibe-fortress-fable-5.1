/**
 * What a settlement of a trading people is to a raid: its guards, its store, and who is kept there:
 * `02-systems/27-sorties.md` § The fight, *The steading*; § What a place holds. Those of it who do not fight are behind a barred
 * door and are of the picture alone: nothing in a fight can reach them.
 */

import { hash, hash64 } from '@core/noise';
import type { PocketCaptive, PocketHolder, PocketInput, PocketWay } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { Civ } from '@core/types';
import { RARE_GOODS_REP } from '@systems/trade/constants';
import { drawGood, eligibleGoodsEntries } from '@systems/trade/goods';
import type { RegionRecord, WorldMap } from '@systems/worldgen';
import { CAMP_WATCH } from './fight';
import type { Holders } from './holders';
import type { HeldGood } from './holds';
import { settledBy, type Place } from './places';
import { placeKind } from './tables';

export const SETTLEMENT = 'settlement';

/** What a store holds of a lot, times what a caravan brings of it: the Wildwood sells dear and light, and puts by more of it. */
export const STORE_LOT: Readonly<Record<string, number>> = { hillfolk: 3, wildwood: 5 };
/** Goods of a caravan worth less than this apiece are not put by, in marks. */
const STORE_LEAST_WORTH = 2;
/** How well the guards of each people fight: 18's gear tier, for their skill alone. What they wear is their caravans'. */
export const GUARD_SKILL: Readonly<Record<string, number>> = { hillfolk: 3, wildwood: 2 };

interface ItemRow { readonly id: string; readonly weight: string; readonly category: string }

/** The people of a settlement; undefined for any other place. */
export const peopleOf = (place: Pick<Place, 'kind' | 'region'>, world: Pick<WorldMap, 'regions'> | null | undefined): Civ | undefined => {
  const region = place.kind === SETTLEMENT ? world?.regions[place.region] : undefined;
  return region === undefined ? undefined : settledBy(region);
};

/** `n` lots of what the people's caravans bring, the rare goods of a friend among them, of what one can carry and what keeps. */
export function storeGoods(world: WorldMap, place: Pick<Place, 'kind' | 'region'>, n: number, on: string, registry: Registry): HeldGood[] {
  const rng = new RngStream(hash(hash64(world.seed), 'places.holds.store', place.region, place.kind));
  const [items, materials] = [registry.table<ItemRow>('items'), registry.table<{ id: string }>('materials')];
  const people = settledBy(world.regions[place.region] as RegionRecord);
  const lot = STORE_LOT[people] ?? 1;
  const keeps = (id: string): boolean => items.has(id) && items.byId(id)?.weight !== 'heavy' && id !== 'raw_meat';
  const rows = eligibleGoodsEntries(registry, people, RARE_GOODS_REP)
    .filter((e) => e.extra === undefined && e.materials.length > 0 && (typeof e.item === 'string' ? [e.item] : e.item).every(keeps));
  const out: (HeldGood & { count: number })[] = [];
  for (let tries = 0, lots = 0; lots < n && tries < 10 * n; tries += 1) {
    const drawn = drawGood(registry, rng.weighted(rows.map((e) => [e, e.weight] as const)), RARE_GOODS_REP, rng);
    if (drawn === null || drawn.value / drawn.count < STORE_LEAST_WORTH) continue;
    lots += 1;
    const [good, material, count] = [items.idOf(drawn.type), materials.idOf(drawn.material), drawn.count * lot];
    const same = out.find((g) => g.good === good && g.material === material);
    if (same === undefined) out.push({ what: 'item', good, material, count, on });
    else same.count += count;
  }
  return out;
}

/** The guards as the party finds them: two at the ways in, and four where they are wary; the rest about the yard by day and asleep by night. */
export function steadingHolders(holders: readonly Holders[], people: Civ, way: PocketWay, wary: boolean): readonly PocketHolder[] {
  const all = holders.flatMap(({ species, n }) => Array.from({ length: n }, () => species));
  const watch = Math.min(wary ? 2 * CAMP_WATCH : CAMP_WATCH, all.length >> 1);
  return all.map((species, k): PocketHolder => ({
    kind: 'raider', species, role: people === 'wildwood' ? 'archers' : 'warriors', captain: false, gearTier: GUARD_SKILL[people] ?? 1, guards: people === 'wildwood' ? 'wildwood' : 'hillfolk',
    at: k < watch ? 'gap' : way === 'sneak' && !wary ? 'bed' : 'fire',
  }));
}

/** What of a fight's record is a settlement's own: spread it over the rest. */
export function steadingFight(
  { people, holders, way, seed, wary = false, kin = [] }: { readonly people: Civ; readonly holders: readonly Holders[]; readonly way: PocketWay; readonly seed: string; readonly wary?: boolean; readonly kin?: readonly PocketCaptive[] },
  registry: Registry,
): Pick<PocketInput, 'ground' | 'holders' | 'captives'> & { readonly morale: number } {
  return {
    ground: { kind: 'steading', seed, people: people === 'wildwood' ? 'wildwood' : 'hillfolk' }, holders: steadingHolders(holders, people, way, wary),
    morale: placeKind(registry, SETTLEMENT).strength.morale ?? 100, captives: kin,
  };
}
