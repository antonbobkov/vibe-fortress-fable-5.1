/**
 * Who may go, what the road takes, and why an order is refused: `02-systems/27-sorties.md` § The order.
 * All of it reads and nothing here changes anything, so a screen asks the very rules the command asks.
 */

import { seasonOf } from '@core/calendar';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ReaderSetLike } from '@core/system';
import type { Civ, EntityId, Tick } from '@core/types';
import type { AnimalsReader } from '@systems/animals/reader';
import type { CombatReader } from '@systems/combat/reader';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items/reader';
import type { MoraleReader } from '@systems/morale/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import { REPUTATION_MIN, SETTLEMENT_REP } from '@systems/trade/constants';
import {
  BEAST_CARRIES,
  CARRY_DWARF,
  COME_IN_TICKS,
  MARCH_DAYS,
  MUSTER_DAYS,
  SCOUTS_MAX,
  SORTIE_DAYS_AT_PLACE,
  SORTIE_DAYS_PER_COST,
  SORTIE_DRINKS_PER_5_DAYS,
  SORTIE_HOME_FLOOR,
  SORTIE_LARDER_KEEP_DAYS,
  SORTIE_MAX_BEASTS,
  SORTIE_MAX_FIRST,
  SORTIE_MAX_HANDS,
  SORTIE_MAX_SQUADS,
  SORTIE_MEAL_DAYS,
  SORTIE_MIN_FIGHTERS,
  SORTIE_REACH,
  SORTIE_WINTER_PERIL,
} from './constants';
import {
  SORTIE_WAYS,
  TURN_BACKS,
  type HandRole,
  type SortieCheck,
  type SortieChoice,
  type SortieConfirmation,
  type SortieOrder,
  type SortieRefusal,
  type StaysWhy,
  type SupplyCount,
} from './order';
import { HOLD, meansFor } from './hold';
import { LAIR } from './places';
import type { HeardPlace } from './state';

/** What the rules read. */
export interface SortieHall {
  readonly entities: EntityStore;
  readonly registry: Registry;
  readonly readers: ReaderSetLike;
  readonly tick: Tick;
  /** The peril of the hall's own region. */
  readonly peril: number;
  place(key: string): HeardPlace | undefined;
  /** Whether a region is mountain or alpine land. */
  mountainous(region: number): boolean;
  /** The trading people whose settlement a place is; undefined for any other place. */
  people(place: HeardPlace): Civ | undefined;
  /** What a people thinks of the hall. */
  standing(civ: Civ): number;
  /** The place a party is mustering for or away to; undefined with none out. */
  out(): string | undefined;
}

export const FOOD = { edible: true } as const;
export const DRINK = { category: 'drink' } as const;

/** Meals for `dwarves` over `days`, on the road or at home (10's own rates). */
export const mealsFor = (dwarves: number, days: number): number => Math.ceil((dwarves * days) / SORTIE_MEAL_DAYS);
export const drinksFor = (dwarves: number, days: number): number => Math.ceil((dwarves * days * SORTIE_DRINKS_PER_5_DAYS) / 5);

/** The days of a trip to a place `travel` off. */
export function tripDays(travel: number): SortieCheck['days'] {
  const out = travel * SORTIE_DAYS_PER_COST;
  return { out, there: SORTIE_DAYS_AT_PLACE, home: out, total: 2 * out + SORTIE_DAYS_AT_PLACE };
}

/** A grown tame animal that carries, at large: its load; 0 for any other. */
export function carries(hall: Pick<SortieHall, 'entities' | 'registry' | 'tick'>, id: EntityId): number {
  const { entities, registry } = hall;
  const creature = entities.get(id, C.Creature);
  const tame = entities.get(id, C.Tame);
  if (creature === undefined || tame === undefined || !entities.has(id, C.Position) || (creature.cagedIn ?? 0) !== 0) return 0;
  if (creature.faction !== 'fortress' || tame.juvenileUntil > hall.tick || entities.get(id, C.Body)?.conscious === false) return 0;
  return BEAST_CARRIES[registry.table<{ id: string }>('creatures').byIndex(creature.species)?.id ?? ''] ?? 0;
}

