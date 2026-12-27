/**
 * 24 § Inspection, What the hall tells of him: what each dwarf has done and been through, as the log told it, kept in a few
 * words a dwarf with the UI's state and saved. No system reads it, so the world's hash knows nothing of it. The card of a
 * dwarf, the epitaphs, the legend's *Remembered* and the Night of Names tell from it.
 */
import { dayIndexOf, SEASON_NAMES, seasonOf, yearOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';

import type { GameEvent } from '@core/events';
import type { EntityReader, ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { momentOf } from '@systems/legend/moments';
import type { LegendReader } from '@systems/legend';
import type { SortiesReader } from '@systems/sorties';
import { isWeaponSkill } from '@systems/workshops/professions';
import { numberWord, sceneWords } from './carvings';
import { PERSON_DEAD, PERSON_DEEDS, PERSON_LINES } from './constants';
import { placeCalled } from './place-lines';
import type { Strings } from './strings';

/** Names kept of a deed done for several (whom he carried home). */
const NAMES_KEPT = 2;
/** What a deed must weigh to stand on a coffin when the words for its dwarf's nature are used up. */
const TAIL_WEIGHT = 40;
/** A moment of the journal is this event's when it is no older. */
const SAME_MOMENT_TICKS = 10;

/** Each kind of deed and its weight: the heavier are told, and kept, before the lighter. */
export const DEED_WEIGHT = {
  captive: 95, artifact: 90, thane: 88, buried: 80, kill: 78, embers: 76, legendary: 74, barrow: 72, star: 71, bones: 70, hart: 69, saved: 68, limb: 66,
  adult: 64, names: 62, sortie: 61, blast: 60, visit: 58, spit: 57, fall: 55, study: 54, masterwork: 52, broke: 50, meals: 49, brew: 48, metal: 48, hunt: 47,
  grove: 46, fossil: 45, bats: 44, best: 43, fish: 42, vein: 40, wake: 34, healed: 30,
} as const;
export type DeedKind = keyof typeof DEED_WEIGHT;

/** Kinds that are news of the person each time, told together as one with their count. */
const COUNTED: ReadonlySet<DeedKind> = new Set<DeedKind>(['buried', 'saved', 'names', 'sortie', 'visit', 'spit', 'masterwork', 'hunt', 'best', 'wake', 'kill']);
/** Kinds told only of who was first in the hall. */
const HALL_FIRST: ReadonlySet<DeedKind> = new Set<DeedKind>(['metal', 'brew', 'meals', 'study', 'vein', 'bats']);

/** A deed: its kind, its day, what it names (ids stay ids) and how many. Written as an array, for a save's size. */
export type Deed = readonly [kind: DeedKind, day: number, what?: string | undefined, n?: number | undefined];
/** How a dwarf came: `first` with the wagon, a wave, a guest; `known`: an older save knows the day alone. */
export type Came = readonly [how: string, day: number, what?: string | undefined, n?: number | undefined];

export interface PersonRecord { came?: Came; deeds: Deed[] }
/** What an epitaph and the Night of Names need: the best craft, the three traits, the weightiest deed, Thane, the last of the first. */
export interface DeadRecord { craft?: string; traits?: string[]; deed?: Deed; thane?: true; last?: true }
export interface PersonsMemory { of: Record<string, PersonRecord>; dead: Record<string, DeadRecord>; /** The save has been read for what its older records tell. */ begun: boolean }

export const freshPersons = (): PersonsMemory => ({ of: {}, dead: {}, begun: false });

const isDeed = (x: unknown): x is Deed => Array.isArray(x) && typeof x[0] === 'string' && x[0] in DEED_WEIGHT && typeof x[1] === 'number';
const tidy = <T extends readonly unknown[]>(row: T): T => { let n = row.length; while (n > 0 && row[n - 1] === undefined) n -= 1; return row.slice(0, n).map((x) => x ?? '') as unknown as T; };

/** Read tolerantly from a save; also a copy. */
export function readPersons(saved: unknown): PersonsMemory {
  const from = (saved ?? {}) as { of?: Record<string, unknown>; dead?: Record<string, unknown>; begun?: unknown };
  const out = freshPersons();
  out.begun = from.begun === true;
  for (const [id, r] of Object.entries(from.of ?? {})) {
    const row = r as { came?: unknown; deeds?: unknown };
    const came = Array.isArray(row?.came) && typeof row.came[0] === 'string' && typeof row.came[1] === 'number' ? (tidy(row.came) as unknown as Came) : undefined;
    out.of[id] = { ...(came === undefined ? {} : { came }), deeds: (Array.isArray(row?.deeds) ? row.deeds : []).filter(isDeed).map((d) => tidy(d)) };
  }
  for (const [id, r] of Object.entries(from.dead ?? {})) {
    const row = (r ?? {}) as Record<string, unknown>;
    out.dead[id] = {
      ...(typeof row['craft'] === 'string' ? { craft: row['craft'] } : {}),
      ...(Array.isArray(row['traits']) ? { traits: row['traits'].filter((t): t is string => typeof t === 'string') } : {}),
      ...(isDeed(row['deed']) ? { deed: tidy(row['deed']) } : {}),
      ...(row['thane'] === true ? { thane: true } : {}), ...(row['last'] === true ? { last: true } : {}),
    };
  }
  return out;
}

/** The best craft of a dwarf by its profession's word ("Mason"); a fighter who knows none is what his weapon makes him; '' for a child or one of no skill. */
export function craftOf(entities: EntityReader, registry: Registry, id: EntityId): string {
  const levels = entities.get(id, C.Skills)?.level;
  if (levels === undefined) return '';
  const table = registry.table<{ id: string; profession: string | null; military: string | null; labor?: string | null }>('skills');
  let best = { word: '', level: 0, craft: false };
  for (let s = 1; s <= table.size; s += 1) {
    const row = table.byIndex(s);
    const level = levels[s] ?? 0;
    if (row === undefined || level === 0) continue;
    const craft = !isWeaponSkill(row);
    const word = craft ? row.profession : row.military;
    if (word === null || word === undefined || (best.craft && !craft)) continue;
    if ((craft && !best.craft) || level > best.level) best = { word, level, craft };
  }
  return best.word;
}

const heaviest = (deeds: readonly Deed[]): Deed | undefined => deeds.reduce<Deed | undefined>((best, d) => (best === undefined || DEED_WEIGHT[d[0]] >= DEED_WEIGHT[best[0]] ? d : best), undefined);

const kept = new WeakMap<ReaderSet, Persons>();
/** What the hall knows of its persons, for the panels that draw with these readers; undefined where nobody keeps it (a tale, a test). */
export function personsOf(readers: ReaderSet): Persons | undefined { return kept.get(readers); }

export class Persons {
  /** The crafts and traits of the living as of today, for the one who dies before the day is out (not saved). */
  private readonly alive = new Map<EntityId, { craft: string; traits: string[] }>();

  constructor(private readonly registry: Registry, private readonly memory: () => PersonsMemory, private readonly founders: () => readonly EntityId[] = () => []) {}

  of(id: EntityId): PersonRecord | undefined { return this.memory().of[id]; }
  dead(id: EntityId): DeadRecord | undefined { return this.memory().dead[id]; }

  /** Take these readers: from now on the panels that draw with them tell from this memory. An older save's memory begins with what its other records tell. */
  attach(readers: ReaderSet): void {
    if (kept.get(readers) === this && this.memory().begun) return;
    kept.set(readers, this);
    if (!this.memory().begun) this.begin(readers);
    this.look(readers);
  }

  private look(readers: ReaderSet): void {
    if (!readers.has('10')) return;
    this.alive.clear();
    const dwarves = readers.of<DwarvesReader>('10');
    for (const id of [...dwarves.list(), ...dwarves.away()]) this.alive.set(id, this.natureOf(readers, id));
  }

  private natureOf(readers: ReaderSet, id: EntityId): { craft: string; traits: string[] } {
    const table = this.registry.table<{ id: string }>('personality');
    return { craft: craftOf(readers.entities, this.registry, id), traits: (readers.entities.get(id, C.Personality)?.traits ?? []).flatMap((t) => table.byIndex(t)?.id ?? []) };
  }

  /**
   * A save from before the memory was kept: who came with the wagon and on what day the others came, and those moments of the
   * hall and tallies of its kills that name them. Whom they carried, sat with or came with is not known, and is not told.
   */
  private begin(readers: ReaderSet): void {
    const memory = this.memory();
    memory.begun = true;
    if (!readers.has('10') || !readers.has('24')) return;
    const dwarves = readers.of<DwarvesReader>('10');
    const legend = readers.of<LegendReader>('24');
    const founders = this.founders();
    const deedsOf = (name: string): Deed[] => {
      const rec: PersonRecord = { deeds: [] };
      for (const m of legend.moments?.() ?? []) if (m.who === name && m.k in DEED_WEIGHT) add(rec, [m.k as DeedKind, dayIndexOf(m.t), m.what, COUNTED.has(m.k as DeedKind) ? undefined : m.n]);
      const kills = legend.kills().find((k) => k.name === name)?.count ?? 0;
      const at = rec.deeds.findIndex((d) => d[0] === 'kill');
      const last = rec.deeds[at];
      if (kills > 0) rec.deeds.splice(at < 0 ? 0 : at, at < 0 ? 0 : 1, tidy(['kill', last?.[1] ?? 0, last?.[2] ?? '', Math.max(kills, last?.[3] ?? 1)]));
      return rec.deeds;
    };
    for (const id of [...dwarves.list(), ...dwarves.away()]) {
      const day = legend.cameOn?.(id);
      const came: Came | undefined = founders.includes(id) ? ['first', 0] : day === undefined ? undefined : ['known', dayIndexOf(day)];
      const deeds = deedsOf(readers.entities.get(id, C.Creature)?.name ?? '');
      if (came !== undefined || deeds.length > 0) memory.of[id] = { ...(came === undefined ? {} : { came }), deeds };
    }
    if (!readers.has('14')) return;
    const remembered = readers.of<BuildingsReader>('14').remembered();
    for (const entry of remembered) {
      const deeds = deedsOf(entry.name);
      const deed = heaviest(deeds.filter((d) => d[0] !== 'thane' && d[0] !== 'kill'));
      memory.dead[entry.dwarfId] = { ...(deed === undefined ? {} : { deed }), ...(deeds.some((d) => d[0] === 'thane') ? { thane: true } : {}) };
    }
    // The last of the first seven, when all of them lie where we know of it.
    const first = remembered.filter((e) => founders.includes(e.dwarfId) && e.facts !== undefined);
    if (founders.length > 1 && first.length === founders.length) {
      const last = first.reduce((a, b) => ((b.facts?.tick ?? 0) > (a.facts?.tick ?? 0) ? b : a));
      memory.dead[last.dwarfId] = { ...memory.dead[last.dwarfId], last: true };
    }
  }

  private add(id: EntityId, deed: Deed): void {
    const memory = this.memory();
    add((memory.of[id] ??= { deeds: [] }), deed);
  }

  /** A tick's events, once their tick is over. Returns the name of the last of the first seven, when it is they who died. */
  onEvents(events: readonly GameEvent[], readers: ReaderSet): string | null {
    let last: string | null = null;
    for (const event of events) {
      if (event.type === 'CreatureDied') last = this.died(event, readers) ?? last;
      else this.note(event, readers, events);
      if (event.type === 'DayPassed' || event.type === 'ImmigrantsArrived' || event.type === 'Embarked') this.look(readers);
    }
    return last;
  }

  private died(event: GameEvent, readers: ReaderSet): string | null {
    const e = event as unknown as Record<string, unknown>;
    const id = Number(e['id'] ?? 0);
    const memory = this.memory();
    if (e['faction'] !== 'fortress' || Number(e['species']) !== this.registry.table('creatures').index('dwarf')) return null;
    const nature = readers.entities.has(id, C.Skills) ? this.natureOf(readers, id) : this.alive.get(id);
    const deeds = memory.of[id]?.deeds ?? [];
    const deed = heaviest(deeds.filter((d) => d[0] !== 'thane' && d[0] !== 'kill'));
    const founders = this.founders();
    const living = readers.has('10') ? [...readers.of<DwarvesReader>('10').list(), ...readers.of<DwarvesReader>('10').away()] : [];
    const last = founders.length > 1 && founders.includes(id) && !founders.some((f) => f !== id && living.includes(f));
    memory.dead[id] = {
      ...(nature === undefined || nature.craft === '' ? {} : { craft: nature.craft }), ...(nature === undefined || nature.traits.length === 0 ? {} : { traits: nature.traits }),
      ...(deed === undefined ? {} : { deed }), ...(deeds.some((d) => d[0] === 'thane') ? { thane: true } : {}), ...(last ? { last: true } : {}),
    };
    delete memory.of[id];
    this.alive.delete(id);
    const over = Object.keys(memory.dead).length - PERSON_DEAD;
    // By id, not by age: an id is a number and an object holds those in order.
    for (const old of over > 0 ? Object.keys(memory.dead).slice(0, over) : []) delete memory.dead[old];
    return last ? String(e['name'] ?? '') : null;
  }

  private note(event: GameEvent, readers: ReaderSet, events: readonly GameEvent[]): void {
    const e = event as unknown as Record<string, unknown>;
    const tick = readers.calendar.tick;
    const day = dayIndexOf(tick);
    const num = (key: string): number => (typeof e[key] === 'number' ? (e[key] as number) : 0);
    const str = (key: string): string | undefined => (typeof e[key] === 'string' && e[key] !== '' ? (e[key] as string) : undefined);
    const nameOf = (id: EntityId): string | undefined => readers.entities.get(id, C.Creature)?.name;
    const ours = (id: EntityId): boolean => readers.entities.has(id, C.Brain) && readers.entities.get(id, C.Creature)?.faction === 'fortress' && readers.entities.has(id, C.Skills);
    switch (event.type as string) {
      case 'Embarked': for (const id of this.founders()) if (ours(id)) (this.memory().of[id] ??= { deeds: [] }).came = ['first', day]; return;
      case 'ImmigrantsArrived': {
        const ids = (e['ids'] as readonly EntityId[] | undefined) ?? [];
        const how = e['traveller'] === true ? 'traveller' : str('guest') !== undefined ? 'guest' : str('heard') !== undefined ? 'heard' : e['feast'] === true ? 'feast' : 'wave';
        const gone = how !== 'guest' ? undefined : events.find((g) => g.type === 'GuestGone' && (g as unknown as Record<string, unknown>)['deadName'] !== undefined) as unknown as Record<string, unknown> | undefined;
        for (const id of ids) {
          const child = readers.has('10') && readers.of<DwarvesReader>('10').isChild(id);
          const what = how === 'guest' ? [str('guest'), gone?.['deadName']].filter((x) => x !== undefined).join('|') : how === 'heard' ? str('heard') : undefined;
          (this.memory().of[id] ??= { deeds: [] }).came = tidy([child && how !== 'guest' ? 'child' : how, day, what, ids.length > 1 ? ids.length - 1 : undefined]);
        }
        return;
      }
      case 'StrangerFreed': if (num('dwarfId') !== 0) (this.memory().of[num('dwarfId')] ??= { deeds: [] }).came = tidy(['freed', day, str('place')]); return;
      case 'JobCompleted': {
        if (e['jobType'] !== 'bury' || !ours(num('workerId'))) return;
        const laid = events.find((b) => b.type === 'Buried' && (b as unknown as Record<string, unknown>)['coffinId'] === e['target']) as unknown as Record<string, unknown> | undefined;
        if (laid !== undefined) this.add(num('workerId'), ['buried', day, String(laid['name'])]);
        return;
      }
      case 'KillRecorded': {
        if (e['hostile'] !== true || e['hunted'] === true || !ours(num('killerId'))) return;
        const what = this.registry.table<{ id: string }>('creatures').byIndex(num('victimSpecies'))?.id;
        if (what !== undefined) this.kill(num('killerId'), what, day);
        return;
      }
      case 'Sat': if (str('wake') !== undefined && ours(num('id'))) this.add(num('id'), ['wake', day, str('wake')]); return;
      case 'SatWithTheDead': if (str('name') !== undefined && ours(num('dwarfId'))) this.add(num('dwarfId'), ['visit', day, str('name')]); return;
      case 'TreatmentDone': if (e['kind'] === 'stop_bleeding' && num('medicId') !== num('patientId') && ours(num('patientId')) && ours(num('medicId'))) this.add(num('medicId'), ['saved', day, nameOf(num('patientId'))]); return;
      case 'PatientHealed': if (ours(num('id'))) this.add(num('id'), ['healed', day]); return;
      case 'CaptiveReturned': this.add(num('dwarfId'), ['captive', day, str('place'), num('days')]); return;
      case 'SortieReturned': for (const id of (e['home'] as readonly EntityId[] | undefined) ?? []) if (ours(id)) this.add(id, ['sortie', day, str('place')]); return;
      case 'DwarfBecameAdult': if (ours(num('id'))) this.add(num('id'), ['adult', day]); return;
      case 'HarvestEvening': if (ours(num('best'))) this.add(num('best'), ['best', day]); return;
      default:
    }
    const moment = momentOf(event, { world: { entities: readers.entities }, tick } as unknown as TickContext, this.registry);
    if (moment?.who === undefined || !(moment.k in DEED_WEIGHT) || moment.k === 'kill') return;
    const kind = moment.k as DeedKind;
    // The id behind the moment's name: the event's own field that holds it.
    const id = ['dwarfId', 'id', 'byId', 'crafterId', 'makerId', 'hunterId', 'fisherId', 'finderId', 'readerId'].map(num).find((n) => n !== 0 && nameOf(n) === moment.who && ours(n));
    if (id === undefined) return;
    if (HALL_FIRST.has(kind)) {
      const first = readers.has('24') ? readers.of<LegendReader>('24').moments?.().find((m) => m.k === kind && (kind === 'vein' || kind === 'study' ? m.what === moment.what : true)) : undefined;
      if (first === undefined || first.who !== moment.who || tick - first.t > SAME_MOMENT_TICKS) return;
    }
    this.add(id, [kind, day, moment.what, COUNTED.has(kind) ? undefined : moment.n]);
  }

  /** A kill: the largest foe is the one that gets told, the latest of a size. */
  private kill(id: EntityId, what: string, day: number): void {
    const rec = (this.memory().of[id] ??= { deeds: [] });
    const at = rec.deeds.findIndex((d) => d[0] === 'kill');
    const old = rec.deeds[at];
    if (old === undefined) { add(rec, ['kill', day, what]); return; }
    const size = (sp: string | undefined): number => this.registry.table<{ id: string; size?: number }>('creatures').byId(sp ?? '')?.size ?? -1;
    const bigger = size(what) >= size(old[2]);
    rec.deeds.splice(at, 1);
    rec.deeds.push(['kill', bigger ? day : old[1], bigger ? what : old[2] ?? '', (old[3] ?? 1) + 1]);
  }
}

/** Add a deed to a record: one of a counted kind joins the one there, and the lightest goes when there are too many. */
function add(rec: PersonRecord, deed: Deed): void {
  const [kind, day, what] = deed;
  const at = COUNTED.has(kind) || kind === 'thane' || kind === 'healed' ? rec.deeds.findIndex((d) => d[0] === kind) : rec.deeds.findIndex((d) => d[0] === kind && d[2] === what);
  const old = rec.deeds[at];
  if (old !== undefined && !COUNTED.has(kind)) return;
  if (old !== undefined) {
    rec.deeds.splice(at, 1);
    // Of the dead: the same one sat with again is a visit more, another begins its own count.
    if (kind === 'visit') rec.deeds.push(tidy([kind, day, what, old[2] === what ? (old[3] ?? 1) + 1 : 1]));
    else {
      const names = kind === 'buried' ? [...(old[2] ?? '').split('|'), what ?? ''].slice(-NAMES_KEPT).join('|') : what;
      rec.deeds.push(tidy([kind, day, names, (old[3] ?? 1) + 1]));
    }
  } else rec.deeds.push(tidy(deed));
  if (rec.deeds.length <= PERSON_DEEDS) return;
  const least = rec.deeds.reduce((a, b) => (DEED_WEIGHT[b[0]] < DEED_WEIGHT[a[0]] ? b : a));
  rec.deeds.splice(rec.deeds.indexOf(least), 1);
}

export interface PersonEnv { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

/** "this spring", "last winter", "in the summer of Year 1". */
export function whenWords(strings: Strings, day: number, today: number): string {
  const tick = day * TICKS_PER_DAY;
  const now = today * TICKS_PER_DAY;
  const season = SEASON_NAMES[seasonOf(tick)] as string;
  if (yearOf(tick) === yearOf(now) && seasonOf(tick) === seasonOf(now)) return strings.get('ui.person.when.this', { season });
  return strings.get('ui.person.when.of', { season, year: yearOf(tick) });
}

/** One deed in words. `now`: whether its dwarf is the Thane today. */
export function deedText({ readers, registry, strings }: PersonEnv, deed: Deed): string {
  const [kind, day, what = '', n = 1] = deed;
  const when = whenWords(strings, day, dayIndexOf(readers.calendar.tick));
  const words = sceneWords(registry, strings, { k: kind, t: day, what, n }, '');
  const [one = '', two = ''] = what.split('|');
  const place = kind === 'captive' || kind === 'sortie' ? (readers.has('27') ? readers.of<SortiesReader>('27').seenPlace(what) : undefined) : undefined;
  const params = {
    ...words, when, n, one, two, last: two === '' ? one : two, more: n - 1,
    place: place === undefined ? strings.get('ui.sorties.somewhere') : placeCalled(strings, registry, place),
  };
  const many = kind === 'buried' && n === 2 ? 'two' : n > 1 && COUNTED.has(kind) ? 'many' : 'one';
  const bare = what === '' && strings.has(`ui.person.${kind}.bare`) ? 'bare' : many;
  return strings.get(strings.has(`ui.person.${kind}.${bare}`) ? `ui.person.${kind}.${bare}` : `ui.person.${kind}.one`, params);
}

/** How it came, in words; '' where that is not known. */
export function cameText({ readers, strings }: PersonEnv, came: Came | undefined): string {
  if (came === undefined) return '';
  const [how, day, what = '', n = 0] = came;
  const when = whenWords(strings, day, dayIndexOf(readers.calendar.tick));
  if (how === 'first') return strings.get('ui.person.came.first');
  if (how === 'guest') {
    const [kind = '', dead = ''] = what.split('|');
    const key = `ui.person.came.guest.${kind}${kind === 'kin' && dead === '' ? '.bare' : ''}`;
    return strings.get(strings.has(key) ? key : 'ui.person.came.guest', { when, dead });
  }
  const room = how === 'heard' && strings.has(`ui.zone.type.${what}`) ? strings.get(`ui.zone.type.${what}`).toLowerCase() : '';
  const key = how === 'heard' && room === '' ? 'wave' : how;
  const base = `ui.person.came.${key}`;
  const own = strings.has(base) ? base : 'ui.person.came.known';
  return strings.get(n === 0 && strings.has(`${own}.alone`) ? `${own}.alone` : own, { when, n, room, many: numberWord(strings, n + 1) });
}

/**
 * The card's lines, three to five where the hall has as many: the weightiest deeds, the newest first, who has it for a pet, and
 * last of all how it came. None for a creature the hall keeps nothing of.
 */
export function personLines(env: PersonEnv, id: EntityId): string[] {
  const persons = personsOf(env.readers);
  const rec = persons?.of(id);
  if (rec === undefined) return [];
  const pet = petLine(env, id);
  const came = cameText(env, rec.came);
  const room = PERSON_LINES - (came === '' ? 0 : 1) - (pet === '' ? 0 : 1);
  const thane = env.readers.has('10') && env.readers.of<DwarvesReader>('10').titles(id).includes('thane');
  const told = rec.deeds.map((d, k) => ({ d, k })).sort((a, b) => DEED_WEIGHT[b.d[0]] - DEED_WEIGHT[a.d[0]] || b.d[1] - a.d[1] || b.k - a.k).slice(0, room)
    .sort((a, b) => b.d[1] - a.d[1] || b.k - a.k);
  const lines = told.map(({ d }) => (d[0] === 'thane' && !thane
    ? env.strings.get('ui.person.thane.was', { when: whenWords(env.strings, d[1], dayIndexOf(env.readers.calendar.tick)) }) : deedText(env, d)));
  return [...lines, pet, came].filter((text) => text !== '');
}

/** "The cat has her. She was not asked." */
function petLine({ readers, registry, strings }: PersonEnv, id: EntityId): string {
  const pets = (readers.entities.get(id, C.Relationships)?.pets ?? []).filter((p) => readers.entities.alive(p));
  if (pets.length === 0) return '';
  const sex = readers.entities.get(id, C.Creature)?.sex ?? 0;
  if (pets.length > 1) return strings.get(`ui.person.pets.${sex}`, { n: pets.length });
  const c = readers.entities.get(pets[0] as EntityId, C.Creature);
  const species = (registry.table<{ id: string; name: string }>('creatures').byIndex(c?.species ?? 0)?.name ?? '').toLowerCase();
  const called = c === undefined || c.name === '' || c.name.toLowerCase() === species ? strings.get('ui.person.pet_the', { species }) : strings.get('ui.person.pet_named', { name: c.name, species });
  return strings.get(`ui.person.pet.${sex}`, { pet: called });
}

/** A dead dwarf as the Night of Names calls it: "Dagr Brightfell the cook, and Thane". The name alone where no more is known. */
export function calledDead(env: PersonEnv, name: string): string {
  const entry = env.readers.has('14') ? env.readers.of<BuildingsReader>('14').remembered().find((r) => r.name === name) : undefined;
  if (entry === undefined) return name;
  const { craft, thane } = deadWords(env, entry.dwarfId, entry.facts?.profession);
  const key = craft === '' ? (thane ? 'thane' : '') : thane ? 'craft_thane' : 'craft';
  return key === '' ? name : env.strings.get(`ui.person.dead.${key}`, { name, craft: craft.toLowerCase() });
}

/** Of these names of the dead, that of the last of the first seven; null when it is not among them. */
export function lastOfFirst(readers: ReaderSet, names: readonly string[]): string | null {
  const persons = personsOf(readers);
  if (persons === undefined || !readers.has('14')) return null;
  return readers.of<BuildingsReader>('14').remembered().find((r) => names.includes(r.name) && persons.dead(r.dwarfId)?.last === true)?.name ?? null;
}

/** What a dead dwarf was: the best craft the hall knows of, never the "Recruit" of a squad, and whether it was Thane. */
export function deadWords({ readers, registry }: { readonly readers?: ReaderSet | undefined; readonly registry: Registry }, id: EntityId, profession: string | undefined): { craft: string; thane: boolean } {
  const rec = readers === undefined ? undefined : personsOf(readers)?.dead(id);
  const crafts = registry.table<{ id: string; profession: string | null }>('skills');
  const known = profession !== undefined && (profession === 'Child' || crafts.ids().some((s) => crafts.byId(s)?.profession === profession)) ? profession : '';
  return { craft: rec?.craft ?? known, thane: rec?.thane === true };
}

/**
 * The last sentence of each epitaph (24 § Inspection, Epitaphs), by dwarf: the last of the first seven has its own; else words for
 * its nature, the first of its three traits before the others; else the weightiest thing it did. No sentence comes twice in a hall,
 * so whoever is buried after all of them were used has none.
 */
export function lastSentences(env: PersonEnv, entries: readonly { readonly dwarfId: EntityId; readonly facts?: { readonly trait?: string } }[]): Map<EntityId, string> {
  const { strings } = env;
  const persons = personsOf(env.readers);
  const used = new Set<string>();
  const out = new Map<EntityId, string>();
  for (const entry of entries) {
    const rec = persons?.dead(entry.dwarfId);
    const traits = [entry.facts?.trait, ...(rec?.traits ?? [])].filter((t, k, all): t is string => t !== undefined && all.indexOf(t) === k);
    const deed = rec?.deed !== undefined && DEED_WEIGHT[rec.deed[0]] >= TAIL_WEIGHT ? [deedText(env, rec.deed)] : [];
    const natures = traits.map((t) => ['', '.2', '.3'].flatMap((k) => (strings.has(`ui.epitaph.tail.${t}${k}`) ? [strings.get(`ui.epitaph.tail.${t}${k}`)] : [])));
    const [own = [], ...others] = natures;
    const pool = [...(rec?.last === true ? [strings.get('ui.epitaph.tail_last')] : []), ...own, ...deed, ...others.flat()];
    const said = pool.find((text) => !used.has(text));
    if (said === undefined) continue;
    used.add(said);
    out.set(entry.dwarfId, said);
  }
  return out;
}

