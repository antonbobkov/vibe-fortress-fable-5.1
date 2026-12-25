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
import type { PlaceView, SortiesReader } from './reader';
import { KNOWINGS, type HeardPlace, type Knowing, type PlaceSource, type SortiesStateV1 } from './state';
import { placeKind } from './tables';

export * from './constants';
export { caveBeast, caveBeasts, foundStrength, placeHolders, placeStrength, placeTier, type HeldPlace, type Holders } from './holders';
export { drawHolds, goodWorth, type HeldGood } from './holds';
export { builtKinds, drawnPlaces, placeKey, placesInReach, settledBy, type Place, type PlaceInReach } from './places';
export type { PlaceView, SortiesReader } from './reader';
export type { HeardPlace, Knowing, PlaceSource, SortiesStateV1 } from './state';
export { placeHolds, placeKind, placeKinds, type HoldRow, type HoldWhat, type PlaceKindRow } from './tables';

export interface SortiesOptions {
  readonly spec: Pick<LocalMapSpec, 'regionId'>;
  readonly world?: WorldMap | null;
}

export class SortiesSystem extends BaseSystem<SortiesStateV1> {
  readonly id = '27';
  readonly order = 27;
  override readonly subscribes: readonly EventType[] = ['CaravanAtDepot'];

  private readonly map: WorldMap | null;
  private readonly hall: number;
  /** By key, in the order they were heard of. */
  private readonly heard = new Map<string, HeardPlace>();
  private registryRef: Registry | null = null;
  private now: () => Tick = () => 0;
  private reach: readonly PlaceInReach[] | null = null;

  constructor(options: SortiesOptions) {
    super();
    this.map = options.world ?? null;
    this.hall = options.spec.regionId;
  }

  override init(ctx: InitContext): void {
    this.registryRef = ctx.registry;
    ctx.register.panel({ id: 'sorties', title: 'Our raids', hotkey: 'r' });
    this.now = () => ctx.world.calendar.tick;
    ctx.register.announcement('PlaceLearned', {
      severity: 'note',
      category: 'abroad',
      keyField: 'known',
      stringKey: 'announce.place_learned',
      oneOf: { field: 'known', values: KNOWINGS },
    });
  }

  override tick(): void {
    // Everything here comes of an event.
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CaravanAtDepot') this.tradersTalk(event['civ'] as Civ, ctx);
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

  /** § What the hall knows: what a panel may show of a place. */
  private view(place: HeardPlace): PlaceView {
    const { registry } = this;
    const tick = this.now();
    const kind = placeKind(registry, place.kind);
    const days = place.scouted === undefined ? undefined : Math.floor((tick - place.scouted) / TICKS_PER_DAY);
    const fresh = place.known === 'scouted' && days !== undefined && days < SCOUT_FRESH_DAYS;
    const told = place.known !== 'rumoured';
    const holders = told ? this.holdersOf(place, fresh ? (place.scouted as Tick) : tick) : [];
    const most = holders.reduce<Holders | undefined>((best, h) => (best === undefined || h.n > best.n ? h : best), undefined);
    const count = holders.reduce((sum, h) => sum + h.n, 0);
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
      ...(most === undefined ? {} : { holder: { species: most.species, size: count === 1 ? 'one' : sizeBandOf(count) } }),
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
    };
  }

  serialize(): SortiesStateV1 {
    return { stateVersion: 1, ...(this.heard.size === 0 ? {} : { places: Array.from(this.heard.values(), (p) => ({ ...p })) }) };
  }

  deserialize(state: SortiesStateV1, ctx: InitContext): void {
    if (this.registryRef === null) this.init(ctx);
    this.heard.clear();
    for (const place of state.places ?? []) this.heard.set(placeKey(place), { ...place });
  }
}
