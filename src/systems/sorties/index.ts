/**
 * The hall's raids on far places: `02-systems/27-sorties.md`. A player reads "our raid"; the code says
 * *sortie*, and no id of this system holds the word raid, which is 18's.
 *
 * Order 27, last. It hears of places when a caravan reaches a depot, and each tick it moves the one raid
 * that is not over along its road (`road.ts`); with none out it does nothing. The places themselves are found from the world's record, which it reads and never changes;
 * a world without one (a test fixture, a scenario) has none.
 */

import { seasonOf, yearOf } from '@core/calendar';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { CommandType } from '@core/command-types';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import { serializeValue } from '@core/serialize';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import { C, type Party } from '@core/components';
import type { RngStream } from '@core/rng';
import type { Civ, Edge, EntityId, Tick } from '@core/types';
import type { LocalMapSpec } from '@systems/embark/spec';
import type { ArtifactRecord } from '@systems/items/artifact-list';
import type { ItemsReader } from '@systems/items/reader';
import { sizeBandOf } from '@systems/threats/reader';
import { wayTo, type WorldMap } from '@systems/worldgen';
import { EMPTY_FOR_GOOD, LAIR_HOME_DAYS, LAIR_MUSTER_TICKS, NEAR_TRAVEL, NEWS_ARMED, NEWS_LAIR_YEAR, NEWS_NEAR_TRAVEL, NEWS_YEAR, PLACE_KNOWN_GOODS, PLACE_TALK_MIN_STANDING, PLACE_WAVE_BUILT, SCOUT_FRESH_DAYS, SORTIE_DAYS_PER_COST, SORTIE_REACH, TALES_KEPT, TALES_PINNED_MOST } from './constants';
import { GrudgeBook, type GrudgeNews } from './grudge';
import { caveBeast, placeHolders, placeStrength, withoutFallen, type Holders } from './holders';
import { Captivity, lostAt } from './held';
import { drawHolds, goodWorth, type HeldGood } from './holds';
import { artifactAway, onCaptain, withOurs } from './hold';
import { goodAnswers, hallLacks } from './lacks';
import { RESTLESS } from './fight';
import { HOME_CAVE, LAIR, OLD_HALL, placeKey, placesInReach, SETTLEMENT, settledBy, type PlaceInReach } from './places';
import type { AwayView, SortieOrder, SortieView } from './order';
import type { SortiePort } from './port';
import type { PlaceView, SortiesReader } from './reader';
import { endOfFilm, packed, unpacked } from './record';
import { Road } from './road';
import { checkOrder, choices, distinct, orderOf, tripDays, type SortieHall } from './rules';
import { KNOWINGS, type HeardPlace, type Knowing, type PlaceSource, type Sortie, type SortiesStateV1 } from './state';
import { placeKind } from './tables';
import { oldStory, type OldStory } from './old-story';
import { peopleOf } from './steading';
import { writeEmptyTale, writeTale, type TaleFacts } from './tale';

export * from './constants';
export { caveBeast, caveBeasts, foundStrength, placeHolders, placeStrength, placeTier, type HeldPlace, type Holders } from './holders';
export { lostAt } from './held';
export { byDearness, type LostThing } from './grudge-things';
export { lostKey, type GrudgeEnd, type GrudgeLine, type GrudgeNews, type GrudgeView, type LostDwarf } from './grudge';
export { goodAnswers, materialAnswers } from './lacks';
export { cagesFor, comesOnARope } from './loot';
export { SETTLEMENT } from './steading';
export { drawHolds, goodWorth, type HeldGood, type SortOfGood } from './holds';
export { builtKinds, drawnPlaces, placeKey, placesInReach, settledBy, type Place, type PlaceInReach } from './places';
export * from './order';
export type { Departure, Fight, SortiePort } from './port';
export type { PlaceView, SortiesReader } from './reader';
export { endOfFilm, packed, unpacked, type PackedInput } from './record';
export { carries, drinksFor, mealsFor, omenOnly, tripDays } from './rules';
export type { CancelWhy, HeardPlace, HeldDwarf, Knowing, PlaceSource, Sortie, SortiesStateV1 } from './state';
export { heaped, oursWords, takingWords, writeTale, type TaleFacts, type TaleLine } from './tale';
export { grudgeKinds, placeHolds, placeKind, placeKinds, type GrudgeKind, type HoldRow, type HoldWhat, type PlaceKindRow } from './tables';

export interface SortiesOptions {
  readonly spec: Pick<LocalMapSpec, 'regionId' | 'seaEdges'> & { readonly peril?: number };
  readonly world?: WorldMap | null;
}

/** The most numerous of a place's holders, and the word for how many they are in all; undefined for none. */
function holderWords(holders: readonly Holders[]): PlaceView['holder'] {
  const most = holders.reduce<Holders | undefined>((best, h) => (best === undefined || h.n > best.n ? h : best), undefined);
  const count = holders.reduce((sum, h) => sum + h.n, 0);
  return most === undefined ? undefined : { species: most.species, size: count === 1 ? 'one' : sizeBandOf(count) };
}

