/**
 * 24 § Announcements and the log, Quiet weeks: when nothing has been told of anybody for some days, the evening's log says
 * one small true thing about somebody. Each line has the condition that makes it true (`QUIET_LINES`), read from the world
 * as it is that evening and from what the hours of the last days showed (`DayWatch`, not saved). What was told, and of whom,
 * is kept with the UI's state (`quiet`), so that no line comes twice in three years. Nothing here is hashed.
 */
import { dayIndexOf, dayOfSeasonOf, hourOf, SEASON_NAMES, seasonOf } from '@core/calendar';
import { C, type Creature, type Item, type Relationships } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { hashString } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { HealthReader } from '@systems/health';
import type { ImmigrationReader } from '@systems/immigration';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { LegendReader } from '@systems/legend';
import type { MoraleReader } from '@systems/morale';
import type { WeatherReader } from '@systems/weather';
import type { LogLine } from './announcements';
import { QUIET_AFTER_DAYS, QUIET_AGAIN_DAYS, QUIET_ALERT_DAYS, QUIET_EVERY_DAYS, QUIET_HOUR, QUIET_NAME_DAYS, LOG_STANDING_ALERTS } from './constants';
import { itemName, listText, withArticle } from './messages';
import { personsOf, whenWords, type DeedKind, type PersonRecord } from './persons';
import { raidOnMap } from './raid-lines';
import { QUIET_WORDS } from './quiet-lines';
import { fill, type Strings } from './strings';

/** Two who work this near each other work beside each other. */
const BESIDE = 4;
/** Nobody nearer than this: alone. */
const ALONE = 10;
/** An hour is of the working day from the first to the last of these. */
const DAY_FROM = 6;
const DAY_TO = 20;
/** The days a watch looks back. */
const WATCH_DAYS = 5;
/** Hours at work of a day that make a day of it. */
const DAYS_WORK = 5;

/** The lines told and the day of each, the latest day anybody was named by one, and the day of the last. */
export interface QuietMemory { told: Record<string, number>; named: Record<string, number>; last: number }
export const freshQuiet = (): QuietMemory => ({ told: {}, named: {}, last: -1 });
/** Read tolerantly from a save; also a copy. */
export function readQuiet(saved: unknown): QuietMemory {
  const from = (saved ?? {}) as { told?: unknown; named?: unknown; last?: unknown };
  const days = (rows: unknown): Record<string, number> => Object.fromEntries(Object.entries((rows ?? {}) as Record<string, unknown>).filter((r): r is [string, number] => typeof r[1] === 'number'));
  return { told: days(from.told), named: days(from.named), last: typeof from.last === 'number' ? from.last : -1 };
}

/** What one dwarf did in one day, by the hours looked at. */
interface DayOf { work: number; idle: number; carry: number; hall: number; rain: number; snow: number; heat: number; alone: number; night: boolean; kinds: Set<string>; petNear: number; petFar: number; hours: number }
const freshDay = (): DayOf => ({ work: 0, idle: 0, carry: 0, hall: 0, rain: 0, snow: 0, heat: 0, alone: 0, night: false, kinds: new Set(), petNear: 0, petFar: 0, hours: 0 });

/** What the hours showed: looked at once an hour, five days back. It begins anew with each load, and says nothing until it has seen enough. */
export class DayWatch {
  private readonly days = new Map<number, Map<EntityId, DayOf>>();
  /** The pairs that worked beside each other, by day. */
  private readonly pairs = new Map<number, Map<string, number>>();
  private readonly nightWorkers = new Map<number, EntityId[]>();

