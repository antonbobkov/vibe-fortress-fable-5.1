/**
 * `02-systems/21-immigration.md` § The traveller snowed in: in a later winter a stranger stands at the
 * hall's door in the snow. The player lets them in, and they eat with the hall till spring and pay with a
 * tale, a mark on the map, or themselves; or does not, and they go on. Who they are, when they come and
 * what they pay with is drawn from streams of the world seed and the year, so a hall that has none is as it was.
 */
import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { InitContext, TickContext } from '@core/system';
import type { Civ, EntityId, Tick, TileIndex } from '@core/types';
import type { World } from '@core/world';
import type { BuildingsReader } from '@systems/buildings/reader';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import { calm } from '@systems/dwarves/mourning';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { LIKES_STREAM } from '@systems/dwarves/rules/likes';
import { makeDwarf, uniqueName, type NamesTable } from '@systems/dwarves/rules/make-dwarf';
import { grantXp } from '@systems/dwarves/skills';
import type { LocalMapSpec } from '@systems/embark/spec';
import { removeLeavingEquipment } from '@systems/items/leaving';
import type { ItemsReader } from '@systems/items/reader';
import { greatBeastRow } from '@systems/threats/beast-schedule';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { findHallWay } from '@systems/threats/open-hall';
import { findEdgeTiles } from '@systems/threats/parties';
import type { ThreatsReader } from '@systems/threats/reader';
import type { WeatherReader } from '@systems/weather/reader';
import {
  KEY_PROFESSIONS, TRAVELLER_CIVS, TRAVELLER_DAY_MAX, TRAVELLER_DAY_MIN, TRAVELLER_DRINKS, TRAVELLER_DWARF_PAYS, TRAVELLER_FIRST_YEAR, TRAVELLER_FLAW_DAYS,
  TRAVELLER_FLAW_PERMILLE, TRAVELLER_HOME_PERMILLE, TRAVELLER_HUNGRY_DAYS, TRAVELLER_LAST_DAY, TRAVELLER_LEAVE_DAYS, TRAVELLER_MEALS, TRAVELLER_PAYS,
  TRAVELLER_PERMILLE, TRAVELLER_REST_YEARS, TRAVELLER_SEATS, TRAVELLER_SKILL_MAX, TRAVELLER_SKILL_MIN, TRAVELLER_SUPPER_HOUR, TRAVELLER_TEACH_XP,
  TRAVELLER_WAIT_HOURS, TRAVELLER_WHYS,
} from './constants';

const WINTER = 3;
/** The day of winter, from 1, that spring comes after. */
const WINTER_DAYS = 28;

export type TravellerPay = 'tale' | 'mark' | 'stay';
export type TravellerCiv = typeof TRAVELLER_CIVS[number][0];
/** `thirsty`: drinks for two. `same_tale`: tells one tale, every evening. */
export type TravellerFlaw = 'thirsty' | 'same_tale';

/** `ImmigrationState.traveller`: the last traveller who came, from their knock on; absent before the first. */
export interface TravellerState {
  /** The year of the winter they came in. */
  readonly year: number;
  readonly phase: 'door' | 'guest' | 'leaving' | 'gone';
  readonly id: EntityId;
  readonly name: string;
  readonly civ: TravellerCiv;
  readonly sex: 0 | 1;
  /** Their trade: a skill and its level. */
  readonly skill: string;
  readonly level: number;
  /** Why they were on the road (`TRAVELLER_WHYS`). */
  readonly why: string;
  readonly pay: TravellerPay;
  readonly flaw?: TravellerFlaw;
  /** The tick the phase ends at the latest: the wait at the door, the walk to the edge. */
  readonly until?: Tick;
  /** Where they are walking to; absent once there. */
  readonly to?: TileIndex;
  /** Evenings at the table, and those running with nothing on it. */
  readonly evenings?: number;
  readonly hungry?: number;
  /** Meals and drinks they had. */
  readonly ate?: number;
  readonly drank?: number;
  /** The player shut the door on them, or sent them on. */
  readonly refused?: true;
  /** They went out into the snow, and in spring there is word of them. */
  readonly out?: true;
  /** What the one before them has told of the hall on the road, and what they told of it themselves. */
  readonly known?: 'shut' | 'fire';
  readonly told?: 'shut' | 'fire';
}