/** Why a dwarf cannot go; null for one that can. */
export function staysHome(hall: Pick<SortieHall, 'entities' | 'readers'>, id: EntityId): StaysWhy | null {
  const { entities, readers } = hall;
  const creature = entities.get(id, C.Creature);
  if (creature === undefined || !entities.has(id, C.Brain) || !entities.has(id, C.Position)) return 'away';
  if (creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) return 'child';
  if ((creature.cagedIn ?? 0) !== 0) return 'caged';
  if (entities.has(id, C.Patient) || entities.get(id, C.Body)?.conscious === false) return 'hurt';
  if (readers.has('15') && readers.of<MoraleReader>('15').dayOff(id)) return 'mood';
  if (readers.of<DwarvesReader>('10').inspired().some((i) => i.dwarfId === id && i.state === 'working')) return 'idea';
  return null;
}

/** What may be chosen from now. */
export function choices(hall: SortieHall): SortieChoice {
  const { entities, readers, registry } = hall;
  const dwarves = readers.of<DwarvesReader>('10');
  const adults = dwarves.adults();
  const fit = adults.filter((id) => staysHome(hall, id) === null);
  const roles: readonly (readonly [HandRole, string])[] = [['medic', 'medicine'], ['miner', 'mining'], ['handler', 'animal_care']];
  return {
    squads: readers.of<CombatReader>('16').squads().map((s) => {
      const why = s.members.slice().sort((a, b) => a - b).map((id) => ({ id, why: staysHome(hall, id) }));
      return {
        id: s.id,
        name: s.name,
        goes: why.filter((m) => m.why === null).map((m) => m.id),
        stays: why.flatMap((m) => (m.why === null ? [] : [{ id: m.id, why: m.why }])),
      };
    }),
    hands: fit.filter((id) => (entities.get(id, C.Soldier)?.squadId ?? 0) === 0)
      .map((id) => ({ id, as: roles.filter(([, skill]) => dwarves.skill(id, skill) > 0).map(([role]) => role) })),
    scouts: fit,
    beasts: entities.with(C.Tame).flatMap((id) => {
      const load = carries(hall, id);
      const species = registry.table<{ id: string }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.id ?? '';
      return load === 0 ? [] : [{ id, species, carries: load }];
    }),
    adults: adults.length,
  };
}

/** What 08's heralds tell of: a war party of which the hall knows no more than that. */
const OMEN = 'omen';

/**
 * The kind of a party of 18's that is on the map or warned of, by a warning or by the ravens, for which nobody leaves;
 * undefined for none. `lair`: the beast to whose lair they go, which keeps nobody at home while it is here itself.
 */
export function threatNear(readers: ReaderSetLike, tick: Tick, lair?: string): string | undefined {
  if (!readers.has('18')) return undefined;
  const omen = readers.has('08') && readers.of<AnimalsReader>('08').heralded?.(tick) === true;
  return hostileParties(readers).find((p) => lair === undefined || p.beast?.species !== lair)?.purpose ?? readers.of<ThreatsReader>('18').coming()[0]?.kind ?? (omen ? OMEN : undefined);
}

/** Whether a gathering of ravens is all the hall knows of a battle that is coming (08 § Habits, `signal`). */
export const omenOnly = (readers: ReaderSetLike, tick: Tick): boolean => threatNear(readers, tick) === OMEN;

/** The kind of a party of 18's that a raiding party would walk into at the edge of the map: one that is there, or is there within `COME_IN_TICKS`. */
export function foesAtTheEdge(readers: ReaderSetLike, tick: Tick): string | undefined {
  if (!readers.has('18')) return undefined;
  return foesHere(readers) ?? readers.of<ThreatsReader>('18').coming().find((c) => c.arrivalTick - tick < COME_IN_TICKS)?.kind;
}

/** The beast of a lair; undefined for any other place. */
export const lairBeast = (place: Pick<HeardPlace, 'kind' | 'beast'> | undefined): string | undefined => (place !== undefined && place.kind === LAIR ? place.beast : undefined);

const foesHere = (readers: ReaderSetLike): string | undefined => hostileParties(readers)[0]?.purpose;

