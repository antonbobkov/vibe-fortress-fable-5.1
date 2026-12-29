/**
 * The tale of a raid, told in the hall when the party is home or when word comes that it is not:
 * `02-systems/27-sorties.md` § The tale. {@link writeTale} is a pure function of the fight's record, its sealed end and
 * a few facts of the road, so a tale is the same whoever writes it. It says only what those hold.
 *
 * The wordings are content (`docs/03-content/tales.md`): each beat has several, and the `nth` tale of a hall
 * takes the one after the last tale's, so a wording comes back only when its beat has gone through them all.
 */

import { seasonOf, SEASON_NAMES } from '@core/calendar';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { pocketClock, type CrossingRow, type PocketGood, type PocketInput, type PocketMoment, type PocketOurs, type PocketResult, type PocketTaking } from '@core/pocket';
import { pluralName } from '@core/plural';
import type { Registry } from '@core/registry';
import { seedFor } from '@core/rng';
import type { EntityId, Tick } from '@core/types';
import { goodWorth } from './holds';
import type { OldStory } from './old-story';
import { holdBeats } from './tale-hold';

/** The dead of a fallen hall, who lie as bones by day (`fight.ts` keeps the same; it is not wanted here whole). */
const RESTLESS = 'restless_dead';

/** One line, as it was told. It is text, so that it stays as it was told whatever becomes of the wordings. */
export interface TaleLine {
  /** The tick of the fight it tells of; -1: before it. */
  readonly at: number;
  /** What it tells of (`tales.md` § Beats). */
  readonly beat: string;
  readonly text: string;
}

/** What the fight does not know of itself. */
export interface TaleFacts {
  readonly place: string;
  /** One way. */
  readonly days: number;
  /** Of an old hall: who lived there. */
  readonly story?: OldStory;
  /** The way the place lies: `ne`. */
  readonly way: string;
  readonly left: Tick;
  /** How many went, and the kinds of the animals along. */
  readonly went: number;
  readonly beasts: readonly string[];
  /** Whether anybody came home to tell it. */
  readonly lost: boolean;
  /** They were called in from the hills, with a foe about. */
  readonly called?: true;
  /** The name of one of the hall's who did not go along: he sat in their cage. */
  readonly name?: (id: EntityId) => string;
  /** The names of our dead whom the place had not answered for when they set out. */
  readonly owed?: readonly string[];
  /** Tales told in the hall before this one. */
  readonly nth: number;
  /** The hall's own seed: two halls do not begin with the same words. */
  readonly seed: string;
}

/** The most lines of a tale, and how many it is filled up to with the lesser ones. */
export const TALE_LINES_MOST = 10;
/** That of a hold: two squads, and a wall. */
export const TALE_LINES_HOLD = 12;
export const TALE_LINES_FILL = 8;
/** A beat of this weight is told whenever there is room; a lighter one only to fill. */
const WORTH_TELLING = 45;
const MUST = 100;
/** How many came home stands last, and is told whatever else there was to tell. */
const LAST = MUST + 1;
/** So many of the dead a raid is for are named, and the rest counted. */
const OWED_NAMED = 4;
/** Goods left behind are named from so many marks on. */
const REST_WORTH_TELLING = 60;

interface Row { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string; readonly class?: string }
interface Saved { readonly name?: string; readonly sex?: 0 | 1 }
interface Ties { readonly friends?: readonly EntityId[]; readonly spouse?: EntityId }
interface Worn { readonly armor?: Readonly<Record<string, EntityId>>; readonly shield?: EntityId }
interface Beat { readonly at: number; readonly beat: string; readonly weight: number; readonly say: () => Readonly<Record<string, string>>; readonly text?: string }

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The words of the tales, and the numbers. */
class Words {
  private readonly strings: Readonly<Record<string, string>>;
  private readonly numbers: readonly string[];
  private readonly used = new Map<string, number>();
  /** Those who hold a settlement are its guards, whatever they are besides. */
  guards: readonly string[] = [];

  constructor(private readonly registry: Registry, private readonly facts: Pick<TaleFacts, 'nth' | 'seed'>) {
    this.strings = registry.hasDerived('strings') ? registry.derived<Readonly<Record<string, string>>>('strings') : {};
    this.numbers = this.word('numbers').split(', ');
  }

  word(name: string, params: Readonly<Record<string, string>> = {}): string {
    return this.fill(this.strings[`tale.word.${name}`] ?? '', params);
  }

  /** The next wording of a beat: one on from the hall's last tale, and one on again when a tale has the beat twice. */
  line(beat: string, params: Readonly<Record<string, string>>): string {
    let n = 0;
    while (this.strings[`tale.${beat}.${n + 1}`] !== undefined) n += 1;
    if (n === 0) return '';
    const again = this.used.get(beat) ?? 0;
    this.used.set(beat, again + 1);
    const first = seedFor(this.facts.seed, `tale.${beat}`) >>> 0;
    return this.fill(this.strings[`tale.${beat}.${((first % n + this.facts.nth + again) % n) + 1}`] ?? '', params);
  }