/** `immigration.traveller()`: who is at the door, by the hearth or on their way out. */
export interface TravellerView {
  readonly phase: 'door' | 'guest' | 'leaving';
  readonly id: EntityId;
  readonly name: string;
  readonly civ: TravellerCiv;
  readonly skill: string;
  readonly level: number;
  readonly why: string;
  readonly known: 'shut' | 'fire' | null;
  /** The flaw once the hall has noticed it. */
  readonly flaw: TravellerFlaw | null;
  /** Hours they still wait for an answer. */
  readonly hours: number;
  /** Days to spring. */
  readonly days: number;
  readonly hungry: number;
  /** What they take till spring, and what the hall has. */
  readonly parts: readonly { readonly part: 'meals' | 'drinks'; readonly have: number; readonly need: number }[];
  /** The dwarf they would teach of an evening, 0 for none. */
  readonly pupil: EntityId;
  /** What such a one may pay with. */
  readonly pays: readonly TravellerPay[];
}

interface Person { readonly day: number; readonly civ: TravellerCiv; readonly sex: 0 | 1; readonly skill: string; readonly level: number; readonly pay: TravellerPay; readonly why: string; readonly flaw?: TravellerFlaw; readonly name: string }

const MEAL = { edible: true, category: 'food/meal' } as const;
const paysOf = (civ: TravellerCiv): readonly (readonly [TravellerPay, number])[] => (civ === 'mountainhome' ? TRAVELLER_DWARF_PAYS : TRAVELLER_PAYS);
const drinksOf = (flaw: TravellerFlaw | undefined | null): number => TRAVELLER_DRINKS * (flaw === 'thirsty' ? 2 : 1);

/** The stream of a winter's traveller: `21.traveller.<year>`. */
export function travellerStream(year: number): string {
  return `21.traveller.${year}`;
}

/** Who comes in the winter of `year`, or null: a function of the world seed and the year, and of the names already in the hall. */
export function drawTraveller(seed: string, year: number, registry: Registry, taken: ReadonlySet<string>): Person | null {
  const rng = RngStream.forStream(seed, travellerStream(year));
  if (rng.int(0, 999) >= TRAVELLER_PERMILLE) return null;
  const day = rng.int(TRAVELLER_DAY_MIN, TRAVELLER_DAY_MAX);
  const civ = rng.weighted(TRAVELLER_CIVS);
  const sex = rng.int(0, 1) as 0 | 1;
  const skills = registry.table('skills');
  const trade = rng.pick(KEY_PROFESSIONS.filter((p) => skills.has(p.primary)));
  const level = rng.int(TRAVELLER_SKILL_MIN, TRAVELLER_SKILL_MAX);
  const pay = rng.weighted(paysOf(civ));
  const why = rng.pick(TRAVELLER_WHYS[pay]);
  // Only who pays with a tale tells one all winter.
  const flaw = rng.chance(TRAVELLER_FLAW_PERMILLE) ? rng.pick<TravellerFlaw>(['thirsty', 'same_tale']) : undefined;
  const names = registry.derived<NamesTable & { travellers?: Readonly<Record<string, readonly string[]>> }>('names');
  const own = (names.travellers?.[civ] ?? []).filter((name) => !taken.has(name));
  const name = own.length > 0 ? rng.pick(own) : uniqueName(rng, names, sex, taken);
  return { day, civ, sex, skill: trade.primary, level, pay, why, name, ...(flaw === undefined || (flaw === 'same_tale' && pay !== 'tale') ? {} : { flaw }) };
}

export class Traveller {
  private who: TravellerState | null = null;

  constructor(private readonly spec: LocalMapSpec | null, private readonly danger: (ctx: InitContext) => boolean) {}

  // ---------- what the player sees ----------