/** The parties of 18's on the map that keep a raiding party off it; a thief does not, nor an ambush nobody has met. */
export function hostileParties(readers: ReaderSetLike): Party[] {
  const threats = readers.of<ThreatsReader>('18');
  return threats.activeParties().flatMap((id) => {
    const party = threats.party(id);
    if (party === undefined || party.purpose === 'caravan' || party.purpose === 'thief') return [];
    return party.purpose === 'ambush' && party.ambushSprung !== true ? [] : [party];
  });
}

/** Every day of a trip that would fall in winter closes the passes (§ The order, winter). */
function winterCloses(hall: SortieHall, place: HeardPlace, days: number): boolean {
  if (hall.peril >= SORTIE_WINTER_PERIL && !hall.mountainous(place.region)) return false;
  for (let day = 0; day <= days; day += 1) if (seasonOf(hall.tick + day * TICKS_PER_DAY) === 3) return true;
  return false;
}

export const distinct = (ids: readonly EntityId[]): EntityId[] => [...new Set(ids)].sort((a, b) => a - b);

/** All that is said of an order before it is given: its refusals in the order `SendSortie` checks them, and its counts. */
export function checkOrder(hall: SortieHall, order: SortieOrder): SortieCheck {
  const { entities, readers } = hall;
  const items = readers.of<ItemsReader>('13');
  const refusals: SortieRefusal[] = [];
  const place = hall.place(order.place);
  const scouting = order.way === 'scout';
  const adults = readers.of<DwarvesReader>('10').adults();

  const members = scouting ? distinct(order.members) : distinct(order.squads.flatMap((id) => entities.get(id, C.Squad)?.members ?? []));
  const why = members.map((id) => ({ id, why: staysHome(hall, id) }));
  const goes = why.filter((m) => m.why === null).map((m) => m.id);
  const stays = why.flatMap((m) => (m.why === null ? [] : [{ id: m.id, why: m.why }]));
  const hands = distinct(order.hands);
  const people = distinct([...goes, ...hands]);
  const beasts = distinct(order.beasts);

  const known = (order.squads.every((id) => entities.has(id, C.Squad)) && hands.every((id) => staysHome(hall, id) === null && (entities.get(id, C.Soldier)?.squadId ?? 0) === 0)
    && beasts.every((id) => carries(hall, id) > 0) && (!scouting || stays.length === 0));
  if (place === undefined || !known) refusals.push({ reason: 'not_found' });
  if (!wellFormed(order)) refusals.push({ reason: 'bad_setting' });

  const out = hall.out();
  if (out !== undefined) refusals.push({ reason: 'one_out', place: out });
  if (!scouting && place?.known === 'rumoured') refusals.push({ reason: 'not_known' });
  if ((place?.travel ?? 0) > SORTIE_REACH) refusals.push({ reason: 'out_of_reach', n: tripDays(place?.travel ?? 0).out });
  if (goes.length < (scouting ? 1 : SORTIE_MIN_FIGHTERS)) refusals.push({ reason: 'too_few', ids: goes });
  const home = adults.filter((id) => !people.includes(id)).length;
  if (home < SORTIE_HOME_FLOOR) refusals.push({ reason: 'home_floor', n: home });
  const kind = threatNear(readers, hall.tick, lairBeast(place));
  if (kind !== undefined) refusals.push({ reason: 'threat_near', kind });

  const days = tripDays(place?.travel ?? 0);
  if (place !== undefined && winterCloses(hall, place, days.total)) refusals.push({ reason: 'winter_closed' });

  const atHome = readers.of<DwarvesReader>('10').list().length - people.length;
  // `keep`: what those at home eat or drink in `SORTIE_LARDER_KEEP_DAYS`.
  const count = (needs: number, has: number, keep: number): SupplyCount => ({ needs, has, left: Math.floor((Math.max(0, has - needs) * SORTIE_LARDER_KEEP_DAYS) / Math.max(1, keep)) });
  const supplies = {
    meals: count(mealsFor(people.length, days.total), items.countAvailable(FOOD), mealsFor(atHome, SORTIE_LARDER_KEEP_DAYS)),
    drinks: count(drinksFor(people.length, days.total), items.countAvailable(DRINK), drinksFor(atHome, SORTIE_LARDER_KEEP_DAYS)),
  };
  for (const what of ['meals', 'drinks'] as const) {
    if (supplies[what].needs > supplies[what].has) refusals.push({ reason: 'short_supplies', what, needs: supplies[what].needs, n: supplies[what].has });
  }

  const means = place?.kind === HOLD && !scouting && (place.emptyUntil ?? 0) <= hall.tick ? meansFor(order.way === 'sneak' ? 'sneak' : 'storm', readers, hall.registry) : undefined;
  if (means === undefined && place?.kind === HOLD && order.way === 'sneak' && (place.emptyUntil ?? 0) <= hall.tick) refusals.push({ reason: 'no_way_in' });

  const given = (id: string): { readonly id: string; readonly given: boolean } => ({ id, given: order.confirmed.includes(id) });
  // § The order, whom they trade with: scouts only look, and harm nobody.
  // Nor is anybody robbed where all have gone, and all they had with them.
  const bare = place !== undefined && (place.emptyUntil ?? 0) > hall.tick && place.goods.length === 0;
  const robbed = scouting || place === undefined || bare ? undefined : hall.people(place);
  const now = robbed === undefined ? 0 : hall.standing(robbed);
  const confirmations: SortieConfirmation[] = [
    ...(robbed === undefined ? [] : [{ ...given(`robs:${robbed}`), kind: 'robs' as const, civ: robbed, standing: { now, after: Math.max(REPUTATION_MIN, now + SETTLEMENT_REP) } }]),
    ...people.flatMap((dwarfId) => items.carriedItems(dwarfId).filter((itemId) => entities.get(itemId, C.Item)?.art !== undefined)
      .map((itemId) => ({ ...given(`artifact:${itemId}`), kind: 'artifact' as const, itemId, dwarfId }))),
  ];
  if (confirmations.some((c) => !c.given)) refusals.push({ reason: 'unconfirmed' });

  return {
    refusals, confirmations, goes, stays, home, days,
    // They gather and walk to the edge of the map first (§ The muster).
    due: hall.tick + (MUSTER_DAYS + MARCH_DAYS + days.total) * TICKS_PER_DAY,
    supplies,
    ...(means === undefined ? {} : { means }),
    room: people.length * CARRY_DWARF + beasts.reduce((sum, id) => sum + carries(hall, id), 0),
    kitWorth: people.reduce((sum, id) => sum + items.carriedItems(id).reduce((all, item) => all + items.value(item), 0), 0),
  };
}