  hour(readers: ReaderSet): void {
    if (!readers.has('10') || !readers.has('11')) return;
    const tick = readers.calendar.tick;
    const [day, hour] = [dayIndexOf(tick), hourOf(tick)];
    for (const old of [...this.days.keys()]) if (old <= day - WATCH_DAYS || old > day) { this.days.delete(old); this.pairs.delete(old); this.nightWorkers.delete(old); }
    const dwarves = readers.of<DwarvesReader>('10');
    const jobs = readers.of<JobsReader>('11');
    const map = readers.map;
    const list = dwarves.list();
    const at = new Map<EntityId, TileIndex>(list.map((id) => [id, tileOf(readers, id)]));
    const jobOf = (id: EntityId): string | null => { const job = readers.entities.get(id, C.Worker)?.jobId ?? 0; return job === 0 || readers.entities.get(id, C.Brain)?.behavior !== 'work' ? null : jobs.typeOf(job); };
    const working = new Map(list.map((id) => [id, jobOf(id)]));
    if (hour === 0) this.nightWorkers.set(day, list.filter((id) => working.get(id) !== null));
    if (hour < DAY_FROM || hour > DAY_TO) return;
    const today = this.days.get(day) ?? new Map<EntityId, DayOf>();
    this.days.set(day, today);
    const pairs = this.pairs.get(day) ?? new Map<string, number>();
    this.pairs.set(day, pairs);
    const hall = new Set(readers.has('14') ? readers.of<BuildingsReader>('14').hearthHallTiles() : []);
    const weather = readers.has('06') ? readers.of<WeatherReader>('06').state() : '';
    for (const id of list) {
      const own = today.get(id) ?? freshDay();
      today.set(id, own);
      own.hours += 1;
      const tile = at.get(id) as TileIndex;
      const job = working.get(id) ?? null;
      const others = list.filter((o) => o !== id);
      if (job === null) { if (readers.entities.get(id, C.Brain)?.behavior === 'idle') own.idle += 1; }
      else {
        own.work += 1;
        own.kinds.add(job);
        if (job.startsWith('haul_')) own.carry += 1;
        if (tile >= 0 && !others.some((o) => near(readers, tile, at.get(o) as TileIndex, ALONE))) own.alone += 1;
        for (const o of others) if (o > id && (working.get(o) ?? null) !== null && near(readers, tile, at.get(o) as TileIndex, BESIDE)) pairs.set(`${id}:${o}`, (pairs.get(`${id}:${o}`) ?? 0) + 1);
      }
      if (tile >= 0 && hall.has(tile)) own.hall += 1;
      if (tile >= 0 && map.isOutdoor(tile)) {
        if (weather === 'rain' || weather === 'storm') own.rain += 1;
        if (weather === 'snow') own.snow += 1;
        if (weather === 'heatwave') own.heat += 1;
      }
      const pets = (readers.entities.get(id, C.Relationships)?.pets ?? []).filter((p) => readers.entities.alive(p)).map((p) => tileOf(readers, p));
      if (pets.length === 1 && pets[0] !== undefined) { if (near(readers, tile, pets[0], 3)) own.petNear += 1; else if (!near(readers, tile, pets[0], 15)) own.petFar += 1; }
    }
  }

  today(id: EntityId, day: number): DayOf { return this.days.get(day)?.get(id) ?? freshDay(); }
  /** The days up to this one, without a break, of which a thing holds. */
  running(id: EntityId, day: number, holds: (d: DayOf) => boolean): number {
    let n = 0;
    while (this.days.get(day - n)?.has(id) === true && holds(this.today(id, day - n))) n += 1;
    return n;
  }
  /** On how many of the last days two worked beside each other for hours. */
  beside(day: number): [EntityId, EntityId, number][] {
    const count = new Map<string, number>();
    for (let d = day; d > day - WATCH_DAYS; d -= 1) for (const [key, hours] of this.pairs.get(d) ?? []) if (hours >= 3) count.set(key, (count.get(key) ?? 0) + 1);
    return [...count].map(([key, n]) => { const [a, b] = key.split(':').map(Number) as [number, number]; return [a, b, n]; });
  }
  /** Those at work at the last midnight. */
  midnight(day: number): readonly EntityId[] { return this.nightWorkers.get(day) ?? []; }
}

const tileOf = (readers: ReaderSet, id: EntityId): TileIndex => { const p = readers.entities.get(id, C.Position); return p === undefined ? -1 : readers.map.index(p.x, p.y, p.z); };
function near(readers: ReaderSet, a: TileIndex, b: TileIndex, tiles: number): boolean {
  if (a < 0 || b < 0) return false;
  const [p, q] = [readers.map.unpack(a), readers.map.unpack(b)];
  return p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= tiles;
}

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }
/** Whom a line is about, the first of them its subject, and its words. */
interface Said { readonly who: readonly EntityId[]; readonly params: Readonly<Record<string, string | number>> }