/** Who a goblin camp's wand is of. */
const HEXER = 'gloam_hexer';
/** Where a good is that somebody of the place has on him or is. */
const WORN: readonly HeldGood['on'][] = ['holder', 'captain', 'beast'];
/** What is there only with those who hold the place: what they have on them, and what their beasts give. */
const withHolders = (g: HeldGood): boolean => WORN.includes(g.on) || g.what === 'products' || g.what === 'trophy';

/** When somebody may hold a place again that the hall has emptied. */
function backIn(until: Tick, now: Tick): NonNullable<PlaceView['empty']> {
  if (until - now > EMPTY_FOR_GOOD * TICKS_PER_YEAR / 2) return {};
  const same = yearOf(until) === yearOf(now);
  return { season: seasonOf(until), ...(same ? {} : { year: yearOf(until) }), ...(same && seasonOf(until) === seasonOf(now) ? { now: true as const } : {}) };
}

export class SortiesSystem extends BaseSystem<SortiesStateV1> {
  readonly id = '27';
  readonly order = 27;
  override readonly subscribes: readonly EventType[] = ['CaravanAtDepot', 'CreatureDied', 'RaidEnded', 'ArtifactGained', 'DayPassed', 'BeastLeft'];
  override readonly ownsCommands: readonly CommandType[] = ['SendSortie', 'CancelSortie', 'PayRansom', 'KeepTale', 'AnswerMuster', 'CallInSortie'];

  private readonly map: WorldMap | null;
  private readonly hall: number;
  private readonly peril: number;
  private readonly seaEdges: readonly Edge[];
  /** The app's: how a fight is fought (`port.ts`). Without it every place is found empty. */
  port: SortiePort | null = null;
  private readonly road: Road;
  private readonly captivity: Captivity;
  private rngRef: RngStream | null = null;
  /** By key, in the order they were heard of. */
  private readonly heard = new Map<string, HeardPlace>();
  private sorties: Sortie[] = [];
  private registryRef: Registry | null = null;
  private ctxRef: InitContext | null = null;
  private now: () => Tick = () => 0;
  private reach: readonly PlaceInReach[] | null = null;
  /** What lies in a place in reach, drawn once: it follows from the world and the place alone. Not saved. */
  private readonly holds = new WeakMap<PlaceInReach, readonly HeldGood[]>();
  private waveBuilt = PLACE_WAVE_BUILT;
  private readonly book = new GrudgeBook({
    nearest: (kinds, tick) => {
      const place = this.inReach().find((p) => kinds.includes(p.kind) && !this.road.emptied(this.live(), placeKey(p), tick) && this.holdersOf(this.heard.get(placeKey(p)) ?? { ...p, goods: [], known: 'rumoured', learned: 0, from: 'loss' }, tick).length > 0);
      return place === undefined ? undefined : placeKey(place);
    },
    lair: (species) => {
      const lair = this.lairOf(species);
      return lair === undefined ? undefined : placeKey(lair);
    },
    sought: (key) => this.live()?.input?.ours?.some((o) => o.key === key) === true,
    learn: (key, ctx) => {
      const place = this.heard.get(key) ?? this.inReach().find((p) => placeKey(p) === key);
      if (place !== undefined) this.learn(place, 'known', 'loss', ctx);
    },
  }, () => this.registry);

  constructor(options: SortiesOptions) {
    super();
    this.map = options.world ?? null;
    this.hall = options.spec.regionId;
    this.peril = options.spec.peril ?? 0;
    this.seaEdges = options.spec.seaEdges ?? [];
    const own = (): SortiesSystem => this;
    this.captivity = new Captivity({
      book: this.book,
      place: (key) => this.heard.get(key) as HeardPlace,
      get rng() { return own().rngRef as RngStream; },
      sought: (id) => this.live()?.input?.captives?.some((c) => c.who === id) === true,
      gateFrom: (place, gate, ctx) => this.road.arrival({ order: { place }, ...(gate === undefined ? {} : { gate }) }, ctx),
      spend: (good, material, count, from, ctx) => this.road.load({ type: ctx.registry.table('items').index(good), materialId: ctx.registry.table('materials').index(material) }, count, from, ctx),
    });
    this.road = new Road({
      captivity: this.captivity,
      place: (key) => this.heard.get(key) as HeardPlace,
      holders: (place, tick) => this.holdersOf(place, tick),
      people: (place) => peopleOf(place, this.map),
      way: (place) => wayTo(this.map?.size ?? 1, this.hall, place.region),
      seaEdges: this.seaEdges,
      isOut: (place, tick) => this.isOut(place, tick),
      get port() { return own().port; },
      scouted: (place, ctx) => this.learn(place, 'scouted', 'scouts', ctx),
      get rng() { return own().rngRef as RngStream; },
      book: this.book,
      tell: (s, ctx) => this.tell(s, ctx),
    });
  }