function wellFormed(order: SortieOrder): boolean {
  if (order.first.length > SORTIE_MAX_FIRST) return false;
  if (order.way === 'scout') {
    return order.members.length >= 1 && order.members.length <= SCOUTS_MAX && order.squads.length === 0 && order.hands.length === 0 && order.beasts.length === 0;
  }
  return order.members.length === 0 && order.squads.length >= 1 && order.squads.length <= SORTIE_MAX_SQUADS
    && order.hands.length <= SORTIE_MAX_HANDS && order.beasts.length <= SORTIE_MAX_BEASTS;
}

/** The order of a `SendSortie` command, or null for one whose fields are not what they should be. A missing list is an empty one. */
export function orderOf(cmd: Readonly<Record<string, unknown>>): SortieOrder | null {
  const list = <T>(key: string, is: (v: unknown) => v is T): T[] | null => {
    const value = cmd[key] ?? [];
    return Array.isArray(value) && value.every(is) ? [...(value as T[])] : null;
  };
  const isId = (v: unknown): v is EntityId => typeof v === 'number' && Number.isInteger(v) && v > 0;
  const isText = (v: unknown): v is string => typeof v === 'string';
  const [squads, members, hands, beasts] = [list('squads', isId), list('members', isId), list('hands', isId), list('beasts', isId)];
  const [first, confirmed] = [list('first', isText), list('confirmed', isText)];
  const place = cmd['place'];
  const way = SORTIE_WAYS.find((w) => w === cmd['way']);
  const turnBack = TURN_BACKS.find((t) => t === (cmd['turnBack'] ?? 'third'));
  if (typeof place !== 'string' || way === undefined || turnBack === undefined) return null;
  if (squads === null || members === null || hands === null || beasts === null || first === null || confirmed === null) return null;
  return { place, way, squads, members, hands, beasts, first, turnBack, confirmed };
}