/** One evening as the lines look at it. */
class Evening {
  readonly tick: number;
  readonly day: number;
  readonly season: string;
  readonly dwarves: DwarvesReader;
  readonly buildings: BuildingsReader;
  readonly all: readonly EntityId[];
  readonly adults: readonly EntityId[];
  readonly kids: readonly EntityId[];
  constructor(readonly env: Env, readonly watch: DayWatch) {
    const { readers } = env;
    this.tick = readers.calendar.tick;
    this.day = dayIndexOf(this.tick);
    this.season = SEASON_NAMES[seasonOf(this.tick)] as string;
    this.dwarves = readers.of<DwarvesReader>('10');
    this.buildings = readers.of<BuildingsReader>('14');
    // Each evening begins at another of them, so that a line that fits many is not always the same dwarf's.
    const list = this.dwarves.list();
    const from = list.length === 0 ? 0 : (this.day * 7) % list.length;
    this.all = [...list.slice(from), ...list.slice(0, from)];
    this.kids = this.all.filter((id) => this.dwarves.isChild(id));
    this.adults = this.all.filter((id) => !this.dwarves.isChild(id));
  }
  creature(id: EntityId): Creature | undefined { return this.env.readers.entities.get(id, C.Creature); }
  name(id: EntityId): string { return this.creature(id)?.name ?? ''; }
  given(id: EntityId): string { return this.name(id).split(' ')[0] ?? ''; }
  age(id: EntityId): number { return Math.floor((this.creature(id)?.ageTicks ?? 0) / TICKS_PER_YEAR); }
  ties(id: EntityId): Relationships | undefined { return this.env.readers.entities.get(id, C.Relationships); }
  friends(id: EntityId): EntityId[] { return this.dwarves.friends(id).filter((f) => this.all.includes(f)); }
  today(id: EntityId): DayOf { return this.watch.today(id, this.day); }
  record(id: EntityId): PersonRecord | undefined { return personsOf(this.env.readers)?.of(id); }
  deed(id: EntityId, kind: DeedKind): readonly [day: number, what: string, n: number] | undefined { const d = this.record(id)?.deeds.find((x) => x[0] === kind); return d === undefined ? undefined : [d[1], d[2] ?? '', d[3] ?? 1]; }
  /** Days since it came, and how; undefined where the hall does not know. */
  came(id: EntityId): { readonly days: number; readonly how: string; readonly day: number } | undefined { const c = this.record(id)?.came; return c === undefined ? undefined : { days: this.day - c[1], how: c[0] === 'guest' ? `guest.${(c[2] ?? '').split('|')[0]}` : c[0], day: c[1] }; }
  trait(id: EntityId, trait: string): boolean { const t = this.env.registry.table('personality'); return t.has(trait) && this.env.readers.entities.get(id, C.Personality)?.traits.includes(t.index(trait)) === true; }
  soldier(id: EntityId): boolean { return this.env.readers.entities.has(id, C.Soldier); }
  /** Skills of the hands and their levels, the best first. */
  skills(id: EntityId): { readonly id: string; readonly name: string; readonly level: number }[] {
    const table = this.env.registry.table<{ id: string; name: string; profession: string | null }>('skills');
    return table.ids().map((s) => ({ id: s, name: (table.byId(s)?.name ?? s).toLowerCase(), level: this.dwarves.skill(id, s), craft: table.byId(s)?.profession !== null })).filter((s) => s.level > 0 && s.craft).sort((a, b) => b.level - a.level);
  }
  /** The words for one or two of them: names, and he, him and his. */
  words(a: EntityId, b: EntityId = 0): Record<string, string | number> {
    const big = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
    const of = (id: EntityId, k: string): Record<string, string> => {
      const [he = '', him = '', his = ''] = this.env.strings.get(`ui.person.words.${this.creature(id)?.sex ?? 0}`).split(' ');
      return { [`he${k}`]: he, [big(`he${k}`)]: big(he), [`him${k}`]: him, [`his${k}`]: his };
    };
    return { a: this.name(a), ...of(a, ''), ...(b === 0 ? {} : { b: this.name(b), ...of(b, '_b') }) };
  }
  one(id: EntityId | undefined, params: Record<string, string | number> = {}): Said | null { return id === undefined ? null : { who: [id], params: { ...this.words(id), ...params } }; }
  two(a: EntityId, b: EntityId, params: Record<string, string | number> = {}): Said { return { who: [a, b], params: { ...this.words(a, b), ...params } }; }
  pet(id: EntityId): string {
    const pets = (this.ties(id)?.pets ?? []).filter((p) => this.env.readers.entities.alive(p));
    const c = pets.length === 1 ? this.creature(pets[0] as EntityId) : undefined;
    if (c === undefined) return '';
    const species = (this.env.registry.table<{ id: string; name: string }>('creatures').byIndex(c.species)?.name ?? '').toLowerCase();
    return c.name === '' || c.name.toLowerCase() === species ? this.env.strings.get('ui.person.pet_the', { species }) : c.name;
  }
  worn(id: EntityId): Item[] { const e = this.env.readers.entities.get(id, C.Equipment); return e === undefined ? [] : Object.values(e.clothing).map((i) => this.env.readers.entities.get(i, C.Item)).filter((i): i is Item => i !== undefined); }
  thing(item: Item): string { return itemName(this.env.registry, this.env.strings, this.env.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? ''); }
  tier(id: EntityId): number { const room = this.buildings.bedroomOf(id); return room === 0 ? -1 : this.buildings.room(room)?.tier ?? 0; }
  tierWord(tier: number): string { return this.env.strings.get(`ui.room_tier.${['bare', 'modest', 'decent', 'fine', 'grand', 'royal'][tier] ?? 'bare'}`).toLowerCase(); }
  when(day: number): string { return whenWords(this.env.strings, day, this.day); }
}

type Find = (e: Evening) => Said | null;
const first = <T>(list: Iterable<T>, find: (x: T) => Said | null): Said | null => { for (const x of list) { const s = find(x); if (s !== null) return s; } return null; };
/** Every pair of a list, once. */
function* pairsOf(list: readonly EntityId[]): Generator<readonly [EntityId, EntityId]> { for (let i = 0; i < list.length; i += 1) for (let k = i + 1; k < list.length; k += 1) yield [list[i] as EntityId, list[k] as EntityId]; }
const some = (holds: (e: Evening, id: EntityId) => boolean, params: (e: Evening, id: EntityId) => Record<string, string | number> = () => ({}), of: (e: Evening) => readonly EntityId[] = (e) => e.adults): Find =>
  (e) => { const id = of(e).find((x) => holds(e, x)); return id === undefined ? null : e.one(id, params(e, id)); };
/** Two who have worked beside each other on so many of the last days, and are such a pair. */
const beside = (days: number, holds: (e: Evening, a: EntityId, b: EntityId) => boolean): Find => (e) => first(e.watch.beside(e.day), ([a, b, n]) =>
  (n < days || !e.all.includes(a) || !e.all.includes(b) ? null : holds(e, a, b) ? e.two(a, b, { n }) : holds(e, b, a) ? e.two(b, a, { n }) : null));
