/**
 * The record of a raid's fight, made from the order and the hall (`02-systems/27-sorties.md` § The fight): the
 * real fight's and its trials' alike, so that they differ in their seed and in nothing else.
 */

import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { PocketHolder, PocketInput, PocketWork } from '@core/pocket';
import { fightSeed, TRIAL_FIGHTS_HOLD, TRIAL_FIGHTS_MOST, trialSeed, type WorstCase } from '@core/reckoning';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId, Tick } from '@core/types';
import { cagesFor, carries, LAIR_MUSTER_TICKS, placeKind, type HeldGood, type Holders, type SortieOrder, type SortiesReader, type TurnBack } from '@systems/sorties';
import { campFight } from '@systems/sorties/camp';
import { holdFight, withOurs } from '@systems/sorties/hold';
import type { ItemsReader } from '@systems/items/reader';
import { groundFight, hourOfFight } from '@systems/sorties/fight';
import { peopleOf, steadingFight } from '@systems/sorties/steading';
import type { HeadlessGame } from './headless';
import { partyOf } from './pocket';
import type { TrialSource } from './trial-runner';

/** How many of `n` must be down for the party to turn; 0: never. A third of seven is three. */
export function turnBackAt(turnBack: TurnBack, n: number): number {
  switch (turnBack) {
    case 'first': return 1;
    case 'third': return Math.ceil(n / 3);
    case 'half': return Math.ceil(n / 2);
    case 'never': return 0;
  }
}

const sorties = (hall: HeadlessGame): SortiesReader => hall.world.readers.of<SortiesReader>('27');

/** What each hand is along for: the best of the three skills a raid has a use for; none of them, and it only carries. */
function worksOf(hall: HeadlessGame, hands: readonly EntityId[]): { id: EntityId; work: PocketWork }[] {
  const skills = hall.registry.table('skills');
  return hands.flatMap((id) => {
    const level = (work: PocketWork): number => hall.world.entities.get(id, C.Skills)?.level[skills.index(WORK_SKILL[work])] ?? 0;
    const best = (Object.keys(WORK_SKILL) as PocketWork[]).reduce((a, b) => (level(b) > level(a) ? b : a));
    return level(best) === 0 ? [] : [{ id, work: best }];
  });
}

const WORK_SKILL: Readonly<Record<PocketWork, string>> = { medic: 'medicine', miner: 'mining', handler: 'animal_care' };

/** What of a fight's record the place gives: its ground, who stands there and whom they hold, by its kind. */
function groundOf(hall: HeadlessGame, order: SortieOrder, holders: readonly Holders[], goods: readonly HeldGood[], arrive: Tick): Pick<PocketInput, 'ground' | 'holders' | 'morale' | 'captives'> {
  const reader = sorties(hall);
  const { registry } = hall;
  const place = reader.place(order.place) as NonNullable<ReturnType<SortiesReader['place']>>;
  const region = hall.worldMap?.regions[place.region];
  const seed = `${hall.worldMap?.seed ?? hall.world.seed}|${order.place}`;
  const way = order.way === 'sneak' ? 'sneak' : 'storm';
  const kin = reader.held().filter((h) => h.place === order.place && h.due === undefined).map((h) => ({ species: 'dwarf', who: h.id }));
  const { ground } = placeKind(registry, place.kind);
  if (ground === 'camp' || ground === 'hold') {
    return (ground === 'hold' ? holdFight : campFight)({
      kind: place.kind, holders, way, goods, seed, peril: region?.peril ?? 1, wary: place.wary === true,
      kin,
    }, registry);
  }
  const people = peopleOf(place, hall.worldMap);
  if (people !== undefined) return steadingFight({ people, holders, way, seed, wary: place.wary === true, kin }, registry);
  const at = groundFight(place, holders, way, region, seed, registry);
  // § The lair: a beast that has been home for less than a day has not lain down yet.
  const home = reader.seenPlace(order.place)?.home;
  if (home === undefined || home + TICKS_PER_DAY <= arrive) return at;
  return { ...at, holders: at.holders.map((h) => (h.kind === 'beast' ? { ...h, asleep: false } : h)) };
}

/** What of the hall's lies there, as the grudge book has it, but for a thing that a captain there has on him: that is one of the goods. */
function oursAt(hall: HeadlessGame, place: string, goods: PocketInput['goods'] = []): Pick<PocketInput, 'ours'> {
  const ours = sorties(hall).lostAt(place).filter(({ thing }) => thing.kind !== 'artifact' || !goods.some((g) => g.art?.design.name === thing.name)).map(({ key, thing: { kind, type, material, quality, count, name } }) => ({
    key, what: kind, good: type, count, ...(material === undefined ? {} : { material }), ...(quality === undefined ? {} : { quality }), ...(name === undefined ? {} : { name }),
  }));
  return ours.length === 0 ? {} : { ours };
}

const artifactsOf = (hall: HeadlessGame): ReturnType<ItemsReader['artifacts']> => (hall.world.readers.has('13') ? hall.world.readers.of<ItemsReader>('13').artifacts() : []);

/** How often the hall has sent a party to fight at a place, this one counted. */
export function visitOf(hall: HeadlessGame, place: string): number {
  return 1 + sorties(hall).sent().filter((s) => s.order.place === place && s.order.way !== 'scout' && s.left !== undefined).length;
}

/**
 * The real fight of an order, for the party as it stands in the hall now and there on the day of `arrive`. Null for scouts,
 * who fight nobody, and for a place the hall has not heard of. `left`: the fighters who stepped off the map, when
 * they have; before that, those of the squads who can go.
 */
