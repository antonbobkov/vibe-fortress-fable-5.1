/** Who stands where in a goblin hold when the party comes, and how the party means to be through its wall: `02-systems/27-sorties.md` § The fight, *The hold*. */

import type { KeptArtifact } from '@core/artifacts';
import type { PocketGood, PocketHolder, PocketInput, PocketMeans, PocketWay } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import type { ArtifactRecord } from '@systems/items/artifact-list';
import type { ItemsReader } from '@systems/items/reader';
import type { ItemFilter } from '@systems/items/search';
import { calculateGearTier } from '@systems/threats/gear';
import { campCaptives, type CampFightOf } from './camp';
import { HOLD_ARMS_BELOW, HOLD_DOOR_WATCH, HOLD_GATE_WATCH, HOLD_ROPES, HOLD_WALK_WATCH } from './fight';
import type { Holders } from './holders';
import { HOLD } from './places';
import { placeKind } from './tables';

export { HOLD };

const ROLES: Readonly<Record<string, string>> = { gloam_captain: 'captain', gloam_archer: 'archers', gloam_hexer: 'hexer' };

/**
 * The people of a hold as the party finds them. By day every archer is on the walk, two watch the gate, and the rest are in the
 * yard and the hall. By night two archers go round on the walk, two watch the gate, two stand before the hall and the rest sleep; where they are wary nobody does. The trollkin are in their pen at all hours.
 */
export function holdHolders(holders: readonly Holders[], way: PocketWay, { peril, wary = false }: Pick<CampFightOf, 'peril' | 'wary'>): readonly PocketHolder[] {
  const night = way === 'sneak' && !wary;
  let [gate, walk, door] = [HOLD_GATE_WATCH, night ? HOLD_WALK_WATCH : Infinity, night ? HOLD_DOOR_WATCH : 0];
  return holders.flatMap(({ species, n }) => Array.from({ length: n }, (): PocketHolder => {
    const role = ROLES[species] ?? 'warriors';
    const captain = role === 'captain';
    let at: NonNullable<Extract<PocketHolder, { kind: 'raider' }>['at']> = night ? 'bed' : 'fire';
    if (species === 'trollkin') at = 'pen';
    else if (role === 'archers' && walk > 0) { at = 'walk'; walk -= 1; }
    else if (role === 'warriors' && gate > 0) { at = 'gap'; gate -= 1; }
    else if (role === 'warriors' && door > 0) { at = 'fire'; door -= 1; }
    return { kind: 'raider', species, role, captain, gearTier: calculateGearTier(Math.max(1, peril), 'raid', captain) - (captain ? 0 : HOLD_ARMS_BELOW), at };
  }));
}

/** What of a fight's record is a hold's own: spread it over the rest. */
export function holdFight(hold: CampFightOf & { readonly rock?: string }, registry: Registry): Pick<PocketInput, 'ground' | 'holders' | 'captives'> & { readonly morale: number } {
  return {
    ground: { kind: 'hold', seed: hold.seed, ...(hold.rock === undefined ? {} : { rock: hold.rock }) }, holders: holdHolders(hold.holders, hold.way, hold),
    morale: placeKind(registry, hold.kind).strength.morale ?? 100, captives: campCaptives(hold.kind, hold.goods, hold.seed, hold.kin),
  };
}

// ---------- what goes along for the wall ----------

/** The things of the hall's stock that open a gate, the one it takes first, and what it takes to go over the wall. */
const OPENERS: readonly PocketMeans[] = ['powder_keg', 'burst_rune'];

/** What of the stock a party takes along for its means, and how many; null for its own axes. */
export function meansTaken(registry: Registry, means: PocketMeans | undefined): { readonly filter: ItemFilter; readonly count: number } | null {
  if (means === undefined || means === 'axes') return null;
  return { filter: { type: registry.table('items').index(means === 'ropes' ? 'rope' : means) }, count: means === 'ropes' ? HOLD_ROPES : 1 };
}

/** How a party would be through the wall of a hold with what the hall has now: undefined where a sneak has no ropes. */
export function meansFor(way: PocketWay, readers: ReaderSetLike, registry: Registry): PocketMeans | undefined {
  const has = (means: PocketMeans): boolean => {
    const taken = meansTaken(registry, means);
    return taken === null || readers.of<ItemsReader>('13').countAvailable(taken.filter) >= taken.count;
  };
  if (way === 'sneak') return has('ropes') ? 'ropes' : undefined;
  return OPENERS.find(has) ?? 'axes';
}

// ---------- what the captain carries ----------

/** The artifact goblins have had of the hall's the longest, if any is away with them. */
export function artifactAway(records: readonly ArtifactRecord[]): KeptArtifact | undefined {
  return records.filter((r) => r.away !== undefined && ['stolen', 'looted', 'carried_off'].includes(r.away.how))
    .sort((a, b) => (a.away?.tick ?? 0) - (b.away?.tick ?? 0) || (a.name < b.name ? -1 : 1))[0]?.away?.item;
}

/** Whether a good is the thing with a name that a captain has on him. */
export const onCaptain = (g: Pick<PocketGood, 'what' | 'on'>): boolean => g.what === 'artifact' && g.on === 'captain';

/** What a fight left there, with the captain's own thing for the hall's that he carried in it: that one is still written down as away. */
export const theirs = <G extends PocketGood>(before: readonly G[], after: readonly G[]): readonly G[] =>
  after.map((g, k) => { const was = before[k]; return onCaptain(g) && was?.what === 'artifact' ? { ...was, count: g.count } : g; });

/** The goods of a hold with one of the hall's own artifacts in the captain's hands, if the hall has one away: a captain who carries anything with a name carries that. */
export function withOurs<G extends PocketGood>(goods: readonly G[], records: readonly ArtifactRecord[]): readonly G[] {
  const ours = goods.some(onCaptain) ? artifactAway(records) : undefined;
  if (ours === undefined) return goods;
  return goods.map((g) => (onCaptain(g) ? { ...g, good: ours.design.type, material: ours.design.material, quality: ours.quality, art: ours } : g));
}