const grudge = (e: Evening, a: EntityId, b: EntityId): boolean => e.ties(a)?.grudges.some((g) => g.id === b && g.untilTick > e.tick) === true;
const known = (e: Evening, how: string, days: number): Find => some((x, id) => { const c = x.came(id); return c?.how === how && c.days >= days; }, (x, id) => ({ n: x.came(id)?.days ?? 0 }), () => e.all);

/**
 * The lines by their ids (their words are in `QUIET_WORDS`, their keys in the log `announce.quiet.<id>`), each with what makes it true. Those of one day alone (`DAYS_OWN`) come
 * before the others.
 */
export const QUIET_LINES: Readonly<Record<string, Find>> = Object.freeze({
  // Out of doors, and not.
  since_snow: some((e, id) => e.season === 'winter' && dayOfSeasonOf(e.tick) >= 10 && under(e, id) >= dayOfSeasonOf(e.tick)),
  no_sky: some((e, id) => e.season !== 'winter' && under(e, id) >= 28, (e, id) => ({ n: under(e, id) })),
  child_inside: some((e, id) => under(e, id) >= 14, (e, id) => ({ n: under(e, id), age: e.age(id) }), (e) => e.kids),
  rain: some((e, id) => e.today(id).rain >= 4, (e, id) => ({ n: e.today(id).rain })),
  snow: some((e, id) => e.today(id).snow >= 4, (e, id) => ({ n: e.today(id).snow })),
  heat: some((e, id) => e.today(id).heat >= 4, (e, id) => ({ n: e.today(id).heat })),
  // At work.
  beside: beside(3, (e, a, b) => !e.friends(a).includes(b) && !grudge(e, a, b) && !grudge(e, b, a)),
  beside_friends: beside(3, (e, a, b) => e.friends(a).includes(b)),
  beside_grudge: beside(1, (e, a, b) => grudge(e, a, b)),
  beside_tidy: beside(2, (e, a, b) => e.trait(a, 'tidy') && e.trait(b, 'messy')),
  alone: some((e, id) => !e.trait(id, 'gregarious') && !e.trait(id, 'solitary') && lonely(e, id) >= 3, (e, id) => ({ n: lonely(e, id) })),
  alone_gregarious: some((e, id) => e.trait(id, 'gregarious') && lonely(e, id) >= 2, (e, id) => ({ n: lonely(e, id) })),
  alone_solitary: some((e, id) => e.trait(id, 'solitary') && lonely(e, id) >= 2, (e, id) => ({ n: lonely(e, id) })),
  midnight: (e) => { const at = e.watch.midnight(e.day).filter((id) => e.adults.includes(id)); return at.length === 1 && e.all.length >= 5 ? e.one(at[0]) : null; },
  idle: some((e, id) => e.today(id).idle >= 9 && e.today(id).work === 0 && !e.trait(id, 'restless'), (e, id) => ({ n: e.today(id).idle })),
  idle_restless: some((e, id) => e.today(id).idle >= 8 && e.trait(id, 'restless')),
  carries: some((e, id) => e.watch.running(id, e.day, (d) => d.carry >= 4 && d.kinds.size === 1) >= 3, (e, id) => ({ n: e.watch.running(id, e.day, (d) => d.carry >= 4 && d.kinds.size === 1) })),
  digs: some((e, id) => dug(e, id) >= 3, (e, id) => ({ n: dug(e, id) })),
  thane_carries: some((e, id) => e.dwarves.titles(id).includes('thane') && e.today(id).carry >= 3),
  slayer_carries: (e) => first(e.adults, (id) => { const kill = e.deed(id, 'kill'); if (kill === undefined || kill[1] === '' || kill[0] >= e.day - 5 || e.today(id).carry < 3) return null; return e.one(id, { a_foe: a(e, foe(e, kill[1])), when: e.when(kill[0]) }); }),
  scarred_works: some((e, id) => (health(e)?.permanent(id).length ?? 0) > 0 && e.today(id).work >= 8),
  mended: some((e, id) => { const d = e.deed(id, 'healed'); return d !== undefined && e.day - d[0] >= 3 && e.day - d[0] <= 14 && e.today(id).work >= 4; }),
  // What they can do.
  best_at: (e) => first(e.adults, (id) => { const s = e.skills(id)[0]; if (s === undefined || s.level < 8) return null; const second = e.adults.filter((o) => o !== id).map((o) => ({ o, n: e.dwarves.skill(o, s.id) })).sort((x, y) => y.n - x.n)[0]; return second === undefined || second.n < 1 || second.n > s.level - 4 ? null : e.two(id, second.o, { skill: s.name }); }),
  as_good: (e) => first(pairsOf(e.adults), ([x, y]) => { const [s, t] = [e.skills(x)[0], e.skills(y)[0]]; return s === undefined || t === undefined || s.id !== t.id || s.level !== t.level || s.level < 5 ? null : e.two(x, y, { skill: s.name }); }),
  one_thing: some((e, id) => { const s = e.skills(id); return (s[0]?.level ?? 0) >= 6 && (s[1]?.level ?? 0) <= 1; }, (e, id) => ({ skill: e.skills(id)[0]?.name ?? '' })),
  many_things: some((e, id) => e.skills(id).filter((s) => s.level >= 2).length >= 7, (e, id) => ({ n: e.skills(id).filter((s) => s.level >= 2).length })),
  // Among themselves.
  no_friend: (e) => first(e.adults, (id) => { if (e.friends(id).length > 0 || (e.came(id)?.days ?? 0) < 28) return null; const near1 = (e.ties(id)?.talkCount ?? []).filter(([o]) => e.adults.includes(o)).sort((x, y) => y[1] - x[1])[0]; return near1 === undefined || near1[1] < 5 ? null : e.two(id, near1[0]); }),
  one_friend: (e) => first(e.adults, (id) => { const f = e.friends(id); const other = f[0] ?? 0; return f.length !== 1 || e.friends(other).length < 4 ? null : e.two(id, other, { n: e.friends(other).length }); }),
  only_two: (e) => first(e.adults, (id) => { const f = e.friends(id); const other = f[0] ?? 0; return f.length !== 1 || e.friends(other).length !== 1 ? null : e.two(id, other); }),
  most_friends: (e) => { const by = e.adults.map((id) => ({ id, n: e.friends(id).length })).sort((x, y) => y.n - x.n); return (by[0]?.n ?? 0) >= 5 && by[0]?.n !== by[1]?.n ? e.one(by[0]?.id, { n: by[0]?.n ?? 0 }) : null; },
  not_speaking: (e) => first(e.adults, (id) => { const g = e.adults.find((o) => grudge(e, id, o) && !grudge(e, o, id)); return g === undefined ? null : e.two(id, g); }),
  neither_speaking: (e) => first(pairsOf(e.adults), ([x, y]) => (grudge(e, x, y) && grudge(e, y, x) ? e.two(x, y) : null)),
  same_day: (e) => first(pairsOf(e.adults), ([x, y]) => { const [c, d] = [e.came(x), e.came(y)]; return c === undefined || d === undefined || c.day !== d.day || c.days < 28 || c.how === 'first' || c.how === 'known' || !e.friends(x).includes(y) ? null : e.two(x, y); }),
  saved: (e) => first(e.adults, (id) => { const d = e.deed(id, 'saved'); const other = d === undefined ? undefined : e.adults.find((o) => o !== id && e.name(o) === d[1]); return d === undefined || other === undefined || e.day - d[0] < 7 ? null : e.two(id, other, { when: e.when(d[0]) }); }),
  // Names.
  two_of_a_name: (e) => first(pairsOf(e.all), ([x, y]) => (e.given(x) === e.given(y) && e.given(x) !== '' ? e.two(x, y, { given: e.given(x) }) : null)),
  name_again: (e) => first(e.all, (id) => { const c = e.came(id); const dead = e.buildings.hallDead().find((d) => d.died !== undefined && c !== undefined && dayIndexOf(d.died) < c.day && d.name.split(' ')[0] === e.given(id)); return dead === undefined ? null : e.one(id, { given: e.given(id), dead: dead.name }); }),
  same_house: (e) => first(pairsOf(e.adults), ([x, y]) => { const last = (id: EntityId): string => e.name(id).split(' ').slice(1).join(' '); return last(x) === '' || last(x) !== last(y) || e.ties(x)?.spouse === y ? null : e.two(x, y, { house: last(x) }); }),
  // The dead.
  two_places: (e) => first(e.adults, (id) => { const lost = morale(e)?.mourned(id).find((d) => { const row = e.buildings.hallDead().find((r) => r.id === d); return row?.buried === true && row.died !== undefined && e.tick - row.died >= 5 * TICKS_PER_DAY; }); return lost === undefined ? null : e.one(id, { dead: e.buildings.deadName(lost) }); }),
  sits_with: (e) => first(e.adults, (id) => { const v = e.deed(id, 'visit'); return v === undefined || v[2] < 2 || e.day - v[0] > 6 ? null : e.one(id, { dead: v[1], n: v[2] }); }),
  year_dead: (e) => { const row = e.buildings.hallDead().find((d) => d.buried && d.died !== undefined && e.day - dayIndexOf(d.died) > 0 && (e.day - dayIndexOf(d.died)) % DAYS_PER_YEAR === 0); return row === undefined ? null : { who: [], params: { dead: row.name, n: (e.day - dayIndexOf(row.died ?? 0)) / DAYS_PER_YEAR } }; },
  nobody_died: (e) => { const last = Math.max(-1, ...e.buildings.hallDead().map((d) => (d.died === undefined ? e.day : dayIndexOf(d.died)))); return last < 0 || e.day - last < 56 ? null : { who: [], params: { n: e.day - last } }; },
  wears_dead: (e) => first(e.adults, (id) => { for (const item of e.worn(id)) { const dead = e.buildings.hallDead().find((d) => d.id === item.crafterId && d.id !== 0); if (dead !== undefined) return e.one(id, { thing: e.thing(item), dead: dead.name }); } return null; }),
  chairs_of_dead: (e) => { const count = new Map<EntityId, number>(); for (const b of e.buildings.byType('chair')) { const by = e.env.readers.entities.get(e.env.readers.entities.get(b, C.Building)?.itemId ?? 0, C.Item)?.crafterId ?? 0; if (by !== 0) count.set(by, (count.get(by) ?? 0) + 1); } const row = e.buildings.hallDead().find((d) => (count.get(d.id) ?? 0) >= 1); return row === undefined ? null : { who: [], params: { dead: row.name, n: count.get(row.id) ?? 0 } }; },
  still_here: (e) => { const ghost = e.dwarves.lingerers()[0]; const day = ghost === undefined ? 0 : dayIndexOf(e.env.readers.entities.get(ghost, C.Lingering)?.since ?? e.tick); const who = ghost === undefined ? undefined : e.adults.find((id) => e.trait(id, 'brave')); return ghost === undefined || who === undefined || e.day - day < 7 ? null : e.one(who, { dead: e.name(ghost), n: e.day - day }); },
  // How they came.
  under_table: (e) => known(e, 'guest.thane', 28)(e),
  for_a_grave: (e) => known(e, 'guest.kin', 28)(e),
  out_of_snow: (e) => known(e, 'traveller', 20)(e),
  came_year: some((e, id) => { const c = e.came(id); return c !== undefined && c.how !== 'first' && c.days > 0 && c.days % DAYS_PER_YEAR === 0; }, (e, id) => ({ n: (e.came(id)?.days ?? 0) / DAYS_PER_YEAR }), (e) => e.all),
  newcomer: some((e, id) => { const c = e.came(id); return c !== undefined && c.days >= 6 && c.days <= 20 && e.day >= 28; }, (e, id) => ({ n: e.came(id)?.days ?? 0 })),
  last_of_wagon: (e) => { const left = e.all.filter((id) => e.came(id)?.how === 'first'); return left.length === 1 && e.day >= 56 ? e.one(left[0]) : null; },
  few_of_wagon: (e) => { const left = e.all.filter((id) => e.came(id)?.how === 'first'); return left.length >= 2 && left.length <= 4 && e.day >= 56 ? { who: left, params: { list: listText(e.env.strings, left.map((id) => e.name(id)), 'and'), n: left.length } } : null; },
  // Small ones and old ones.
  only_child: (e) => (e.kids.length === 1 && e.adults.length >= 5 ? e.one(e.kids[0], { n: e.adults.length }) : null),
  nearly_grown: some((e, id) => e.age(id) === ADULT_AGE_YEARS - 1 && e.season === 'winter', undefined, (e) => e.kids),
  children: (e) => (e.kids.length >= 3 ? { who: [], params: { n: e.kids.length } } : null),
  oldest: (e) => { const by = [...e.adults].sort((x, y) => e.age(y) - e.age(x)); return by.length >= 5 && e.age(by[0] as EntityId) >= 55 && e.age(by[0] as EntityId) > e.age(by[1] as EntityId) ? e.one(by[0], { age: e.age(by[0] as EntityId) }) : null; },
  youngest: (e) => { const by = [...e.adults].sort((x, y) => e.age(x) - e.age(y)); return by.length >= 5 && e.age(by[0] as EntityId) <= 20 && e.age(by[0] as EntityId) < e.age(by[1] as EntityId) ? e.one(by[0], { age: e.age(by[0] as EntityId) }) : null; },
  // Animals.
  pet_near: some((e, id) => e.today(id).petNear >= 8 && e.pet(id) !== '', (e, id) => ({ pet: e.pet(id) }), (e) => e.all),
  pet_far: some((e, id) => e.today(id).petFar >= 10 && e.pet(id) !== '', (e, id) => ({ pet: e.pet(id) }), (e) => e.all),
  many_pets: some((e, id) => pets(e, id) >= 3, (e, id) => ({ n: pets(e, id) }), (e) => e.all),
  no_pet: (e) => { const none = e.adults.filter((id) => pets(e, id) === 0); return none.length === 1 && e.adults.length >= 5 ? e.one(none[0]) : null; },
  // Rooms and things.
  no_room: some((e, id) => e.buildings.bedroomOf(id) === 0 && (e.came(id)?.days ?? 0) >= 28 && e.adults.filter((o) => e.buildings.bedroomOf(o) === 0).length >= 3),
  finer_than_thane: (e) => { const thane = e.dwarves.holder('thane'); return thane === 0 || !e.all.includes(thane) || e.tier(thane) < 0 ? null : e.one(e.adults.find((id) => e.tier(id) > e.tier(thane))); },
  best_room: (e) => { const by = e.adults.map((id) => ({ id, n: e.tier(id) })).sort((x, y) => y.n - x.n); return (by[0]?.n ?? 0) >= 3 && by[0]?.n !== by[1]?.n && !e.dwarves.titles(by[0]?.id ?? 0).includes('thane') ? e.one(by[0]?.id, { tier: e.tierWord(by[0]?.n ?? 0) }) : null; },
  ascetic_room: some((e, id) => e.trait(id, 'ascetic') && e.tier(id) >= 3, (e, id) => ({ tier: e.tierWord(e.tier(id)) })),
  wears: (e) => first(e.adults, (id) => { for (const item of e.worn(id)) if (item.crafterId !== id && e.adults.includes(item.crafterId)) return e.two(id, item.crafterId, { thing: e.thing(item) }); return null; }),
  bed_by: (e) => first(e.adults, (id) => { const room = e.buildings.bedroomOf(id); const bed = room === 0 ? undefined : e.buildings.zone(room)?.tiles.map((t) => e.buildings.at(t)).find((b) => b !== 0 && e.buildings.get(b)?.typeId === 'bed'); const by = bed === undefined ? 0 : e.env.readers.entities.get(e.env.readers.entities.get(bed, C.Building)?.itemId ?? 0, C.Item)?.crafterId ?? 0; return by === 0 || by === id || !e.adults.includes(by) ? null : e.two(id, by); }),
  likes: (e) => first(e.adults, (id) => { const m = liked(e, id); const n = m === undefined ? 0 : stock(e, m.index); return m === undefined || n < 5 ? null : e.one(id, { what: m.name, n }); }),
  likes_none: (e) => first(e.adults, (id) => { const m = liked(e, id); return m === undefined || stock(e, m.index) > 0 ? null : e.one(id, { what: m.name }); }),
  // Arms and offices.
  no_foe_yet: some((e, id) => e.soldier(id) && e.env.readers.has('24') && !e.env.readers.of<LegendReader>('24').kills().some((k) => k.name === e.name(id)) && e.day >= 56 && (e.came(id)?.days ?? 0) >= 28),
  timid_soldier: some((e, id) => e.soldier(id) && e.trait(id, 'timid')),
  greedy_broker: some((e, id) => e.trait(id, 'greedy') && e.dwarves.titles(id).includes('broker')),
  kind_medic: some((e, id) => e.trait(id, 'sensitive') && e.dwarves.titles(id).includes('chief_medic')),
  was_thane: some((e, id) => e.deed(id, 'thane') !== undefined && !e.dwarves.titles(id).includes('thane')),
  masterwork: (e) => first(e.adults, (id) => { const d = e.deed(id, 'masterwork'); return d === undefined || e.day - d[0] < 14 ? null : e.one(id, { a_thing: a(e, itemName(e.env.registry, e.env.strings, d[1])), when: e.when(d[0]) }); }),
  artifact: (e) => first(e.adults, (id) => { const d = e.deed(id, 'artifact'); return d === undefined || e.day - d[0] < 14 ? null : e.one(id, { what: d[1] }); }),
  embers: (e) => first(e.adults, (id) => { const d = e.deed(id, 'embers'); return d === undefined || e.day - d[0] < 14 ? null : e.one(id); }),
  // Moods and natures.
  glad: some((e, id) => (morale(e)?.mood(id) ?? 0) >= 88),
  spirits: some((e, id) => e.dwarves.isTipsy(id)),
  solitary_crowd: some((e, id) => e.trait(id, 'solitary') && e.all.length >= 20 && (e.came(id)?.days ?? 0) >= DAYS_PER_YEAR, (e) => ({ n: e.all.length })),
});
/** The lines that are true of this day alone, or seldom: they go before the others. */
const DAYS_OWN: ReadonlySet<string> = new Set(['year_dead', 'came_year', 'midnight', 'beside_grudge', 'beside_tidy', 'sits_with', 'name_again', 'last_of_wagon', 'under_table', 'slayer_carries', 'heat', 'snow', 'nearly_grown', 'two_places']);