  /** The kinds of place built, for a test or a picture of a wave to come: a game has `PLACE_WAVE_BUILT`. */
  get wave(): number { return this.waveBuilt; }
  set wave(wave: number) {
    this.waveBuilt = wave;
    this.reach = null;
  }

  override init(ctx: InitContext): void {
    this.registryRef = ctx.registry;
    this.ctxRef = ctx;
    this.rngRef = ctx.rng;
    ctx.register.panel({ id: 'sorties', title: 'Our raids', hotkey: 'r' });
    this.now = () => ctx.world.calendar.tick;
    ctx.world.services.losses = {
      carriedOff: (itemId, partyId, on) => this.book.carriedOff(itemId, partyId, on),
      ledOff: (animalId, partyId, on) => this.book.ledOff(animalId, partyId, on),
    };
    ctx.register.announcement('PlaceLearned', {
      severity: 'note',
      category: 'abroad',
      keyField: 'known',
      stringKey: 'announce.place_learned',
      oneOf: { field: 'known', values: KNOWINGS },
    });
    ctx.register.announcement('GrudgeWritten', { severity: 'note', category: 'abroad', stringKey: 'announce.grudge.written' });
    ctx.register.announcement('GrudgeStruck', { severity: 'alert', category: 'abroad', keyField: 'how', stringKey: 'announce.grudge' });
    const line = (type: EventType, severity: 'note' | 'alert', stringKey: string, more: { readonly keyField?: string; readonly oneOf?: { readonly field: string; readonly values: readonly string[] } } = {}): void =>
      ctx.register.announcement(type, { severity, category: 'abroad', stringKey: `announce.sortie.${stringKey}`, ...more });
    line('SortieMustering', 'note', 'mustering', { oneOf: { field: 'way', values: ['storm', 'sneak'] } });
    line('SortieCancelled', 'note', 'cancelled', { keyField: 'why' });
    line('SortieShort', 'alert', 'short');
    line('SortieLeft', 'note', 'left', { keyField: 'way' });
    line('SortieRunner', 'alert', 'runner', { keyField: 'outcome' });
    line('SortieWaiting', 'note', 'waiting');
    // What the scouts saw is `PlaceLearned`'s to tell.
    line('SortieReturned', 'alert', 'home', { keyField: 'outcome', oneOf: { field: 'outcome', values: ['won', 'dead_lie', 'slipped_out', 'turned_back', 'empty'] } });
    line('SortieOverdue', 'alert', 'overdue');
    line('SortieLost', 'alert', 'lost');
    line('StrayCameHome', 'note', 'stray');
    line('CaptiveHeld', 'alert', 'held');
    line('RansomAsked', 'alert', 'ransom_asked');
    line('RansomPaid', 'note', 'ransom_paid');
    line('CaptiveReturned', 'alert', 'captive_back', { keyField: 'how' });
    line('StrangerFreed', 'note', 'stranger', { keyField: 'how' });
  }

  override tick(ctx: TickContext): void {
    const sortie = this.live();
    if (sortie !== undefined) this.road.tick(sortie, ctx);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CaravanAtDepot') this.tradersTalk(event['civ'] as Civ, ctx);
    else if (event.type === 'CreatureDied') this.book.death(event, ctx);
    else if (event.type === 'RaidEnded') this.book.gone(event['partyId'] as EntityId, ctx);
    else if (event.type === 'ArtifactGained' && event['how'] === 'regained') this.book.regained(String(event['name']), ctx);
    else if (event.type === 'BeastLeft') this.tracks(String(event['species']), event, ctx);
    else if (event.type === 'DayPassed') {
      this.captivity.day(ctx);
      this.book.day(ctx);
      this.remember(ctx);
    }
  }

  /** § What the hall knows, tracks: a great beast that was here has left a way that can be followed, alive or dead. A lair whose beast lies dead stands open, and so does that of one the sun caught. */
  private tracks(species: string, event: GameEvent, ctx: TickContext): void {
    const lair = this.lairOf(species);
    if (lair !== undefined) {
      const key = placeKey(lair);
      const slain = event['outcome'] === 'slain' || event['outcome'] === 'dawn';
      this.learn(this.heard.get(key) ?? lair, 'known', 'tracks', ctx);
      const heard = this.heard.get(key) as HeardPlace;
      if (slain) {
        heard.emptyUntil = ctx.tick + EMPTY_FOR_GOOD * TICKS_PER_YEAR;
        delete heard.backAt;
      } else {
        delete heard.emptyUntil;
        heard.backAt = ctx.tick + LAIR_HOME_DAYS * TICKS_PER_DAY;
      }
    }
    // It is gone when its party is: 18 ends no raid of a beast.
    this.book.gone(event['partyId'] as EntityId, ctx);
  }

