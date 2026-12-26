/** Who stands where in a camp when the party comes, whom they hold, and what they stole: `02-systems/27-sorties.md` § The fight, *The camp*. */

import type { PocketCaptive, PocketGood, PocketHolder, PocketInput, PocketWay } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import { itemValue } from '@systems/items/value';
import { calculateGearTier } from '@systems/threats/gear';
import { CAPTIVE_DWARF_PERMILLE, CAMP_WATCH } from './fight';
import type { Holders } from './holders';
import { placeKind } from './tables';

const ROLES: Readonly<Record<string, string>> = { gloam_captain: 'captain', gloam_archer: 'archers', gloam_hexer: 'hexer' };

export interface CampState {
  /** The region's peril, as 18 reads it for the gear of a raid. */
  readonly peril: number;
  /** They know that the hall may come again: nobody sleeps. */
  readonly wary?: boolean;
}

/** The people of a camp as the party finds them: by day they sit by the fire, by night they sleep; two keep watch at all hours, and twice as many where they are wary. */
export function campHolders(holders: readonly Holders[], way: PocketWay, registry: Registry, { peril, wary = false }: CampState): readonly PocketHolder[] {
  const all = holders.flatMap(({ species, n }) => Array.from({ length: n }, () => species));
  let watch = Math.min(wary ? 2 * CAMP_WATCH : CAMP_WATCH, all.length >> 1);
  const creatures = registry.table<{ id: string; factionDefault: string }>('creatures');
  return all.map((species): PocketHolder => {
    const role = ROLES[species] ?? 'warriors';
    const captain = role === 'captain';
    const bandit = creatures.byId(species)?.factionDefault !== 'hostile:gloam';
    const onWatch = role === 'warriors' && watch > 0;
    if (onWatch) watch -= 1;
    return {
      kind: 'raider', species, role, captain, gearTier: calculateGearTier(Math.max(1, peril), bandit ? 'bandits' : 'raid', captain),
      at: onWatch ? 'gap' : way === 'sneak' && !wary ? 'bed' : 'fire',
    };
  });
}

/** Who sits in a camp's cage: a man of the Hillfolk's caravans or a dwarf, the same one until he is let out. The hall's own come after them, by `kin`. */
export function campCaptives(kind: string, goods: readonly PocketGood[], seed: string, kin: readonly PocketCaptive[] = []): readonly PocketCaptive[] {
  const rng = new RngStream(seedFor(seed, 'places.captives'));
  const dwarves = CAPTIVE_DWARF_PERMILLE[kind] ?? 0;
  const strangers = goods.filter((g) => g.what === 'captive').flatMap((g) => Array.from({ length: g.count }, () => ({ species: rng.chance(dwarves) ? 'dwarf' : 'human' })));
  return [...strangers, ...kin];
}

/** All that the fight at a place of a people is made of. */
export interface CampFightOf extends CampState { readonly kind: string; readonly holders: readonly Holders[]; readonly way: PocketWay; readonly goods: readonly PocketGood[]; readonly seed: string; readonly kin?: readonly PocketCaptive[] }

/** What of a fight's record is a camp's own: spread it over the rest. */
export function campFight(camp: CampFightOf, registry: Registry): Pick<PocketInput, 'ground' | 'holders' | 'captives'> & { readonly morale: number } {
  return {
    ground: { kind: 'camp', seed: camp.seed }, holders: campHolders(camp.holders, camp.way, registry, camp), morale: placeKind(registry, camp.kind).strength.morale ?? 100,
    captives: campCaptives(camp.kind, camp.goods, camp.seed, camp.kin),
  };
}

interface Choice { readonly material: string; readonly weight: number }
interface Entry { readonly item: string | readonly string[]; readonly materials: readonly Choice[]; readonly count: readonly [number, number]; readonly weight: number; readonly rare?: boolean; readonly extra?: unknown; readonly sundries?: boolean }
interface ItemRow { readonly id: string; readonly mult: number; readonly weight: string }

/** Goods off the wagons of the Hillfolk and the Mountainhome, worth about `marks` together and never more: nothing alive, nothing raw and nothing heavy. */
export function stolenGoods(marks: number, seed: string, registry: Registry): readonly { readonly good: string; readonly material: string; readonly count: number; readonly each: number }[] {
  const rng = new RngStream(seedFor(seed, 'places.stolen'));
  const items = registry.table<ItemRow>('items');
  const materials = registry.table<{ id: string; value: number }>('materials');
  const rows = registry.derived<readonly { readonly civ: string; readonly entries: readonly Entry[] }[]>('caravanGoods')
    .filter((c) => c.civ === 'mountainhome' || c.civ === 'hillfolk')
    .flatMap((c) => c.entries.filter((e) => e.rare !== true && e.extra === undefined && e.sundries !== true && e.materials.length > 0));
  const wares = rows.flatMap(({ item, materials: made, count, weight }) => {
    const good = typeof item === 'string' ? [item] : item;
    const sold = made.filter((m) => materials.has(m.material));
    return sold.length > 0 && good.every((g) => items.has(g) && items.byId(g)?.weight !== 'heavy') ? [{ good, sold, count, weight }] : [];
  });
  const pick = <T extends { readonly weight: number }>(of: readonly T[]): T => {
    let left = rng.int(1, of.reduce((sum, x) => sum + x.weight, 0));
    return of.find((x) => (left -= x.weight) <= 0) as T;
  };
  const out: { good: string; material: string; count: number; each: number }[] = [];
  let left = marks;
  for (let tries = 0; tries < 40 && left > 0; tries += 1) {
    const ware = pick(wares);
    const good = ware.good[rng.int(0, ware.good.length - 1)] as string;
    const { material } = pick(ware.sold);
    const n = rng.int(ware.count[0], ware.count[1]);
    const each = itemValue(materials.byId(material)?.value ?? 1, items.byId(good)?.mult ?? 0, 1, false, 1);
    const count = each <= 0 ? 0 : Math.min(n, Math.floor(left / each));
    if (count <= 0) continue;
    left -= count * each;
    const same = out.find((o) => o.good === good && o.material === material);
    if (same === undefined) out.push({ good, material, count, each });
    else same.count += count;
  }
  return out;
}