export function sortieRecord(hall: HeadlessGame, order: SortieOrder, arrive: Tick, visit: number, left?: readonly EntityId[], means: PocketInput['means'] = sorties(hall).check(order).means): PocketInput | null {
  const reader = sorties(hall);
  const place = reader.place(order.place);
  if (place === undefined || order.way === 'scout') return null;
  const goes = left ?? reader.check(order).goes;
  const { seed } = hall.world;
  const holders = reader.holders(order.place);
  const goods = withOurs(place.goods, artifactsOf(hall));
  return {
    version: 1,
    seed: fightSeed(seed, order.place, visit),
    ...groundOf(hall, order, holders, goods, arrive),
    startTick: startOf(hall, order, holders, arrive),
    // A squad that was disbanded since the order has nobody in it.
    party: partyOf(hall, order.squads.filter((id) => hall.world.entities.has(id, C.Squad)), order.hands, (id) => goes.includes(id), {
      works: worksOf(hall, order.hands),
      beasts: order.beasts.map((id) => ({ id, carries: carries({ entities: hall.world.entities, registry: hall.registry, tick: hall.tick }, id) })),
    }),
    turnBack: turnBackAt(order.turnBack, goes.length + order.hands.length),
    way: order.way,
    ...(means === undefined ? {} : { means }),
    first: order.first,
    goods,
    // A cage for each live animal the hall knows to be there.
    cages: cagesFor(hall.world.readers, hall.registry, reader.seenPlace(order.place)?.goods).cages,
    ...oursAt(hall, order.place, goods),
  };
}

const startOf = (hall: HeadlessGame, order: SortieOrder, holders: readonly Holders[], arrive: Tick): Tick => arrive - (arrive % TICKS_PER_DAY) + hourOfFight(holders, order.way === 'sneak' ? 'sneak' : 'storm', hall.registry) * TICKS_PER_HOUR;

/** § The lair, *While the beast is out*: the record of a party that has come to a lair and finds its beast at home after all. */
export function recordMet(hall: HeadlessGame, input: PocketInput, order: SortieOrder, arrive: Tick): PocketInput {
  const holders = sorties(hall).holders(order.place);
  return { ...input, ...groundOf(hall, order, holders, [], arrive), startTick: startOf(hall, order, holders, arrive), ...oursAt(hall, order.place, input.goods) };
}

/** What the hall knows of the fight it is sending a party to, for the send screen's trials (§ The reckoning). */
export class SortieTrials implements TrialSource<SortieOrder> {
  private guessed: { readonly key: string; readonly guesses: ReturnType<SortiesReader['guesses']> } | null = null;

  /** `goes`: the fighters who have come to the muster, where the order is given and somebody is missing (§ The muster). */
  constructor(private readonly hall: HeadlessGame, private readonly goes?: readonly EntityId[]) {}

  /** The hall stands still behind the screen; its tick is here for a caller that lets it run. */
  key(order: SortieOrder): string {
    const { place, way, squads, hands, beasts, first, turnBack } = order;
    return JSON.stringify([this.hall.tick, place, way, squads, hands, beasts, first, turnBack]);
  }

  record(order: SortieOrder): PocketInput | null {
    const view = sorties(this.hall).seenPlace(order.place);
    if (view === undefined || view.known === 'rumoured') return null;
    const record = sortieRecord(this.hall, order, this.hall.tick + view.days * TICKS_PER_DAY, visitOf(this.hall, order.place), this.goes);
    if (record === null || record.party.squads.every((s) => s.members.length === 0)) return null;
    // Only the goods and the captives the hall has heard of; who holds the place is each trial's own.
    const goods = withOurs(view.goods ?? [], artifactsOf(this.hall));
    return { ...record, ...groundOf(this.hall, order, [], goods, this.hall.tick), goods };
  }

  patch(order: SortieOrder, k: number): { seed: string; holders: readonly PocketHolder[] } {
    const seed = trialSeed(this.hall.world.seed, order.place, visitOf(this.hall, order.place), k);
    const guesses = this.guesses(order.place);
    const pick = guesses.length < 2 ? 0 : new RngStream(seedFor(seed, 'holders')).int(0, guesses.length - 1);
    const days = sorties(this.hall).seenPlace(order.place)?.days ?? 0;
    return { seed, holders: groundOf(this.hall, order, guesses[pick] ?? [], [], this.hall.tick + LAIR_MUSTER_TICKS + days * TICKS_PER_DAY).holders };
  }

  /** Kept for the trials of one order: they all ask the same. */
  private guesses(place: string): ReturnType<SortiesReader['guesses']> {
    const key = `${this.hall.tick}|${place}`;
    if (this.guessed?.key !== key) this.guessed = { key, guesses: sorties(this.hall).guesses(place) };
    return this.guessed.guesses;
  }

  about(order: SortieOrder): boolean {
    return sorties(this.hall).seenPlace(order.place)?.holders === undefined;
  }

  most(order: SortieOrder): number {
    const kind = sorties(this.hall).seenPlace(order.place)?.kind;
    return kind !== undefined && placeKind(this.hall.registry, kind).ground === 'hold' ? TRIAL_FIGHTS_HOLD : TRIAL_FIGHTS_MOST;
  }

  worst(order: SortieOrder): WorstCase {
    const { goes: all, home, kitWorth } = sorties(this.hall).check(order);
    const goes = this.goes ?? all;
    return { dwarves: goes.length + order.hands.length, beasts: order.beasts.length, marks: kitWorth, stay: home };
  }
}