  view(ctx: InitContext): TravellerView | null {
    const { who } = this;
    if (who === null || who.phase === 'gone') return null;
    const tick = ctx.world.calendar.tick;
    const days = seasonOf(tick) === WINTER ? WINTER_DAYS + 1 - dayOfSeasonOf(tick) : 0;
    const flaw = (who.evenings ?? 0) >= TRAVELLER_FLAW_DAYS ? who.flaw ?? null : null;
    const items = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
    return {
      phase: who.phase, id: who.id, name: who.name, civ: who.civ, skill: who.skill, level: who.level, why: who.why, known: who.known ?? null, flaw, days,
      hours: who.phase === 'door' ? Math.max(0, Math.ceil(((who.until ?? tick) - tick) / TICKS_PER_HOUR)) : 0,
      hungry: who.hungry ?? 0,
      parts: [
        { part: 'meals', have: items?.countAvailable(MEAL) ?? 0, need: days * TRAVELLER_MEALS },
        { part: 'drinks', have: items?.countAvailable({ drinkable: true }) ?? 0, need: days * drinksOf(flaw) },
      ],
      pupil: this.pupil(ctx, who),
      pays: paysOf(who.civ).map(([pay]) => pay),
    };
  }

  /** The best of the hall at their trade who is still below them; 0 for none. */
  private pupil(ctx: InitContext, who: TravellerState): EntityId {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    let [best, most] = [0, -1];
    for (const id of dwarves.adults()) {
      const level = dwarves.skill(id, who.skill);
      if (level < who.level && level > most) [best, most] = [id, level];
    }
    return best;
  }

  // ---------- the hours ----------

  /** `HourPassed`: the knock, the end of the wait at the door, a seat by the hearth and the evening's table. */
  hour(ctx: TickContext, hour: number): void {
    const { who } = this;
    if (who === null || who.phase === 'gone') { this.knock(ctx); return; }
    if (who.phase === 'door') { if (ctx.tick >= (who.until ?? 0)) this.sendOn(ctx, who, 'unanswered'); return; }
    if (who.phase === 'leaving') { if (who.to === undefined) this.who = { ...who, ...this.wayOut(ctx, who) }; return; }
    if (hour === TRAVELLER_SUPPER_HOUR) this.supper(ctx, who);
    else if (hour % 6 === 0 && who.to === undefined) this.sit(ctx, who);
  }

  /** `DayPassed`: in spring, word of one who went out into the snow. */
  day(ctx: TickContext): void {
    const { who } = this;
    if (who === null || who.phase !== 'gone' || who.out !== true || yearOf(ctx.tick) === who.year || dayOfSeasonOf(ctx.tick) < 3) return;
    const { out: _out, ...rest } = who;
    const home = RngStream.forStream(ctx.world.seed, `${travellerStream(who.year)}.word`).chance(TRAVELLER_HOME_PERMILLE);
    this.who = { ...rest, ...(home && who.refused === true ? { told: 'shut' as const } : {}) };
    ctx.emit({ type: 'TravellerWord', name: who.name, civ: who.civ, fate: home ? 'home' : 'snow', refused: who.refused === true });
  }

  private knock(ctx: TickContext): void {
    const year = yearOf(ctx.tick);
    const day = dayOfSeasonOf(ctx.tick);
    if (seasonOf(ctx.tick) !== WINTER || year < TRAVELLER_FIRST_YEAR || day < TRAVELLER_DAY_MIN || day > TRAVELLER_LAST_DAY) return;
    if (this.who !== null && year - this.who.year < TRAVELLER_REST_YEARS) return;
    if (!ctx.readers.has('06') || ctx.readers.of<WeatherReader>('06').state() !== 'snow') return;
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    if (dwarves.adults().length === 0 || !this.quiet(ctx)) return;
    const person = drawTraveller(ctx.world.seed, year, ctx.registry, new Set([...dwarves.list(), ...dwarves.away()].map((id) => ctx.world.entities.get(id, C.Creature)?.name ?? '')));
    if (person === null || day < person.day) return;
    const found = findHallWay(ctx.readers, ctx.world, this.edge(person.civ), ctx.tick, true);
    // A way to the rest of the hall alone (T-1661) leads to no seat by the hearth.
    if (found === null || found === 'shut' || found.open.rest === true) return;
    // The first tile past the way in that a roof covers, clear of the door.
    const { open, way } = found;
    const inside = way[way.indexOf(open.tile) + 1] ?? open.tile;
    const { day: _day, ...self } = person;
    const id = ctx.spawn.creature(ctx.registry.table('creatures').index(this.species(ctx, person.civ)), inside, `trader:${person.civ}`, { name: person.name, sex: person.sex });
    equipStartingClothes(ctx.world as World, id, inside);
    const before = this.who;
    this.who = {
      year, phase: 'door', id, ...self, until: ctx.tick + TRAVELLER_WAIT_HOURS * TICKS_PER_HOUR,
      ...(before?.told === undefined ? {} : { known: before.told }),
    };
    ctx.emit({ type: 'TravellerOffered', id, name: person.name, civ: person.civ, skill: person.skill, tile: inside, hours: TRAVELLER_WAIT_HOURS });
  }

