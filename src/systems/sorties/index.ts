/**
 * The hall's raids on far places: `02-systems/27-sorties.md`. A player reads "our raid"; the code says
 * *sortie*, and no id of this system holds the word raid, which is 18's.
 *
 * Order 27, last. It has no work of its own each tick: it hears of places when a caravan reaches a
 * depot. The places themselves are found from the world's record, which it reads and never changes;
 * a world without one (a test fixture, a scenario) has none.
 */

import { yearOf } from '@core/calendar';
import { TICKS_PER_DAY } from '@core/constants';
import type { CommandType } from '@core/command-types';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { Civ, Tick } from '@core/types';
import type { LocalMapSpec } from '@systems/embark/spec';
import { sizeBandOf } from '@systems/threats/reader';
import { wayTo, type WorldMap } from '@systems/worldgen';
import { PLACE_KNOWN_GOODS, PLACE_TALK_MIN_STANDING, SCOUT_FRESH_DAYS, SORTIE_DAYS_PER_COST } from './constants';
import { caveBeast, placeHolders, placeStrength, type Holders } from './holders';
import { drawHolds, goodWorth } from './holds';
import { HOME_CAVE, placeKey, placesInReach, settledBy, type PlaceInReach } from './places';
import type { SortieOrder, SortieView } from './order';
import type { PlaceView, SortiesReader } from './reader';
import { checkOrder, choices, orderOf, type SortieHall } from './rules';
import { KNOWINGS, type HeardPlace, type Knowing, type PlaceSource, type Sortie, type SortiesStateV1 } from './state';
import { placeKind } from './tables';

export * from './constants';
export { caveBeast, caveBeasts, foundStrength, placeHolders, placeStrength, placeTier, type HeldPlace, type Holders } from './holders';
export { drawHolds, goodWorth, type HeldGood } from './holds';
export { builtKinds, drawnPlaces, placeKey, placesInReach, settledBy, type Place, type PlaceInReach } from './places';
export * from './order';
export type { PlaceView, SortiesReader } from './reader';
export { carries, drinksFor, mealsFor, tripDays } from './rules';
export type { HeardPlace, Knowing, PlaceSource, Sortie, SortiesStateV1 } from './state';
export { placeHolds, placeKind, placeKinds, type HoldRow, type HoldWhat, type PlaceKindRow } from './tables';

export interface SortiesOptions {
  readonly spec: Pick<LocalMapSpec, 'regionId'> & { readonly peril?: number };
  readonly world?: WorldMap | null;
}

/** The most numerous of a place's holders, and the word for how many they are in all; undefined for none. */
function holderWords(holders: readonly Holders[]): PlaceView['holder'] {
  const most = holders.reduce<Holders | undefined>((best, h) => (best === undefined || h.n > best.n ? h : best), undefined);
  const count = holders.reduce((sum, h) => sum + h.n, 0);
  return most === undefined ? undefined : { species: most.species, size: count === 1 ? 'one' : sizeBandOf(count) };
}

export class SortiesSystem extends BaseSystem<SortiesStateV1> {
  readonly id = '27';
  readonly order = 27;
  override readonly subscribes: readonly EventType[] = ['CaravanAtDepot'];
  override readonly ownsCommands: readonly CommandType[] = ['SendSortie', 'CancelSortie'];

  private readonly map: WorldMap | null;
  private readonly hall: number;
  private readonly peril: number;
  /** By key, in the order they were heard of. */
  private readonly heard = new Map<string, HeardPlace>();
  private sorties: Sortie[] = [];
  private registryRef: Registry | null = null;
  private ctxRef: InitContext | null = null;
  private now: () => Tick = () => 0;
  private reach: readonly PlaceInReach[] | null = null;

  constructor(options: SortiesOptions) {
    super();
    this.map = options.world ?? null;
    this.hall = options.spec.regionId;
    this.peril = options.spec.peril ?? 0;
  }

  override init(ctx: InitContext): void {
    this.registryRef = ctx.registry;
    this.ctxRef = ctx;
    ctx.register.panel({ id: 'sorties', title: 'Our raids', hotkey: 'r' });
    this.now = () => ctx.world.calendar.tick;
    ctx.register.announcement('PlaceLearned', {
      severity: 'note',
      category: 'abroad',
      keyField: 'known',
      stringKey: 'announce.place_learned',
    });
  }

  override tick(): void {
    // Everything here comes of an event.
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CaravanAtDepot') this.tradersTalk(event['civ'] as Civ, ctx);
  }

  // ---------- the order ----------

  /** The raid that is not over. */
  private live(): Sortie | undefined {
    const last = this.sorties[this.sorties.length - 1];
    return last === undefined || last.state === 'home' || last.state === 'lost' || last.state === 'cancelled' ? undefined : last;
  }