/** Whole days under the ground, as 10 counts them. */
const under = (e: Evening, id: EntityId): number => e.env.readers.entities.get(id, C.Brain)?.daysUnderground ?? 0;
const lonely = (e: Evening, id: EntityId): number => e.watch.running(id, e.day, (d) => d.work >= DAYS_WORK && d.alone === d.work);
const dug = (e: Evening, id: EntityId): number => e.watch.running(id, e.day, (d) => d.work >= DAYS_WORK && [...d.kinds].every((k) => k === 'dig' || k === 'channel' || k === 'carve_stairs'));
const pets = (e: Evening, id: EntityId): number => (e.ties(id)?.pets ?? []).filter((p) => e.env.readers.entities.alive(p)).length;
const a = (e: Evening, noun: string): string => withArticle(e.env.strings, noun);
const foe = (e: Evening, species: string): string => (e.env.registry.table<{ id: string; name: string }>('creatures').byId(species)?.name ?? species.replace(/_/g, ' ')).toLowerCase();
const health = (e: Evening): HealthReader | undefined => (e.env.readers.has('17') ? e.env.readers.of<HealthReader>('17') : undefined);
const morale = (e: Evening): MoraleReader | undefined => (e.env.readers.has('15') ? e.env.readers.of<MoraleReader>('15') : undefined);
/** The first material a dwarf likes. */
function liked(e: Evening, id: EntityId): { readonly name: string; readonly index: number } | undefined {
  const likes = e.env.registry.table<{ id: string; material?: string }>('likes');
  const materials = e.env.registry.table<{ id: string; name: string }>('materials');
  const m = (e.env.readers.entities.get(id, C.Personality)?.likes ?? []).map((l) => likes.byIndex(l)?.material).find((x): x is string => x !== undefined && materials.has(x));
  return m === undefined ? undefined : { name: (materials.byId(m)?.name ?? m).toLowerCase(), index: materials.index(m) };
}
const stock = (e: Evening, material: number): number => (e.env.readers.has('13') ? e.env.readers.of<ItemsReader>('13').countAvailable({ materialId: material }) : 0);