  /** No alarm, and nothing that newcomers would wait for (§ Arrival): a battle, or a raid the hall is warned of. */
  private quiet(ctx: TickContext): boolean {
    return calm(ctx) && !this.danger(ctx);
  }

  private species(ctx: InitContext, civ: TravellerCiv): string {
    return ctx.registry.table<{ id: string; merchantSpecies: string }>('civilizations').byId(civ)?.merchantSpecies ?? 'dwarf';
  }

  private edge(civ: Civ): 'n' | 'e' | 's' | 'w' {
    return this.spec?.civEdges[civ] ?? 'n';
  }

  // ---------- the answer ----------

  /** `AnswerTraveller { answer }`: let in, or turned away; a guest may be sent on. */
  answer(cmd: Command, ctx: TickContext): CommandResult {
    const { answer } = cmd;
    if (answer !== 'yes' && answer !== 'no') return reject('bad_setting');
    const { who } = this;
    if (who === null || (who.phase !== 'door' && who.phase !== 'guest') || !ctx.world.entities.alive(who.id)) return reject('no_traveller');
    if (answer === 'no') this.sendOn(ctx, who, who.phase === 'door' ? 'refused' : 'sent');
    else if (who.phase === 'door') {
      const { until: _until, ...rest } = who;
      this.sit(ctx, { ...rest, phase: 'guest' });
      ctx.emit({ type: 'TravellerLetIn', id: who.id, name: who.name, civ: who.civ });
    }
    return OK;
  }