  /** What the rules of an order read. */
  private rulesHall(): SortieHall {
    const ctx = this.ctxRef as InitContext;
    const regions = this.map?.regions;
    return {
      entities: ctx.world.entities,
      registry: ctx.registry,
      readers: ctx.readers,
      tick: this.now(),
      peril: this.peril,
      place: (key) => this.heard.get(key),
      mountainous: (region) => ['mountain', 'alpine'].includes(regions?.[region]?.biome ?? ''),
      out: () => this.live()?.order.place,
    };
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'SendSortie') return this.send(orderOf(cmd), ctx);
    if (cmd.type === 'CancelSortie') return this.cancel(cmd['sortieId']);
    return reject('not_found');
  }

  private send(order: SortieOrder | null, ctx: TickContext): CommandResult {
    if (order === null) return reject('bad_setting');
    const check = checkOrder(this.rulesHall(), order);
    const refusal = check.refusals[0];
    if (refusal !== undefined) return reject(refusal.reason);
    this.sorties.push({
      id: this.sorties.length + 1, order, state: 'mustering', ordered: ctx.tick, members: [...check.goes], hands: [...order.hands].sort((a, b) => a - b),
      beasts: [...order.beasts].sort((a, b) => a - b), supplies: { meals: check.supplies.meals.needs, drinks: check.supplies.drinks.needs },
    });
    return OK;
  }

  private cancel(id: unknown): CommandResult {
    const sortie = this.sorties.find((s) => s.id === id);
    if (sortie === undefined) return reject('not_found');
    if (sortie.state !== 'mustering' && sortie.state !== 'leaving') return reject('precondition_failed');
    sortie.state = 'cancelled';
    return OK;
  }

  private sortieView(sortie: Sortie): SortieView {
    const { id, order, state, members, hands, beasts, supplies, ordered, left, due } = sortie;
    return {
      id, order, state, members: [...members], hands: [...hands], beasts: [...beasts], supplies: { ...supplies }, ordered,
      ...(left === undefined ? {} : { left }), ...(due === undefined ? {} : { due }),
    };
  }

  /**
   * § What the hall knows, traders' talk: a people that does not think ill of the hall tells of the
   * nearest place it has not heard of, and when there is none left, more of the nearest rumour.
   */
  private tradersTalk(civ: Civ, ctx: TickContext): void {
    if ((ctx.world.fortress.reputation[civ] ?? 0) < PLACE_TALK_MIN_STANDING) return;
    const other = (place: Pick<HeardPlace, 'kind' | 'region'>): boolean => {
      const region = this.map?.regions[place.region];
      return place.kind !== 'settlement' || region === undefined || settledBy(region) !== civ;
    };
    const fresh = this.inReach().find((p) => !this.heard.has(placeKey(p)) && other(p));
    if (fresh !== undefined) {
      this.learn(fresh, 'rumoured', 'traders', ctx, civ);
      return;
    }
    const rumour = this.nearest().find((p) => p.known === 'rumoured' && other(p));
    if (rumour !== undefined) this.learn(rumour, 'known', 'traders', ctx, civ);
  }

  /** The places the hall may hear of, the nearest first; none without a world. */
  inReach(): readonly PlaceInReach[] {
    if (this.map === null) return [];
    return (this.reach ??= placesInReach(this.map, this.hall, this.registry));
  }

  /**
   * The one way a hall learns of a place, for talk, scouts and a party's return alike: it hears of it,
   * or knows more of it. It never knows less; a second look by scouts makes their report fresh again.
   */
  learn(place: PlaceInReach | HeardPlace, known: Knowing, from: PlaceSource, ctx: TickContext, civ?: Civ): void {
    const key = placeKey(place);
    const before = this.heard.get(key);
    const more = before === undefined || KNOWINGS.indexOf(known) > KNOWINGS.indexOf(before.known);
    if (!more && known !== 'scouted') return;
    const heard = before ?? this.meet(place, known, from, ctx.tick);
    heard.known = known;
    heard.learned = ctx.tick;
    heard.from = from;
    if (civ === undefined) delete heard.civ;
    else heard.civ = civ;
    if (known === 'scouted') heard.scouted = ctx.tick;
    this.heard.set(key, heard);
    ctx.emit({ type: 'PlaceLearned', place: key, kind: heard.kind, known, from, ...(civ === undefined ? {} : { civ }) });
  }

  /** What a place is, written down the day the hall first hears of it. */
  private meet(place: PlaceInReach | HeardPlace, known: Knowing, from: PlaceSource, learned: Tick): HeardPlace {
    const { kind, region, grain, name, travel } = place;
    const world = this.map as WorldMap;
    return {
      kind, region, grain, name, travel,
      ...(kind === HOME_CAVE ? { beast: caveBeast(world, place, this.registry) } : {}),
      goods: drawHolds(world, place, this.registry),
      known, learned, from,
    };
  }

  private get registry(): Registry {
    if (this.registryRef === null) throw new Error('27 sorties: used before init');
    return this.registryRef;
  }

  /** The places heard of, the nearest first and then by region id. */
  private nearest(): readonly HeardPlace[] {
    return Array.from(this.heard.values()).sort((a, b) => a.travel - b.travel || a.region - b.region || (a.kind < b.kind ? -1 : 1));
  }

  /** § Strength: it grows by the calendar's years. */
  private strengthOf(place: HeardPlace, tick: Tick): number {
    return placeStrength(placeKind(this.registry, place.kind).strength, place.grain, yearOf(tick));
  }

  private holdersOf(place: HeardPlace, tick: Tick): readonly Holders[] {
    return placeHolders(place, this.strengthOf(place, tick), this.map?.regions[place.region], this.registry);
  }

  /** § The reckoning, what it knows. The true grain is among the grains that fit, so there is always a guess. */
  private guessesOf(place: HeardPlace): readonly (readonly Holders[])[] {
    const { holder, holders } = this.view(place);
    if (holders !== undefined) return [holders];
    const tick = this.now();
    const out: (readonly Holders[])[] = [];
    for (let grain = 0; grain < 1000; grain += 1) {
      const some = this.holdersOf({ ...place, grain }, tick);
      const told = holderWords(some);
      if (told !== undefined && told.species === holder?.species && told.size === holder.size) out.push(some);
    }
    return out;
  }

  /** § What the hall knows: what a panel may show of a place. */
  private view(place: HeardPlace): PlaceView {
    const { registry } = this;
    const tick = this.now();
    const kind = placeKind(registry, place.kind);
    const days = place.scouted === undefined ? undefined : Math.floor((tick - place.scouted) / TICKS_PER_DAY);
    const fresh = place.known === 'scouted' && days !== undefined && days < SCOUT_FRESH_DAYS;
    const told = place.known !== 'rumoured';
    const holders = told ? this.holdersOf(place, fresh ? (place.scouted as Tick) : tick) : [];
    const holder = holderWords(holders);
    const goods = [...place.goods].sort((a, b) => goodWorth(b, registry) - goodWorth(a, registry));
    return {
      key: placeKey(place),
      kind: place.kind,
      known: place.known,
      glyph: kind.glyph,
      fg: kind.fg,
      region: place.region,
      days: place.travel * SORTIE_DAYS_PER_COST,
      way: wayTo(this.map?.size ?? 1, this.hall, place.region),
      learned: place.learned,
      from: place.from,
      ...(place.civ === undefined ? {} : { civ: place.civ }),
      ...(told ? { name: place.name, goods: place.known === 'scouted' ? goods : goods.slice(0, PLACE_KNOWN_GOODS) } : {}),
      ...(holder === undefined ? {} : { holder }),
      ...(fresh ? { holders } : {}),
      ...(days === undefined ? {} : { scoutedDays: days }),
    };
  }

  override reader(): SortiesReader {
    return {
      seen: () => this.nearest().map((p) => this.view(p)),
      seenPlace: (key) => {
        const place = this.heard.get(key);
        return place === undefined ? undefined : this.view(place);
      },
      places: () => this.nearest(),
      place: (key) => this.heard.get(key),
      strength: (key) => {
        const place = this.heard.get(key);
        return place === undefined ? 0 : this.strengthOf(place, this.now());
      },
      holders: (key) => {
        const place = this.heard.get(key);
        return place === undefined ? [] : this.holdersOf(place, this.now());
      },
      guesses: (key) => {
        const place = this.heard.get(key);
        return place === undefined || place.known === 'rumoured' ? [] : this.guessesOf(place);
      },
      choices: () => choices(this.rulesHall()),
      check: (order) => checkOrder(this.rulesHall(), order),
      current: () => {
        const sortie = this.live();
        return sortie === undefined ? undefined : this.sortieView(sortie);
      },
      sent: () => this.sorties.map((s) => this.sortieView(s)),
      awayAt: () => undefined,
    };
  }

  serialize(): SortiesStateV1 {
    return { stateVersion: 1, ...(this.heard.size === 0 ? {} : { places: Array.from(this.heard.values(), (p) => ({ ...p })) }),
      ...(this.sorties.length === 0 ? {} : { sorties: structuredClone(this.sorties) }) };
  }

  deserialize(state: SortiesStateV1, ctx: InitContext): void {
    if (this.registryRef === null) this.init(ctx);
    this.heard.clear();
    for (const place of state.places ?? []) this.heard.set(placeKey(place), { ...place });
    this.sorties = structuredClone(state.sorties ?? []);
  }
}