/** Nothing is going on: no raid, no alert, nobody hurt or lying unburied, nobody away or at the door, and no evening kept. */
export function hallIsCalm(readers: ReaderSet): boolean {
  if (!readers.has('10') || !readers.has('14') || raidOnMap(readers)) return false;
  const dwarves = readers.of<DwarvesReader>('10');
  if (dwarves.list().length === 0 || dwarves.away().length > 0 || dwarves.feasting() !== null || dwarves.embers() !== null) return false;
  const [winter, autumn] = [dwarves.midwinter(), dwarves.harvest()];
  if ((winter?.state === 'called' && winter.days <= 1) || (autumn?.state === 'called' && autumn.days <= 1)) return false;
  if (readers.has('16') && readers.of<CombatReader>('16').alert() !== 'calm') return false;
  if (readers.has('17')) { const h = readers.of<HealthReader>('17'); if (dwarves.list().some((id) => h.isPatient(id) || !h.isConscious(id) || h.needsTreatment(id).length > 0)) return false; }
  if (readers.has('13') && readers.of<ItemsReader>('13').unburiedDead(readers.calendar.tick)) return false;
  if (readers.has('21')) { const i = readers.of<Partial<ImmigrationReader>>('21'); if ((i.traveller?.() ?? null) !== null || (i.guest?.() ?? null) !== null) return false; }
  return true;
}