  /** A seat of the hearth hall near the fire, another every few hours. */
  private sit(ctx: TickContext, who: TravellerState): void {
    this.who = who;
    const { movement } = ctx.world.services;
    if (!ctx.readers.has('14') || movement === null) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth());
    if (hearth === undefined) return;
    const { map } = ctx.world;
    const { pathing } = ctx.readers;
    const here = movement.tileOf(who.id);
    const { x, y, z } = map.unpack(hearth.origin);
    const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - x), Math.abs(map.yOf(t) - y)) + map.w * Math.abs(map.zOf(t) - z);
    const seats = buildings.hearthHallTiles()
      .filter((t) => !map.hasFlag(t, TileFlag.Outdoor) && buildings.at(t) === 0 && pathing.passable(t, 'walker') && pathing.reachable(here, t, 'walker'))
      .sort((a, b) => far(a) - far(b) || a - b).slice(0, TRAVELLER_SEATS);
    const seat = seats[Math.floor(ctx.tick / (6 * TICKS_PER_HOUR)) % Math.max(1, seats.length)];
    if (seat !== undefined && seat !== here) this.who = { ...who, to: seat };
  }

  // ---------- the evening's table ----------

  private supper(ctx: TickContext, who: TravellerState): void {
    if (seasonOf(ctx.tick) !== WINTER && this.quiet(ctx)) { this.payUp(ctx, who); return; }
    const at = ctx.world.services.movement?.tileOf(who.id) ?? -1;
    const items = ctx.readers.of<ItemsReader>('13');
    const take = (want: number, ...filters: Parameters<ItemsReader['findItem']>[0][]): number => {
      let had = 0;
      for (; had < want; had += 1) {
        const id = filters.reduce<EntityId>((found, filter) => (found !== 0 ? found : items.findItem(filter, at, 'walker', { reservable: true })), 0);
        if (id === 0) break;
        ctx.world.services.items?.consume(id, 1);
      }
      return had;
    };
    const ate = at < 0 ? 0 : take(TRAVELLER_MEALS, MEAL, { edible: true });
    const drank = at < 0 ? 0 : take(drinksOf(who.flaw), { drinkable: true });
    const hungry = ate > 0 ? 0 : (who.hungry ?? 0) + 1;
    const evenings = (who.evenings ?? 0) + 1;
    const now: TravellerState = { ...who, evenings, hungry, ate: (who.ate ?? 0) + ate, drank: (who.drank ?? 0) + drank };
    this.who = now;
    // Nobody goes out into a battle, and a larder behind the alert's doors is no empty one.
    if (hungry >= TRAVELLER_HUNGRY_DAYS && this.quiet(ctx)) { this.sendOn(ctx, now, 'hungry'); return; }
    if (evenings === TRAVELLER_FLAW_DAYS && who.flaw !== undefined) ctx.emit({ type: 'TravellerFlaw', id: who.id, name: who.name, flaw: who.flaw });
    const pupil = this.pupil(ctx, now);
    if (pupil !== 0) grantXp(ctx.world.entities, ctx.registry, pupil, now.skill, TRAVELLER_TEACH_XP, ctx.emit);
  }

  // ---------- spring ----------

  /** The first calm evening of spring: they pay, and go on or stay. */
  private payUp(ctx: TickContext, who: TravellerState): void {
    const base = { id: who.id, name: who.name, civ: who.civ, ate: who.ate ?? 0, drank: who.drank ?? 0 } as const;
    if (who.pay === 'stay' && this.stay(ctx, who, base)) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    // With the hearth gone, how deep a thing lies is told from where they stand.
    const hearth = buildings.get(buildings.hearth())?.origin ?? Math.max(0, ctx.world.services.movement?.tileOf(who.id) ?? 0);
    if (who.pay === 'mark') {
      const { terrain } = ctx.world.services;
      const place = terrain.showPlace?.(who.why === 'map' ? 'vault' : 'vein', hearth) ?? null;
      if (place !== null) {
        ctx.emit({ type: 'TravellerPaid', ...base, pay: 'mark', what: place.kind, of: place.what, tile: place.tile });
        this.goOut(ctx, { ...who, told: 'fire' });
        return;
      }
    }
    ctx.emit({ type: 'TravellerPaid', ...base, pay: 'tale', ...this.tale(ctx, who, hearth) });
    this.goOut(ctx, { ...who, told: 'fire' });
  }

  /** The dwarf the guest is from now on; false when the hall takes no more. */
  private stay(ctx: TickContext, who: TravellerState, base: Readonly<Record<string, string | number>>): boolean {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    if (dwarves.population() >= ctx.world.fortress.populationCap) return false;
    const at = ctx.world.services.movement?.tileOf(who.id) ?? -1;
    if (at < 0) return false;
    const rng = RngStream.forStream(ctx.world.seed, `${travellerStream(who.year)}.self`);
    const secondary = KEY_PROFESSIONS.find((p) => p.primary === who.skill)?.secondary;
    const made = makeDwarf(rng, ctx.registry, { skills: { [who.skill]: who.level, ...(secondary === undefined ? {} : { [secondary]: Math.ceil(who.level / 3) }) } });
    const record = { ...made, name: who.name, sex: who.sex };
    removeLeavingEquipment(ctx.world, who.id);
    ctx.world.entities.destroy(who.id);
    const id = ctx.spawn.creature(ctx.registry.table('creatures').index('dwarf'), at, 'fortress', {
      name: record.name, sex: record.sex, ageTicks: record.ageYears * TICKS_PER_YEAR, child: false,
      dwarf: dwarfComponents(record, ctx.registry, rng, 'none', RngStream.forStream(ctx.world.seed, `${travellerStream(who.year)}.${LIKES_STREAM}`)),
    });
    equipStartingClothes(ctx.world as World, id, at);
    this.who = { ...this.kept(who), phase: 'gone', id };
    ctx.emit({ type: 'TravellerPaid', ...base, id, pay: 'stay' });
    ctx.emit({ type: 'ImmigrantsArrived', ids: [id], count: 1, children: 0, guaranteed: false, traveller: true });
    return true;
  }

  /** Something true of this world: an artifact lost, a vault nobody has seen, a beast the region sends; else the road itself. */
  private tale(ctx: TickContext, who: TravellerState, hearth: TileIndex): Record<string, string | number> {
    const rng = RngStream.forStream(ctx.world.seed, `${travellerStream(who.year)}.tale`);
    const tales: Record<string, string | number>[] = [];
    const lost = ctx.readers.of<ItemsReader>('13').artifactList().filter((a) => a.away !== undefined && ['stolen', 'looted', 'carried_off', 'left_abroad'].includes(a.away.how));
    if (lost.length > 0) tales.push({ what: 'artifact', of: rng.pick(lost).name });
    const vault = ctx.world.services.terrain.hiddenVault?.() ?? null;
    if (vault !== null) tales.push({ what: 'vault', of: vault.what, n: Math.max(1, ctx.world.map.zOf(hearth) - ctx.world.map.zOf(vault.tile)) });
    const sends = ctx.readers.has('18') ? ctx.readers.of<ThreatsReader>('18').beasts()?.sends ?? [] : [];
    const beast = sends.length === 0 ? undefined : greatBeastRow(ctx.registry, rng.pick(sends));
    if (beast !== undefined) tales.push({ what: 'beast', of: beast.species, n: rng.pick(beast.seasons) });
    return tales.length === 0 ? { what: 'road', of: who.civ } : rng.pick(tales);
  }

  // ---------- the way out ----------

  private kept(who: TravellerState): TravellerState {
    const { until: _until, to: _to, hungry: _hungry, ...rest } = who;
    return rest;
  }

  /** The way to the edge of their own people, or none while the hall is shut with them in it. */
  private wayOut(ctx: TickContext, who: TravellerState): { to?: TileIndex } {
    const here = ctx.world.services.movement?.tileOf(who.id) ?? -1;
    const { pathing } = ctx.readers;
    const to = here < 0 ? undefined : findEdgeTiles(ctx.world.map, this.edge(who.civ), 1, ARRIVAL_SPREAD, (t) => pathing.passable(t, 'walker') && pathing.reachable(here, t, 'walker'))[0];
    return to === undefined ? {} : { to };
  }

  private goOut(ctx: TickContext, who: TravellerState): void {
    this.who = { ...this.kept(who), phase: 'leaving', until: ctx.tick + TRAVELLER_LEAVE_DAYS * TICKS_PER_DAY, ...this.wayOut(ctx, who) };
  }

  private sendOn(ctx: TickContext, who: TravellerState, reason: 'refused' | 'unanswered' | 'sent' | 'hungry'): void {
    this.goOut(ctx, { ...who, ...(reason === 'hungry' ? {} : { refused: true as const }), out: true });
    ctx.emit({ type: 'TravellerLeft', id: who.id, name: who.name, civ: who.civ, reason });
  }

  /** Each tick: their walking, and the end of the map. */
  tick(ctx: TickContext): void {
    const { who } = this;
    if (who === null || who.phase === 'gone' || (who.to === undefined && who.phase !== 'leaving')) return;
    if (!ctx.world.entities.alive(who.id)) { this.who = { ...this.kept(who), phase: 'gone' }; return; }
    const { movement } = ctx.world.services;
    // Who lies senseless does not walk off.
    if (movement === null || ctx.world.entities.get(who.id, C.Body)?.conscious === false) return;
    const status = who.to === undefined ? null : movement.walkTo(who.id, who.to, 'caravan', ctx);
    if (status === 'arrived' || status === 'unreachable') {
      const { to: _to, ...there } = who;
      this.who = there;
    }
    if (who.phase !== 'leaving' || (status !== 'arrived' && ctx.tick < (who.until ?? 0))) return;
    removeLeavingEquipment(ctx.world, who.id);
    ctx.world.entities.destroy(who.id);
    this.who = { ...this.kept(who), phase: 'gone' };
  }

  /** `CreatureDied`: the hall hears it; one who had sat at its hearth is missed. */
  died(ctx: TickContext, id: EntityId): void {
    const { who } = this;
    if (who === null || who.phase === 'gone' || who.id !== id) return;
    const { out: _out, ...rest } = this.kept(who);
    this.who = { ...rest, phase: 'gone' };
    ctx.emit({ type: 'TravellerDied', id, name: who.name, civ: who.civ, guest: who.phase === 'guest' || (who.phase === 'leaving' && who.out === undefined) });
  }

  // ---------- the save ----------

  serialize(): { traveller?: TravellerState } {
    return this.who === null ? {} : { traveller: { ...this.who } };
  }

  restore(state: TravellerState | undefined): void {
    this.who = state === undefined ? null : { ...state };
  }
}