  /** § Strength: the people of a hold are back when its years are over, and have brought things of their own. */
  private comeBack(ctx: TickContext): void {
    if (this.map === null) return;
    // In the order they were heard of, which is the map's own.
    for (const place of Array.from(this.heard.values())) {
      // § The settlement: its folk have carried off what was left, and come back with a new store, on their guard.
      const folk = peopleOf(place, this.map) !== undefined;
      if (folk && place.emptyUntil !== undefined && place.emptyUntil > ctx.tick) place.goods = [];
      if ((place.taken === undefined && !folk) || place.emptyUntil === undefined || place.emptyUntil > ctx.tick) continue;
      if (folk) place.wary = true;
      delete place.emptyUntil;
      // What those before them wore and gave went with them, but for the captain's thing with a name: whoever is captain now has it.
      const lies = place.goods.filter((g) => onCaptain(g) || !withHolders(g));
      place.goods = [...lies, ...drawHolds(this.map, place, this.registry, place.taken).filter((g) => !(onCaptain(g) && lies.some(onCaptain)))];
    }
  }

  /** § What the hall knows, the player's own: the Legends say where a hall of an earlier game lies, one a day. */
  private remember(ctx: TickContext): void {
    this.comeBack(ctx);
    const own = this.inReach().find((p) => p.ended !== undefined && !this.heard.has(placeKey(p)));
    if (own !== undefined) this.learn(own, 'known', 'ruin', ctx);
  }