/** A line of the log that is news: not one of these, not an alert that stands day after day. */
function newsSince(lines: readonly LogLine[], names: readonly string[], tick: number): boolean {
  for (let k = lines.length - 1; k >= 0; k -= 1) {
    const line = lines[k] as LogLine;
    const days = (tick - line.tick) / TICKS_PER_DAY;
    if (days >= QUIET_AFTER_DAYS) return false;
    if (line.key?.startsWith('announce.quiet.') === true) continue;
    if (line.severity === 'danger') return true;
    if (line.severity === 'alert' && days < QUIET_ALERT_DAYS && (line.days ?? 1) <= 1 && !((line.key ?? '') in LOG_STANDING_ALERTS)) return true;
    if (names.some((name) => name !== '' && line.text.includes(name))) return true;
  }
  return false;
}

export interface QuietLine { readonly id: string; readonly text: string; readonly who: readonly EntityId[] }

/** Every line that holds this evening, whatever was told: for the choice, and for the tests. */
export function quietLinesNow(env: Env, watch: DayWatch, may: (id: string) => boolean = () => true): QuietLine[] {
  const e = new Evening(env, watch);
  return Object.entries(QUIET_LINES).flatMap(([id, find]) => {
    const said = may(id) ? find(e) : null;
    return said === null ? [] : [{ id, text: fill(QUIET_WORDS[id] ?? '', said.params), who: said.who }];
  });
}