  /** `{name}`, and `{Name}` the same with a capital. */
  private fill(text: string, params: Readonly<Record<string, string>>): string {
    return text.replace(/\{(\w+)\}/g, (whole, name: string) => params[name] ?? (params[name.charAt(0).toLowerCase() + name.slice(1)] === undefined ? whole : capital(params[name.charAt(0).toLowerCase() + name.slice(1)] as string)));
  }

  number(n: number): string {
    return this.numbers[n - 1] ?? String(n);
  }

  days(n: number): string {
    return n === 1 ? this.word('day') : this.word('days', { n: this.number(n) });
  }

  /** "a", "a and b", "a, b and c". */
  list(parts: readonly string[]): string {
    return parts.length < 2 ? parts[0] ?? '' : this.word('and', { rest: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
  }

  /** The dead by name, and how many more after the first few. */
  dead(names: readonly string[]): string {
    return this.list(names.length > OWED_NAMED + 1 ? [...names.slice(0, OWED_NAMED), this.word('more_dead', { n: this.number(names.length - OWED_NAMED) })] : names);
  }

  a(noun: string): string {
    return this.word(/^[aeiou]/i.test(noun) ? 'an' : 'a', { noun });
  }

  private row(table: string, id: string): Row | undefined {
    return this.registry.table<Row>(table).byId(id);
  }

  /** "cave crawler", "cave crawlers"; `short`: by its last word. */
  beast(species: string, n: number, short = false): string {
    const row = this.row('creatures', species);
    const name = row?.name ?? species;
    if (this.guards.includes(species)) return this.word(n === 1 ? 'guard' : 'guards');
    const words = n === 1 ? name : row?.plural ?? pluralName(name);
    const own = short ? this.word(`${n === 1 ? 'foe' : 'foes'}.${species}`) : '';
    if (own !== '') return own;
    return short ? words.split(' ').pop() ?? words : words;
  }

  /** "a mule and two goats". */
  beasts(species: readonly string[]): string {
    return this.list([...new Set(species)].map((id) => {
      const n = species.filter((s) => s === id).length;
      return n === 1 ? this.a(this.beast(id, 1)) : `${this.number(n)} ${this.beast(id, n)}`;
    }));
  }

  /** A good as one speaks of it: what is counted is counted, and stone and ore go by the rock they are of. */
  good({ good, material, count, art }: Pick<PocketTaking, 'good' | 'material' | 'count' | 'art'>, counted = true): string {
    if (art !== undefined) return this.word('called', { noun: this.good({ good, count, ...(material === undefined ? {} : { material }) }), name: art.design.name });
    const item = this.row('items', good);
    const of = material === undefined ? '' : this.row('materials', material)?.name ?? '';
    if (item === undefined) return counted ? this.beasts(Array<string>(count).fill(good)) : this.beast(good, 2);
    const tally = (one: string, many: string): string => (!counted ? many : count === 1 ? this.a(one) : `${this.number(count)} ${many}`);
    if (item.category === 'stone/raw' || good === 'ore') return of === '' ? item.plural ?? pluralName(item.name) : of;
    // "bones" have no count of their own.
    if (item.name.endsWith('s')) return item.name;
    if (item.category === 'stone/gem_rough' && of !== '') return tally(of, pluralName(of));
    if (item.category === 'textile/cloth' && of !== '') return tally(this.word('bolt.one', { cloth: of }), this.word('bolt.many', { cloth: of }));
    const [last, name] = [item.name.split(' ').pop() as string, item.name];
    const one = of === '' || of === name || name.endsWith(` ${of}`) || name.startsWith(`${of} `) || name.replace("'s ", ' ') === of ? name : of.endsWith(` ${last}`) ? of : `${of} ${name}`;
    return tally(one, one === name ? item.plural ?? pluralName(name) : pluralName(one));
  }

  /** Some of the hall's own things: "our five iron bars", "Ulf Boarhide's body", "Bess". */
  ours({ what, good, material, name }: PocketOurs, count: number): string {
    if (what === 'body') return this.word('body_of', { whose: name ?? '' });
    if (name !== undefined) return name;
    const noun = this.good({ good, count, ...(material === undefined ? {} : { material }) }, true);
    return this.word('our', { noun: count === 1 ? noun.replace(/^an? /, '') : noun });
  }

  /** What stood in the way, by its building: "stone-fall trap". */
  trap(type: string | undefined): string {
    return (this.row('buildings', type ?? '')?.name ?? this.word('trap')).toLowerCase();
  }

  /** What an order names to take first: an item, a creature, a material or a class of materials. */
  wanted(id: string): string {
    if (this.row('items', id) !== undefined || this.row('creatures', id) !== undefined) return this.good({ good: id, count: 2 }, false);
    return this.row('materials', id)?.name ?? id;
  }
}

/** Who went, by the rows that crossed. */
class Party {
  private readonly rows: ReadonlyMap<EntityId, CrossingRow>;
  private readonly named = new Set<EntityId>();
  private readonly people: readonly EntityId[];

  constructor(input: PocketInput, private readonly registry: Registry) {
    this.rows = new Map(input.party.rows.map((r) => [r.id, r]));
    this.people = [...input.party.squads.flatMap((s) => s.members), ...input.party.hands];
  }

  has(id: EntityId | undefined): id is EntityId {
    return id !== undefined && this.people.includes(id);
  }

  private saved<T>(id: EntityId, component: string): T | undefined {
    return this.rows.get(id)?.components[component] as T | undefined;
  }

  private full(id: EntityId): string {
    return this.saved<Saved>(id, 'Creature')?.name ?? '';
  }

  /** The whole name the first time, and the first name after that when nobody else along has it. */
  name(id: EntityId): string {
    const full = this.full(id);
    const first = full.split(' ')[0] as string;
    if (this.named.has(id) && !this.people.some((p) => p !== id && this.full(p).split(' ')[0] === first)) return first;
    this.named.add(id);
    return full;
  }

  sex(id: EntityId): 0 | 1 {
    return this.saved<Saved>(id, 'Creature')?.sex ?? 0;
  }

  /** What one is to another. */
  tie(id: EntityId, to: EntityId): 'wed' | 'friend' | null {
    const ties = this.saved<Ties>(id, 'Relationships');
    return ties?.spouse === to ? 'wed' : ties?.friends?.includes(to) === true ? 'friend' : null;
  }

  /** The loudest thing of metal one has on, in one word or two: "mail shirt". */
  metal(id: EntityId): string | null {
    const worn = this.saved<Worn>(id, 'Equipment');
    for (const slot of [worn?.armor?.['body'], worn?.shield, worn?.armor?.['head']]) {
      const item = this.saved<{ type?: string; material?: string }>(slot ?? 0, 'Item');
      if (item?.type === undefined || this.registry.table<Row>('materials').byId(item.material ?? '')?.class !== 'metal') continue;
      return this.registry.table<Row>('items').byId(item.type)?.name ?? null;
    }
    return null;
  }
}

/** Takings as they are said: what lay in several mounds is one heap of its kind. */
export function heaped(takings: readonly PocketTaking[]): readonly PocketTaking[] {
  const out: PocketTaking[] = [];
  for (const t of takings) {
    const k = t.grave === undefined ? -1 : out.findIndex((o) => o.grave !== undefined && o.what === t.what && o.good === t.good && o.material === t.material);
    if (k < 0) out.push(t);
    else out[k] = { ...(out[k] as PocketTaking), count: (out[k] as PocketTaking).count + t.count };
  }
  return out;
}

/** What was taken, in the tale's words: "twelve hides", "brimstone". */
export const takingWords = (registry: Registry, taking: PocketTaking): string => new Words(registry, { nth: 0, seed: '' }).good(taking);

/** Some of the hall's own things, in the same words: "our five iron bars". */
export const oursWords = (registry: Registry, ours: PocketOurs, count: number): string => new Words(registry, { nth: 0, seed: '' }).ours(ours, count);

/** The road, and the place found empty: there was no fight, so there is little to tell. */
export function writeEmptyTale(facts: TaleFacts, registry: Registry): TaleLine[] {
  const w = new Words(registry, facts);
  return [
    road(w, facts),
    ...(facts.beasts.length > 0 ? [along(w, facts)] : []),
    { at: 0, beat: 'empty', say: () => ({}) },
    ...((facts.owed ?? []).length > 0 ? [{ at: 0, beat: 'owed.empty', say: () => ({ list: w.dead(facts.owed ?? []) }) }] : []),
    { at: 0, beat: 'home.all', say: () => ({ n: w.number(facts.went) }) },
    ...(facts.called === true ? [{ at: 0, beat: 'home.called', say: () => ({}) }] : []),
  ].map(({ at, beat, say }) => ({ at, beat, text: w.line(beat, say()) }));
}

const road = (w: Words, f: TaleFacts): Beat => ({
  at: -1, beat: 'road', weight: MUST,
  say: () => ({ n: w.number(f.went), place: f.place, days: w.days(f.days), way: w.word(`way.${f.way}`), season: w.word(`season.${SEASON_NAMES[seasonOf(f.left)] ?? 'spring'}`) }),
});
const along = (w: Words, f: TaleFacts): Beat => ({ at: -1, beat: f.beasts.length === 1 ? 'along.one' : 'along.many', weight: 20, say: () => ({ beasts: w.beasts(f.beasts) }) });

export function writeTale(input: PocketInput, result: PocketResult, facts: TaleFacts, registry: Registry): TaleLine[] {
  const w = new Words(registry, facts);
  const party = new Party(input, registry);
  const { moments, fates } = result;
  const people = input.ground.kind === 'steading' ? input.ground.people ?? 'hillfolk' : undefined;
  if (people !== undefined) w.guards = input.holders.map((h) => h.species);
  const first = (kind: PocketMoment['kind']): PocketMoment | undefined => moments.find((m) => m.kind === kind);
  const all = (kind: PocketMoment['kind']): readonly PocketMoment[] => moments.filter((m) => m.kind === kind);
  const beats: Beat[] = [];
  const tell = (at: number, beat: string, weight: number, say: Beat['say'] = () => ({})): void => { beats.push({ at, beat, weight, say }); };
  const told = (at: number, beat: string, weight: number, text: string): void => { if (text !== '') beats.push({ at, beat, weight, say: () => ({}), text }); };
  const names = (ids: readonly EntityId[]): string => w.list(ids.map((id) => party.name(id)));
  const last = result.ticks;

  // Who holds it: the most numerous kind, and the rest.
  // Those who lay dead and never rose were not there.
  const kinds = [...new Set(input.holders.map((h) => h.species))];
  const still = input.holders.length > 0 && input.holders.every((h) => h.kind === 'beast' && h.rises !== undefined);
  const many = (species: string): number => input.holders.filter((h) => h.species === species).length;
  const main = kinds.reduce((a, b) => (many(b) > many(a) ? b : a), kinds[0] ?? '');
  const came = input.holders.length - (result.holders.waiting ?? 0);
  /** "a crawler" of several, "the bear" where there is one of it. */
  const aFoe = (species: string | undefined): string => {
    const kind = species === undefined || species === '' ? main : species;
    const noun = w.beast(kind, 1, true);
    return many(kind) > 1 ? w.a(noun) : w.word('the', { noun });
  };
  const foes = w.beast(main, 2, true);

  // ---------- the road ----------
  if (facts.lost) tell(-1, 'brought', MUST);
  tell(-1, 'road', MUST, road(w, facts).say);
  const { story } = facts;
  if (story !== undefined) {
    told(-1, 'hall.lived', 64, story.lived);
    if (story.fell !== undefined) told(-1, 'hall.fell', 56, story.fell);
  }
  if (facts.beasts.length > 0) beats.push(along(w, facts));
  for (const { id, work } of input.party.works ?? []) tell(-1, `hand.${work}`, 22, () => ({ who: party.name(id) }));
  const wanted = input.first ?? [];
  if (wanted.length > 0) tell(-1, 'first', 18, () => ({ goods: w.list(wanted.map((id) => w.wanted(id))) }));

  // ---------- going in ----------
  const night = Math.floor((input.startTick % TICKS_PER_DAY) / TICKS_PER_HOUR) >= 18;
  const hour = w.word(night ? 'hour.night' : 'hour.day');
  const quiet = result.way === 'sneak' && !result.seen;
  // A people that knows us: nobody was in his bed.
  const wary = result.way === 'sneak' && input.holders.length > 0 && input.holders.every((h) => h.kind === 'raider' && h.at !== 'bed');
  if (still) tell(0, 'in.still', MUST, () => ({ hour }));
  else if (came > 0) {
    // The restless dead are up at night, when a sneak comes: nobody crept in to where they slept.
    const up = result.way === 'sneak' && input.holders.every((h) => h.kind === 'beast' && !h.asleep);
    const how = wary ? 'wary' : result.way === 'sneak' && !up ? 'steal' : input.holders.every((h) => h.kind === 'beast' && h.asleep) ? 'asleep' : 'awake';
    // A band of goblins is all who are in it: its captain, its archers and its hexer too.
    const band = kinds.length > 1 && people === undefined && kinds.every((k) => k.startsWith('gloam_'));
    const n = band ? input.holders.length : many(main);
    if (input.ground.kind === 'hold') tell(0, wary ? 'in.wall.wary' : result.way === 'sneak' ? 'in.wall.night' : 'in.wall.day', MUST, () => ({ hour, n: w.number(came), foes: w.word('foes.hold') }));
    else tell(0, `in.${people === undefined ? how : how === 'steal' ? 'yard_steal' : how === 'wary' ? 'yard_wary' : 'yard'}.${n === 1 ? 'one' : 'many'}`, MUST, () => ({ hour, n: w.number(n), foes: band ? w.word('foes.hold') : w.beast(main, n), a_foe: w.a(w.beast(main, 1)) }));
    // A party that crept in to sleepers and found them up is told why they were.
    if (up && input.ground.kind !== 'hold') tell(0, main === RESTLESS ? 'awake.dead' : 'awake.other', 90);
    const others = input.holders.filter((h) => h.species !== main).map((h) => h.species);
    if (others.length > 0 && !band) tell(0, `among.${others.length === 1 ? 'one' : 'many'}`, input.ground.kind === 'hold' ? 40 : 66, () => ({ others: w.beasts(others) }));
  } else tell(0, 'in.nobody', MUST);
  const woke = first('woke');
  const blood = first('first_blood');
  if (woke !== undefined && party.has(woke.by)) {
    const by = woke.by;
    const struck = blood !== undefined && blood.who === woke.who && party.has(blood.by) && blood.at <= woke.at;
    const piece = woke.how === 'mail' ? party.metal(by) : null;
    const foe = aFoe(woke.what);
    if (struck) tell(woke.at, 'woke.struck', 60, () => ({ who: party.name(blood.by as EntityId), a_foe: foe }));
    else if (piece !== null) tell(woke.at, 'woke.metal', 62, () => ({ who: party.name(by), a_foe: foe, piece }));
    else if (woke.how === 'noise') tell(woke.at, 'woke.noise', 30, () => ({ a_foe: foe }));
    else if (woke.how === 'step') tell(woke.at, 'woke.step', 60, () => ({ who: party.name(by), a_foe: foe }));
    else tell(woke.at, 'woke.near', 45, () => ({ who: party.name(by), a_foe: foe }));
  }
  const seen = first('seen');
  if (seen !== undefined && input.holders.some((h) => h.kind !== 'beast' || h.asleep)) tell(seen.at, came > 1 && !wary ? 'found.many' : 'found.one', 70);
  const up = first('all_up');
  if (up !== undefined && seen === undefined && (up.n ?? 0) > 1) tell(up.at, 'all_up', 15, () => ({ n: w.number(up.n as number), foes }));
  if (quiet && came > 0 && !still) tell(last, `${wary ? 'unseen' : 'quiet'}.${came > 1 ? 'many' : 'one'}`, MUST, () => ({ n: w.number(many(main)), foe: w.beast(main, 1, true), foes }));

  if (people !== undefined && quiet) tell(last, 'folk.quiet', 58);
  else if (people !== undefined && came > 0) tell(first('alarm')?.at ?? 0, `folk.${people}`, 86);

  // ---------- what the dead left ----------
  const own = first('at_home');
  if (own?.what !== undefined) tell(own.at, `at_home.${own.what}`, 71);
  const sprung = first('trap');
  if (sprung !== undefined && party.has(sprung.who)) tell(sprung.at, 'trap', 72, () => ({ who: party.name(sprung.who as EntityId), what: w.trap(sprung.what) }));
  const spied = first('trap_seen');
  if (spied !== undefined && party.has(spied.who)) tell(spied.at, 'trap_seen', sprung === undefined ? 58 : 26, () => ({ who: party.name(spied.who as EntityId), what: w.trap(spied.what) }));
  const vault = moments.find((m) => m.kind === 'dug' && m.what === 'vault');
  if (vault !== undefined) {
    tell(vault.at, 'dug.vault', 54);
    if (story !== undefined) told(vault.at, 'hall.page', 66, story.page);
  }
  const mounds = moments.filter((m) => m.kind === 'dug' && m.what === 'mound');
  if (mounds.length > 0) tell(mounds[0]?.at as number, mounds.length === 1 ? 'dug.mound.one' : 'dug.mound.many', 90, () => ({ n: w.number(mounds.length) }));
  const rose = first('rose');
  if (rose !== undefined) tell(rose.at, mounds.length > 0 ? 'rose.mound' : 'rose.dusk', 88, () => ({ n: w.number(rose.n ?? 1), a_foe: w.a(w.beast(rose.what ?? main, 1, true)) }));
  const sun = first('laid');
  if (sun !== undefined) tell(sun.at, 'laid', 74);
  const fled = first('ran');
  if (fled !== undefined) tell(fled.at, 'ran', 72);

  if (input.ground.kind === 'hold') {
    holdBeats(input, result, {
      tell, name: (id) => party.name(id), has: (id): id is EntityId => party.has(id), number: (n) => w.number(n), beast: (species, n) => w.beast(species, n, true), good: (g) => w.good(g),
    });
  }

  // ---------- the fight ----------
  if (blood !== undefined && blood.who !== undefined && blood.at !== woke?.at) {
    if (party.has(blood.who) && !party.has(blood.by)) tell(blood.at, 'blood.theirs', 32, () => ({ who: party.name(blood.who as EntityId), a_foe: aFoe(blood.what) }));
    else if (party.has(blood.by) && !party.has(blood.who)) tell(blood.at, 'blood.ours', 30, () => ({ who: party.name(blood.by as EntityId) }));
  }
  const ends = new Map(fates.map((f) => [f.id, f]));
  const died = all('died').filter((m) => party.has(m.who));
  // One who bled to death is told of where he went down.
  died.forEach((m, k) => {
    const who = m.who as EntityId;
    if (k >= 2) return;
    const him = { he: w.word(`he.${party.sex(who)}`), him: w.word(`him.${party.sex(who)}`), his: w.word(`his.${party.sex(who)}`) };
    const tie = (kind: 'wed' | 'friend'): EntityId | undefined => fates.find((f) => f.end === 'home' && party.tie(who, f.id) === kind)?.id;
    const [wed, friend] = [tie('wed'), tie('friend')];
    const cause = result.dead.find((d) => d.id === who)?.cause;
    const felled = moments.find((d) => d.kind === 'down' && d.who === who);
    const felledBy = felled?.what;
    if (wed !== undefined) tell(m.at, 'died.wed', MUST, () => ({ who: party.name(who), friend: party.name(wed), ...him }));
    else if (friend !== undefined) tell(m.at, 'died.friend', MUST, () => ({ who: party.name(who), friend: party.name(friend), ...him }));
    else if (party.has(m.by) && m.by !== who) tell(m.at, 'died.astray', MUST, () => ({ who: party.name(who), by: party.name(m.by as EntityId) }));
    else if (cause === 'bled_out' && felledBy !== undefined) tell(felled?.at ?? m.at, 'died.brought', MUST, () => ({ who: party.name(who), a_foe: aFoe(felledBy), ...him }));
    else if (cause === 'bled_out') tell(felled?.at ?? m.at, 'died.bled', MUST, () => ({ who: party.name(who) }));
    else if (m.what !== undefined) tell(m.at, 'died.by', MUST, () => ({ who: party.name(who), a_foe: aFoe(m.what) }));
    else tell(m.at, 'died.other', MUST, () => ({ who: party.name(who) }));
  });
  if (died.length > 2) tell(died[2]?.at as number, 'died.more', MUST, () => ({ list: names(died.slice(2).map((m) => m.who as EntityId)) }));
  // Who fell and died is told once, by the death.
  const down = all('down').filter((m) => party.has(m.who) && ends.get(m.who)?.end !== 'dead');
  const one = down[0];
  const held = first('held');
  if (one !== undefined) {
    const who = one.who as EntityId;
    if (held !== undefined && one.at > held.at) tell(one.at, 'down.after', 80, () => ({ who: party.name(who) }));
    else if (party.has(one.by)) tell(one.at, 'down.astray', 84, () => ({ who: party.name(who), by: party.name(one.by as EntityId) }));
    else if (one.what !== undefined) tell(one.at, 'down.by', 82, () => ({ who: party.name(who), a_foe: aFoe(one.what) }));
    else tell(one.at, 'down.other', 80, () => ({ who: party.name(who) }));
    if (down.length > 1) tell(down[1]?.at as number, 'down.more', 76, () => ({ list: names(down.slice(1).map((m) => m.who as EntityId)) }));
  }
  const fallen = all('holder_died');
  const blow = fallen[fallen.length - 1];
  const best = fates.reduce((a, b) => (b.felled > a.felled ? b : a), fates[0] ?? { id: 0, felled: 0 });
  const end = blow?.at ?? last;
  const fell = died.findIndex((m) => m.who === best.id);
  if (best.felled > 1 && fell >= 0) tell(died[Math.min(fell, 2)]?.at as number, 'deeds.fell', 52, () => ({ who: party.name(best.id), n: w.number(best.felled), foes, him: w.word(`him.${party.sex(best.id)}`) }));
  else if (best.felled > 1 && best.felled === came) tell(end, best.felled === 2 ? 'deeds.both' : 'deeds.all', 74, () => ({ who: party.name(best.id), n: w.number(best.felled) }));
  else if (best.felled > 1 && fates.filter((f) => f.felled === best.felled).length === 1) tell(end, 'deeds.many', 50, () => ({ who: party.name(best.id), n: w.number(best.felled), foes }));
  // Where the sunrise laid some of them down, nobody struck down the last.
  if (held !== undefined && first('laid') === undefined && !(best.felled > 1 && best.felled === came && fell < 0)) {
    const kind = blow?.what ?? main;
    // The last to fall is the last blow only where nobody bled to death after it.
    if (blow !== undefined && party.has(blow.by) && held.at - blow.at <= 1) tell(blow.at, came === 1 ? 'last.one' : 'last.many', MUST, () => ({ who: party.name(blow.by as EntityId), foe: w.beast(kind, 1, true) }));
    else tell(held.at, 'held', MUST, () => ({ foe: w.beast(main, 1, true) }));
  }
  // Whom it was for. Those who held the place fell, or they did not.
  const { owed = [] } = facts;
  if (owed.length > 0 && came > 0) {
    const paid = result.outcome === 'won';
    tell(paid ? held?.at ?? end : last, !paid ? 'owed.still' : came === 1 ? 'owed.one' : 'owed.paid', MUST, () => ({ list: w.dead(owed), n: w.number(came) }));
  }
  const bound = all('bound').filter((m) => party.has(m.who) && party.has(m.by) && m.who !== m.by);
  if (bound.length > 0) {
    const [by, whom] = [bound[0]?.by as EntityId, [...new Set(bound.map((m) => m.who as EntityId))]];
    if (whom.length === 1) tell(bound[0]?.at as number, 'bound.one', 46, () => ({ by: party.name(by), who: party.name(whom[0] as EntityId) }));
    else tell(bound[0]?.at as number, 'bound.many', 46, () => ({ by: party.name(by), n: w.number(whom.length), list: names(whom) }));
  }
  const carried = fates.filter((f) => f.end === 'home' && party.has(f.carriedBy));
  const tied = (f: (typeof carried)[number]): 'wed' | 'friend' | null => party.tie(f.id, f.carriedBy as EntityId);
  const load = carried.find((f) => tied(f) === 'wed') ?? carried.find((f) => tied(f) === 'friend') ?? carried[0];
  if (load !== undefined) {
    const tie = tied(load);
    const lifted = all('lifted').filter((m) => m.who === load.id).pop()?.at ?? last;
    tell(lifted, tie === null ? 'carried' : `carried.${tie}`, 78, () => ({ by: party.name(load.carriedBy as EntityId), who: party.name(load.id), him: w.word(`him.${party.sex(load.id)}`) }));
  }

  // ---------- the end of it ----------
  const turned = first('turned');
  if (turned !== undefined) {
    const n = new Set(moments.filter((m) => m.at <= turned.at && (m.kind === 'down' || m.kind === 'died') && party.has(m.who)).map((m) => m.who)).size;
    if (n === 0 || turned.at >= pocketClock(input.ground.kind).turn) tell(turned.at, 'turned.time', MUST);
    else tell(turned.at, n === 1 ? 'turned.one' : 'turned.many', MUST, () => ({ n: w.number(n) }));
  }
  // A people keeps alive whom it can: those are named whether anybody came home or not.
  const caught = fates.filter((f) => f.end === 'taken').map((f) => f.id);
  if (caught.length > 0) tell(last, `${people === undefined ? 'taken' : 'kept'}.${caught.length === 1 ? 'one' : 'many'}`, MUST, () => ({ list: names(caught), foes, him: w.word(`him.${party.sex(caught[0] as EntityId)}`) }));
  // One whom they had bound, and who is home all the same.
  const loose = [...new Set(moments.filter((m) => m.kind === 'freed' && m.by === undefined && party.has(m.who) && ends.get(m.who)?.end === 'home').map((m) => m.who as EntityId))];
  if (loose.length > 0) tell(moments.find((m) => m.kind === 'freed' && m.by === undefined)?.at ?? last, `loose.${loose.length === 1 ? 'one' : 'many'}`, 96, () => ({ foes, him: w.word(`him.${party.sex(loose[0] as EntityId)}`), list: names(loose) }));
  const out = result.freed ?? [];
  const opened = moments.find((m) => m.kind === 'freed' && m.by !== undefined)?.at ?? last;
  const ours = out.flatMap((c) => (c.who === undefined ? [] : [facts.name?.(c.who) ?? ''])).filter((n) => n !== '');
  const strangers = out.filter((c) => c.who === undefined).map((c) => c.species);
  if (ours.length > 0) tell(opened, people !== undefined ? 'out.house' : strangers.length > 0 ? 'out.both' : 'out.ours', MUST, () => ({ list: w.list(ours), strangers: w.beasts(strangers) }));
  else if (strangers.length > 0) tell(opened, strangers.length === 1 ? 'out.stranger' : 'out.strangers', 95, () => ({ stranger: w.beasts(strangers), strangers: w.beasts(strangers) }));
  if (!facts.lost) {
    for (const why of ['beset', 'no_arms', 'time'] as const) {
      const ids = fates.filter((f) => f.end === 'left' && f.why === why).map((f) => f.id);
      if (ids.length > 0) tell(last, `left.${why}`, MUST, () => ({ list: names(ids) }));
    }
    const brings = (id: EntityId): boolean => result.bodies.includes(id);
    const dead = fates.filter((f) => f.end === 'dead').map((f) => f.id);
    const [brought, there] = [dead.filter(brings), dead.filter((id) => !brings(id))];
    if (brought.length > 0) tell(last, 'bodies', 65, () => ({ list: names(brought) }));
    if (there.length > 0) tell(last, 'unburied', 68, () => ({ list: names(there) }));
    if (blood !== undefined && fates.every((f) => f.end === 'home') && !result.back.some((r) => party.has(r.id) && hurt(r))) tell(last, 'unhurt', 48);
    const taken = heaped(result.takings).slice(0, 4);
    const own = alike((result.ours ?? []).flatMap(({ key, count }) => (input.ours ?? []).filter((o) => o.key === key).map((o) => ({ ...o, count })))).map((o) => w.ours(o, o.count));
    if (own.length > 0) tell(first('took')?.at ?? last, 'took.ours', MUST, () => ({ goods: w.list(own.length > 5 ? [...own.slice(0, 4), w.word('more_ours')] : own) }));
    if (taken.length > 0) tell(first('took')?.at ?? last, 'took.some', MUST, () => ({ goods: w.list(taken.map((t) => w.good(t))) }));
    else if (own.length === 0 && out.length === 0) tell(last, 'took.none', 60);
    const rest = result.outcome === 'won' ? leftBehind(input, result, registry) : [];
    if (rest.length > 0) tell(last, 'rest', 58, () => ({ goods: w.list(rest.map((g) => ('key' in g ? w.ours(g, g.count) : g.good === undefined ? w.word(g.what) : w.good({ ...g, good: g.good })))) }));
    if (people !== undefined && taken.length > 0) {
      const led = result.takings.filter((t) => t.what === 'animal').flatMap((t) => Array<string>(t.count).fill(t.good));
      if (led.length > 0) tell(last, 'led', 64, () => ({ beasts: w.beasts(led) }));
      tell(last, 'shame', 85);
    }
  }
  const { home } = result;
  if (home.length === 0) tell(last, 'home.none', LAST, () => ({ of: w.number(facts.went) }));
  else if (home.length === facts.went) tell(last, 'home.all', LAST, () => ({ n: w.number(facts.went) }));
  else if (home.length === 1) tell(last, 'home.one', LAST, () => ({ who: party.name(home[0] as EntityId), of: w.number(facts.went) }));
  else tell(last, 'home.some', LAST, () => ({ n: w.number(home.length), of: w.number(facts.went) }));
  if (facts.called === true) tell(last, 'home.called', MUST);

  // The names are given as the lines are told, so that each is whole where it first stands.
  return choose(beats, input.ground.kind === 'hold' ? TALE_LINES_HOLD : TALE_LINES_MOST).map(({ at, beat, say, text }) => ({ at, beat, text: text ?? w.line(beat, say()) }));
}

/** The hall's own things, those of one sort as one: "our three linen bags". What has a name is one of its kind. */
function alike(things: readonly PocketOurs[]): readonly PocketOurs[] {
  const out: PocketOurs[] = [];
  for (const t of things) {
    const k = t.name === undefined && t.what !== 'body' ? out.findIndex((o) => o.name === undefined && o.what === t.what && o.good === t.good && o.material === t.material) : -1;
    if (k < 0) out.push(t);
    else out[k] = { ...(out[k] as PocketOurs), count: (out[k] as PocketOurs).count + t.count };
  }
  return out;
}

/** What a party that won could not carry, where it is worth the telling: the hall's own things, then the dearest two sorts of goods. What is in the rock or on a halter was no question of hands. */
function leftBehind(input: PocketInput, result: PocketResult, registry: Registry): readonly (PocketOurs | PocketGood)[] {
  const ours = (input.ours ?? []).flatMap((o) => {
    const count = o.count - (result.ours?.find((b) => b.key === o.key)?.count ?? 0);
    return count > 0 ? [{ ...o, count }] : [];
  });
  const worth = (g: PocketGood): number => (g.what === 'stolen' ? 1 : goodWorth(g, registry)) * g.count;
  const goods = result.remains.filter((g) => ['item', 'stolen'].includes(g.what) && !['rock', 'holder', 'captain', 'beast'].includes(g.on) && worth(g) >= REST_WORTH_TELLING).sort((a, b) => worth(b) - worth(a));
  return [...alike(ours).slice(0, 3), ...goods.slice(0, 2)];
}

const hurt = (row: CrossingRow): boolean => ((row.components['Body'] as { parts?: readonly { wounds: readonly unknown[] }[] } | undefined)?.parts ?? []).some((p) => p.wounds.length > 0);

/** The weightiest, as many as there is room for, in the order they happened. */
function choose(beats: readonly Beat[], most: number): readonly Beat[] {
  const order = beats.map((b, k) => ({ b, k }));
  const taken = [...order].sort((x, y) => y.b.weight - x.b.weight || x.k - y.k)
    .filter(({ b }, k) => k < most && (b.weight >= WORTH_TELLING || k < TALE_LINES_FILL));
  return taken.sort((x, y) => x.b.at - y.b.at || x.k - y.k).map(({ b }) => b);
}