  /**
   * § The grudge book, Striking a line: the one call for a raid that is home. `news` says which of the things that
   * lay in the place came home (`reader().lostAt` names them) and whether those who held it fell; the things are laid
   * down at `news.at`, the lines struck, and the hall told. The entities laid down.
   */
  settleGrudges(place: string, news: GrudgeNews, ctx: TickContext): EntityId[] {
    return this.book.settle(place, news, ctx);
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
      people: (place) => peopleOf(place, this.map),
      standing: (civ) => ctx.world.fortress.reputation[civ] ?? 0,
      out: () => this.live()?.order.place,
    };
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'SendSortie') return this.send(orderOf(cmd), ctx);
    if (cmd.type === 'CancelSortie') return this.cancel(cmd['sortieId'], ctx);
    if (cmd.type === 'PayRansom') {
      const why = this.captivity.pay(Number(cmd['dwarfId']), ctx);
      return why === null ? OK : reject(why);
    }
    if (cmd.type === 'AnswerMuster') {
      const sortie = this.sorties.find((s) => s.id === cmd['sortieId']);
      const without = Array.isArray(cmd['without']) ? cmd['without'].map(Number) : [];
      const why = sortie === undefined ? 'not_found' : this.road.answer(sortie, cmd['answer'], without, ctx);
      return why === null ? OK : reject(why);
    }
    if (cmd.type === 'CallInSortie') {
      const sortie = this.sorties.find((s) => s.id === cmd['sortieId']);
      const why = sortie === undefined ? 'not_found' : this.road.callIn(sortie, ctx);
      return why === null ? OK : reject(why);
    }
    if (cmd.type === 'KeepTale') return this.keepTale(cmd['sortieId'], cmd['on'], ctx);
    return reject('not_found');
  }

  private send(order: SortieOrder | null, ctx: TickContext): CommandResult {
    if (order === null) return reject('bad_setting');
    const check = checkOrder(this.rulesHall(), order);
    const refusal = check.refusals[0];
    if (refusal !== undefined) return reject(refusal.reason);
    const sortie: Sortie = {
      id: this.sorties.length + 1, order, state: 'mustering', ordered: ctx.tick, since: ctx.tick, members: [...check.goes], hands: distinct(order.hands),
      beasts: distinct(order.beasts), supplies: { meals: check.supplies.meals.needs, drinks: check.supplies.drinks.needs },
    };
    this.sorties.push(sortie);
    this.road.muster(sortie, ctx);
    return OK;
  }

  private cancel(id: unknown, ctx: TickContext): CommandResult {
    const sortie = this.sorties.find((s) => s.id === id);
    if (sortie === undefined) return reject('not_found');
    if (sortie.state !== 'mustering' && sortie.state !== 'leaving') return reject('precondition_failed');
    this.road.cancel(sortie, 'player', ctx);
    return OK;
  }

  // ---------- the tale ----------

  /** § The tale: written as the hall hears of it. The fight is put by for as long as it may be watched, packed; its end is in the tale. */
  private tell(s: Sortie, ctx: TickContext): void {
    if (s.order.way === 'scout') return;
    const { input, result } = s;
    const place = this.heard.get(s.order.place) as HeardPlace;
    const species = (id: EntityId): string => {
      const own = input?.party.rows.find((r) => r.id === id)?.components[C.Creature.name] as { species?: string } | undefined;
      return own?.species ?? ctx.registry.table<{ id: string }>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? '';
    };
    const story = this.storyOf(place);
    const owed = this.book.unavenged(s.order.place).map((d) => d.name).filter((n) => n !== '');
    const facts: TaleFacts = {
      ...(story === undefined ? {} : { story }), place: place.name, days: tripDays(place.travel).out, way: wayTo(this.map?.size ?? 1, this.hall, place.region), left: s.left ?? ctx.tick, went: s.members.length + s.hands.length,
      beasts: s.beasts.map(species), lost: s.told?.outcome === 'lost', ...(s.called === true ? { called: true } : {}), ...(owed.length === 0 ? {} : { owed }), nth: this.sorties.filter((other) => other.tale !== undefined).length, seed: ctx.world.seed,
      name: (id) => ctx.world.entities.get(id, C.Creature)?.name ?? '',
    };
    s.tale = input === undefined || result === undefined ? writeEmptyTale(facts, ctx.registry) : writeTale(input, result, facts, ctx.registry);
    if (input !== undefined && result !== undefined) {
      s.fought = input.startTick;
      s.fight = { record: packed(input), digest: result.digest, ...(s.film === undefined ? {} : { film: { film: s.film, end: endOfFilm(result) } }) };
    }
    delete s.input;
    delete s.result;
    delete s.film;
    for (const old of this.sorties.filter((other) => other.fight !== undefined && other.pinned !== true).slice(0, -TALES_KEPT)) delete old.fight;
  }

  /** § The old hall, its story; undefined for any other place. */
  private storyOf(place: HeardPlace): OldStory | undefined {
    if (place.kind !== OLD_HALL || this.map === null) return undefined;
    const dead = placeHolders({ kind: place.kind, grain: place.grain }, 1, this.map.regions[place.region], this.registry)[0]?.species === RESTLESS;
    return oldStory(this.map.seed, { name: place.name, region: place.region, dead, ...(place.ended === undefined ? {} : { ended: place.ended }) }, this.registry);
  }

  /** Pin a tale, so that its fight is not forgotten when twelve more have been told; or let it go. */
  private keepTale(id: unknown, on: unknown, ctx: TickContext): CommandResult {
    const sortie = this.sorties.find((s) => s.id === id);
    if (sortie?.tale === undefined) return reject('not_found');
    if (typeof on !== 'boolean') return reject('bad_setting');
    if (on && sortie.fight === undefined) return reject('precondition_failed');
    if (on && sortie.pinned !== true && this.sorties.filter((s) => s.pinned === true).length >= TALES_PINNED_MOST) return reject('tale_limit');
    if (on) sortie.pinned = true;
    else delete sortie.pinned;
    ctx.emit({ type: 'TaleKept', sortieId: sortie.id, on });
    return OK;
  }

  private sortieView(sortie: Sortie): SortieView {
    const { id, order, state, members, hands, beasts, supplies, ordered, left, due, overdue, runner, told, tale, stayed } = sortie;
    const muster = this.ctxRef === null ? undefined : this.road.atMuster(sortie, { world: this.ctxRef.world, readers: this.ctxRef.readers, registry: this.registry, tick: this.now() });
    return {
      id, order, state, members: [...members], hands: [...hands], beasts: [...beasts], supplies: { ...supplies }, ordered,
      ...(muster === undefined ? {} : { muster }), ...(stayed === undefined ? {} : { stayed: [...stayed] }),
      ...(left === undefined ? {} : { left }), ...(due === undefined ? {} : { due }), ...(overdue === undefined ? {} : { overdue }),
      ...(runner === undefined ? {} : { runner: structuredClone(runner) }), ...(told === undefined ? {} : { told: structuredClone(told) }),
      ...(tale === undefined ? {} : { tale: { lines: tale.map((l) => ({ ...l })), ...(sortie.fought === undefined ? {} : { fought: sortie.fought }), watch: sortie.fight !== undefined, pinned: sortie.pinned === true } }),
    };
  }

  /**
   * § What the hall knows, traders' talk: a people that does not think ill of the hall tells of two places:
   * one that holds what the hall never has to sell, a near one before any other, and the nearest the hall has not heard of,
   * or when there is none left, more of the nearest rumour.
   */
  private tradersTalk(civ: Civ, ctx: TickContext): void {
    if ((ctx.world.fortress.reputation[civ] ?? 0) < PLACE_TALK_MIN_STANDING || !this.canGo(ctx)) return;
    const other = (place: Pick<HeardPlace, 'kind' | 'region'>): boolean => {
      const region = this.map?.regions[place.region];
      return place.kind !== SETTLEMENT || region === undefined || settledBy(region) !== civ;
    };
    const fresh = this.inReach().filter((p) => !this.heard.has(placeKey(p)) && other(p));
    const rumours = this.nearest().filter((p) => p.known === 'rumoured' && other(p));
    const lying = (p: PlaceInReach | HeardPlace): readonly HeldGood[] => {
      if ('goods' in p) return p.goods;
      let goods = this.holds.get(p);
      if (goods === undefined) this.holds.set(p, goods = drawHolds(this.map as WorldMap, p, this.registry));
      return goods;
    };
    const news = [...fresh, ...rumours].sort((a, b) => a.travel - b.travel);
    const holds = (lack: string, goods: readonly HeldGood[]): boolean => goods.some((g) => goodAnswers(lack, g, this.registry));
    // § The first cave: the first raid a hall can make, before anything farther off, whatever lies there.
    const first = fresh.find((p) => p.first === true);
    // What the hall does not know where to go for.
    const told = this.nearest().flatMap((p) => this.view(p).goods ?? []);
    const wanted = this.lacks().filter((lack) => !holds(lack, told));
    const lackAt = (most: number): readonly [PlaceInReach | HeardPlace, string] | undefined => {
      for (const lack of wanted) {
        const has = news.find((place) => place.travel <= most && holds(lack, lying(place)));
        if (has !== undefined) return [has, lack];
      }
      return undefined;
    };
    const lacked = first === undefined ? lackAt(NEWS_NEAR_TRAVEL) ?? lackAt(SORTIE_REACH) : undefined;
    const sought = first ?? lacked?.[0];
    if (first !== undefined) this.learn(first, 'known', 'traders', ctx, civ, this.lacks().find((lack) => holds(lack, lying(first))));
    else if (lacked !== undefined) this.learn(lacked[0], 'known', 'traders', ctx, civ, lacked[1]);
    // And of the nearest place the hall has not heard of. Of a great beast's lair they talk last at first, when they have nothing else to say.
    const lairsLast = yearOf(ctx.tick) < NEWS_LAIR_YEAR && !Array.from(this.heard.values()).some((p) => p.from === 'tracks');
    const next = fresh.filter((p) => p !== sought).sort((a, b) => (lairsLast ? Number(a.kind === LAIR) - Number(b.kind === LAIR) : 0) || a.travel - b.travel || a.region - b.region)[0];
    // The first there ever is is known by its name: enough is told to go there.
    if (next !== undefined) this.learn(next, this.heard.size === 0 ? 'known' : 'rumoured', 'traders', ctx, civ);
    else {
      const rumour = rumours.find((p) => p !== sought);
      if (rumour !== undefined) this.learn(rumour, 'known', 'traders', ctx, civ);
    }
  }

  /** § What the hall knows, *Who can go*: a hall with nobody to send is told of nowhere to go, in its first year (play-test 62). */
  private canGo(ctx: TickContext): boolean {
    if (yearOf(ctx.tick) >= NEWS_YEAR) return true;
    const { entities } = ctx.world;
    return entities.with(C.Soldier, C.Equipment).filter((id) => (entities.get(id, C.Equipment)?.weapon ?? 0) !== 0).length >= NEWS_ARMED;
  }

  /** § What the hall lacks. */
  private lacks(): readonly string[] {
    const readers = this.ctxRef?.readers;
    return readers === undefined ? [] : hallLacks(readers, this.registry, this.map?.regions[this.hall]?.geology);
  }

  private lairOf(species: string): PlaceInReach | undefined {
    return this.inReach().find((p) => p.kind === LAIR && p.beast === species);
  }

  /** The places the hall may hear of, the nearest first; none without a world. */
  inReach(): readonly PlaceInReach[] {
    if (this.map === null) return [];
    return (this.reach ??= placesInReach(this.map, this.hall, this.registry, this.waveBuilt));
  }

  /**
   * The one way a hall learns of a place, for talk, scouts and a party's return alike: it hears of it,
   * or knows more of it. It never knows less; a second look by scouts makes their report fresh again.
   */
  learn(place: PlaceInReach | HeardPlace, known: Knowing, from: PlaceSource, ctx: TickContext, civ?: Civ, said?: string): void {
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
    if (said !== undefined) heard.said = said;
    if (known === 'scouted') heard.scouted = ctx.tick;
    this.heard.set(key, heard);
    // One learned of by a loss is told of by the grudge book's own line.
    if (from !== 'loss') ctx.emit({ type: 'PlaceLearned', place: key, kind: heard.kind, known, from, ...(civ === undefined ? {} : { civ }), ...(said === undefined ? {} : { said }) });
  }

  /** What a place is, written down the day the hall first hears of it. */
  private meet(place: PlaceInReach | HeardPlace, known: Knowing, from: PlaceSource, learned: Tick): HeardPlace {
    const { kind, region, grain, name, travel } = place;
    const world = this.map as WorldMap;
    return {
      kind, region, grain, name, travel,
      ...(kind === HOME_CAVE ? { beast: caveBeast(world, place, this.registry) } : place.beast === undefined ? {} : { beast: place.beast }),
      ...(place.ended === undefined ? {} : { ended: place.ended }),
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
    const { strength } = placeKind(this.registry, place.kind);
    return placeStrength(strength, place.grain, yearOf(tick), place.taken) - (place.travel <= NEAR_TRAVEL ? (strength.near ?? 0) : 0);
  }

  /** § The lair: the beast of it is at the hall, and so nobody is at home. */
  private isHere(place: Pick<HeardPlace, 'kind' | 'beast'>): boolean {
    return this.visitOf(place) !== undefined;
  }

  private visitOf(place: Pick<HeardPlace, 'kind' | 'beast'>): Party | undefined {
    const entities = this.ctxRef?.world.entities;
    if (place.kind !== LAIR || entities === undefined) return undefined;
    for (const id of entities.with(C.Party)) {
      const party = entities.get(id, C.Party);
      if (party !== undefined && party.state !== 'gone' && party.beast?.species === place.beast) return party;
    }
    return undefined;
  }

  /** The same, and while it is on its way home. */
  private isOut(place: Pick<HeardPlace, 'kind' | 'beast' | 'backAt'>, tick: Tick): boolean {
    return place.kind === LAIR && ((place.backAt ?? 0) > tick || this.isHere(place));
  }

  /** When the beast of a lair is at home again, as its days have it, and for a day after that; undefined for one that has not been out. */
  private homeAt(place: HeardPlace, tick: Tick): Tick | undefined {
    const visit = this.visitOf(place);
    if (visit !== undefined) return (visit.state === 'retreat' ? tick : Math.max(visit.beast?.stayUntil ?? tick, tick)) + LAIR_HOME_DAYS * TICKS_PER_DAY;
    return place.kind === LAIR && (place.backAt ?? 0) > tick - TICKS_PER_DAY ? place.backAt : undefined;
  }

  private holdersOf(place: HeardPlace, tick: Tick): readonly Holders[] {
    if ((place.emptyUntil ?? 0) > tick || this.isOut(place, tick)) return [];
    return this.atHome(place, tick);
  }

  private atHome(place: HeardPlace, tick: Tick): readonly Holders[] {
    return withoutFallen(placeHolders(place, this.strengthOf(place, tick), this.map?.regions[place.region], this.registry, yearOf(tick)), place.fallen, tick);
  }

  /** How many fewer hold a place now than when our last raid came there, as far as the hall knows. */
  private fewer(place: HeardPlace, tick: Tick): number {
    const last = Math.max(0, ...(place.fallen ?? []).map((f) => f.from));
    if (last === 0 || (place.scouted ?? 0) < last) return 0;
    const count = (at: Tick): number => this.holdersOf(place, at).reduce((sum, h) => sum + h.n, 0);
    return Math.max(0, count(last - 1) - count(tick));
  }

  /** § The reckoning, what it knows. The true grain is among the grains that fit, so there is always a guess. */
  private guessesOf(place: HeardPlace): readonly (readonly Holders[])[] {
    const { holder, holders, home, days } = this.view(place);
    // § The lair: who is there when they come, if the beast that is out keeps to its days.
    if (home !== undefined && home > this.now()) return [home <= this.now() + LAIR_MUSTER_TICKS + days * TICKS_PER_DAY ? this.atHome(place, this.now()) : []];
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
    const fewer = this.fewer(place, tick);
    const story = this.storyOf(place);
    const people = told ? peopleOf(place, this.map) : undefined;
    const worth = (g: HeldGood): number => (place.said !== undefined && goodAnswers(place.said, g, registry) ? Infinity : goodWorth(g, registry) * g.count);
    // With nobody there, nobody has anything on him, and there are no beasts to cut up. A wand is told of where a hexer has been seen.
    const until = place.emptyUntil ?? 0;
    const empty = until > tick;
    const home = empty ? undefined : this.homeAt(place, tick);
    const hexer = place.known === 'scouted' && this.holdersOf(place, place.scouted ?? tick).some((h) => h.species === HEXER);
    const goods = place.goods.filter((g) => !(empty && withHolders(g)) && (g.what !== 'wand' || hexer)).sort((a, b) => (worth(a) === worth(b) ? 0 : worth(b) - worth(a)));
    const carried = place.known === 'scouted' && holders.length > 0 && goods.some(onCaptain) ? artifactAway(this.artifacts()) : undefined;
    // What a captain has on him does not lie there with the rest.
    const ours = this.lostAt(placeKey(place)).filter(({ thing }) => carried === undefined || thing.kind !== 'artifact' || thing.name !== carried.design.name).map(({ thing: { item: _item, corpse: _corpse, ...thing } }) => thing);
    return {
      key: placeKey(place),
      kind: place.kind,
      known: place.known,
      glyph: kind.glyph,
      fg: people === undefined ? kind.fg : `trader_${people}`,
      region: place.region,
      days: place.travel * SORTIE_DAYS_PER_COST,
      way: wayTo(this.map?.size ?? 1, this.hall, place.region),
      learned: place.learned,
      from: place.from,
      ...(place.civ === undefined ? {} : { civ: place.civ }),
      ...(place.said === undefined ? {} : { said: place.said }),
      ...(told ? { name: place.name, goods: carried !== undefined ? withOurs(goods, this.artifacts()) : place.known === 'scouted' ? goods : goods.slice(0, PLACE_KNOWN_GOODS) } : {}),
      ...(people === undefined ? {} : { people }),
      ...(holder === undefined ? {} : { holder }),
      ...(told && story !== undefined ? { story: [story.lived, ...(story.fell === undefined ? [] : [story.fell])] } : {}),
      ...(fresh ? { holders } : {}),
      ...(place.ended === undefined ? {} : { ended: place.ended }),
      ...(this.isOut(place, tick) ? { here: true as const } : {}),
      ...(home === undefined ? {} : { home }),
      ...(!told || !empty ? {} : { empty: backIn(until, tick) }),
      ...(place.wary === true && holders.length > 0 ? { wary: true as const } : {}),
      ...(fewer === 0 || holders.length === 0 ? {} : { fewer }),
      ...(days === undefined ? {} : { scoutedDays: days }),
      ...(ours.length === 0 ? {} : { ours }),
      ...(carried === undefined ? {} : { carries: carried.design.name }),
      ...(this.book.owes(placeKey(place)) ? { owes: true as const } : {}),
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
      callIn: () => {
        const sortie = this.live();
        return sortie === undefined || this.ctxRef === null ? undefined : this.road.wouldComeIn(sortie, { world: this.ctxRef.world, readers: this.ctxRef.readers, registry: this.registry, tick: this.now() });
      },
      sent: () => this.sorties.map((s) => this.sortieView(s)),
      taleFight: (id) => {
        const fight = this.sorties.find((s) => s.id === id)?.fight;
        return fight === undefined ? undefined : { input: unpacked(fight.record), digest: fight.digest, ...(fight.film === undefined ? {} : { film: fight.film }) };
      },
      awayAt: (id) => this.awayAt(id),
      held: () => this.captivity.list().map((h) => ({ ...h })),
      lacks: () => this.lacks(),
      marchTile: (id) => this.road.marchTile(this.live(), id),
      marchNeeds: (id) => this.road.marks(this.live(), id),
      setOut: (id) => this.live()?.state === 'leaving' && this.road.marchTile(this.live(), id) >= 0,
      rises: (id) => this.ctxRef !== null && this.road.rises(this.live(), id, this.ctxRef),
      campNeeds: (id) => (this.ctxRef === null ? null : this.road.campMarks(this.live(), id, this.ctxRef)),
      waits: (id) => this.ctxRef !== null && this.road.atPlace(this.live(), id, this.ctxRef),
      grudges: () => this.book.read((artifact) => this.isAway(artifact)),
      lostAt: (key) => this.lostAt(key),
      smallLosses: () => this.book.uncounted(),
    };
  }

  /** What of the hall's lies in a place now; not an artifact that a captain has out with him. */
  private lostAt(key: string): ReturnType<GrudgeBook['lostAt']> {
    return this.book.lostAt(key).filter(({ thing }) => thing.kind !== 'artifact' || this.isAway(thing.name ?? ''));
  }

  private artifacts(): readonly ArtifactRecord[] {
    const readers = this.ctxRef?.readers;
    return readers?.has('13') === true ? readers.of<ItemsReader>('13').artifacts() : [];
  }

  /** 13 has the artifact written down as away: no captain carries it on the map. */
  private isAway(artifact: string): boolean {
    return this.artifacts().some((r) => r.name === artifact && r.away !== undefined);
  }

  private awayAt(id: EntityId): AwayView | undefined {
    const held = this.captivity.at(id);
    if (held !== undefined) return { sortieId: held.sortieId, place: held.place, until: lostAt(held), held: true };
    const away = this.ctxRef?.world.entities.get(id, C.Away);
    const sortie = away === undefined ? undefined : this.sorties.find((s) => s.id === away.sortieId);
    return sortie === undefined ? undefined : { sortieId: sortie.id, place: sortie.order.place, until: sortie.due ?? 0 };
  }

  /** All copied but the fights of the tales, which never change once they are told of: some 2 MB in an old hall. */
  serialize(): SortiesStateV1 {
    const grudges = this.book.serialize();
    return { stateVersion: 1, ...(this.heard.size === 0 ? {} : { places: Array.from(this.heard.values(), (p) => ({ ...p })) }),
      ...(this.sorties.length === 0 ? {} : { sorties: this.sorties.map(({ fight, ...s }) => ({ ...structuredClone(s), ...(fight === undefined ? {} : { fight }) })) }),
      ...(this.captivity.list().length === 0 ? {} : { held: this.captivity.list().map((h) => ({ ...h })) }),
      ...(grudges === undefined ? {} : { grudges }) };
  }

  /** Load step: the hall's own whom the grudge book has as dead, those left where a raid fell among them. */
  fallenAbroad(): { id: EntityId; name: string }[] {
    return this.book.fallenOfOurs();
  }

  deserialize(state: SortiesStateV1, ctx: InitContext): void {
    if (this.registryRef === null) this.init(ctx);
    this.heard.clear();
    for (const place of state.places ?? []) this.heard.set(placeKey(place), { ...place });
    // The copies a fight is fought from hold the save's form of components, which a load has made live: back to it.
    this.sorties = serializeValue(state.sorties ?? []) as Sortie[];
    this.captivity.load(state.held ?? []);
    this.book.deserialize(state.grudges === undefined ? undefined : serializeValue(state.grudges) as SortiesStateV1['grudges']);
    this.road.forget();
  }
}