/**
 * The evening's line, or null: at `QUIET_HOUR`, when the hall is calm, nobody has been news for `QUIET_AFTER_DAYS` and the
 * last of these is `QUIET_EVERY_DAYS` old. Never one told within `QUIET_AGAIN_DAYS`, nor of one named within `QUIET_NAME_DAYS`;
 * where only such are true, nothing is said.
 */
export function quietEvening(env: Env, watch: DayWatch, memory: QuietMemory, lines: readonly LogLine[], seed = ''): QuietLine | null {
  const { readers } = env;
  const tick = readers.calendar.tick;
  const day = dayIndexOf(tick);
  if (hourOf(tick) !== QUIET_HOUR || day < QUIET_AFTER_DAYS || (memory.last >= 0 && day - memory.last < QUIET_EVERY_DAYS) || !hallIsCalm(readers)) return null;
  const names = readers.of<DwarvesReader>('10').list().map((id) => readers.entities.get(id, C.Creature)?.name ?? '');
  if (newsSince(lines, names, tick)) return null;
  for (const [id, at] of Object.entries(memory.told)) if (day - at >= QUIET_AGAIN_DAYS) delete memory.told[id];
  for (const [id, at] of Object.entries(memory.named)) if (day - at >= QUIET_NAME_DAYS) delete memory.named[id];
  const fit = quietLinesNow(env, watch, (id) => memory.told[id] === undefined).filter((l) => l.who.every((id) => memory.named[id] === undefined));
  const best = fit.filter((l) => DAYS_OWN.has(l.id));
  const pool = best.length > 0 ? best : fit;
  if (pool.length === 0) return null;
  const line = pool[hashString(`${seed}:${day}`) % pool.length] as QuietLine;
  memory.told[line.id] = day;
  for (const id of line.who) memory.named[id] = day;
  memory.last = day;
  return line;
}
