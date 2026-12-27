/**
 * The grudge book: `02-systems/27-sorties.md` § The grudge book. A loss with a place on it is a line, and
 * striking the line brings the thing home. A party's losses are noted while it is here and written down when it
 * is gone, for only then is it known who got away with what. {@link GrudgeBook.settle} is the one way a line is
 * struck by a raid of the hall's.
 */

import { C, type Party } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { GRUDGE_LEAST_WORTH, GRUDGE_THINGS_KEPT } from './constants';
import { animalThing, bodyThing, dear, friendsOf, layThing, thingOf, type LostThing } from './grudge-things';
import { grudgeKinds, type GrudgeKind, type GrudgeTaker } from './tables';

/** A dwarf of a line, and who mourned him the day he died. */
export interface LostDwarf {
  readonly id: EntityId;
  readonly name: string;
  readonly friends: readonly EntityId[];
}

/** How a line was closed: the things came home, the dead were answered for, bandits had sold the things on, or one who was held is given up. */
export type GrudgeEnd = 'home' | 'avenged' | 'sold' | 'lost';

export interface GrudgeLine {
  /** 1 for the first; no line is ever taken out. */
  readonly id: number;
  readonly kind: GrudgeKind;
  /** The key of the place that has them. */
  readonly place: string;
  readonly tick: Tick;
  readonly things?: LostThing[];
  /** Units besides that were too many or too small to name; they are gone for good. */
  readonly more?: number;
  readonly dead?: readonly LostDwarf[];
  /** Who killed them, by species, where one alone did. */
  readonly killer?: string;
  /** They sell the things on that day. */
  readonly until?: Tick;
  closed?: { readonly how: GrudgeEnd; readonly tick: Tick };
}

/** What a party that is still here has done, until it is gone. */
export interface GrudgeNote {
  readonly party: EntityId;
  readonly kind: GrudgeKind;
  readonly place: string;
  readonly things: LostThing[];
  more: number;
  dead: (LostDwarf & { readonly killer: EntityId; readonly species: string })[];
}

export interface GrudgesState {
  lines?: GrudgeLine[];
  notes?: GrudgeNote[];
  /** Units of small things lost to those whose place the hall knows. */
  small?: number;
}

/** What a panel shows of a line: what the things are made again from is not its business. */
export interface GrudgeView extends GrudgeLine {
  /** How many lines of its kind stand before it: no two that follow each other are worded alike. */
  readonly nth: number;
  /** An artifact's: a captain has it in his hand, and it is not in the place now. */
  readonly onItsWay?: true;
}

/** What a raid of the hall's own brings to the book. */
export interface GrudgeNews {
  /** What came home of the things that lay there: all of them, or some by their keys, whole or `count` of one. */
  readonly things: 'all' | readonly { readonly key: string; readonly count?: number }[];
  /** Those who held the place fell. */
  readonly won: boolean;
  /** Where the things are laid down. */
  readonly at: TileIndex;
}

export interface GrudgeHost {
  /** The nearest place of these kinds in reach that somebody holds: its key. */
  nearest(kinds: readonly string[], tick: Tick): string | undefined;
  /** Where a great beast of a species has its lair, in reach: its key. */
  lair(species: string): string | undefined;
  /** A raid of ours that is not home yet went there while the thing, by its {@link lostKey}, lay there: whether it brings it is known when it is. */
  sought(key: string): boolean;
  /** The hall knows the place from now on. */
  learn(place: string, ctx: TickContext): void;
}

const TAKERS: Readonly<Partial<Record<Party['purpose'], GrudgeTaker>>> = { thief: 'thief', ambush: 'goblins', raid: 'goblins', siege: 'goblins', bandits: 'bandits', beast: 'beast' };

/** What a raid may name a thing by that lies in a place: `<line>:<which of its things>`. */
export const lostKey = (line: Pick<GrudgeLine, 'id'>, index: number): string => `${line.id}:${index}`;

const units = (things: readonly LostThing[]): number => things.reduce((sum, t) => sum + t.count, 0);
/** The dearest first: a dwarf's body, then what has a name or an owner, then what has only a price. */
const dearness = (t: LostThing): number => (t.kind === 'body' ? 2 : dear(t) ? 1 : 0);
const byDearness = (a: LostThing, b: LostThing): number => dearness(b) - dearness(a) || b.worth - a.worth;

export class GrudgeBook {
  private lines: GrudgeLine[] = [];
  private notes: GrudgeNote[] = [];
  private small = 0;

  constructor(private readonly host: GrudgeHost, private readonly registry: () => Registry) {}

  // ---------- while they are here ----------

  /** The note of a party whose people have a place in reach; undefined for any other, which writes nothing. */
  private note(party: EntityId, ctx: TickContext): GrudgeNote | undefined {
    const known = this.notes.find((n) => n.party === party);
    if (known !== undefined) return known;
    const P = ctx.world.entities.get(party, C.Party);
    const taker = TAKERS[P?.purpose ?? 'restless'];
    const row = taker === undefined ? undefined : grudgeKinds(this.registry()).find((k) => k.taker === taker);
    const place = row === undefined ? undefined : P?.beast === undefined ? this.host.nearest(row.places, ctx.tick) : this.host.lair(P.beast.species);
    if (row === undefined || place === undefined) return undefined;
    const note: GrudgeNote = { party, kind: row.id, place, things: [], more: 0, dead: [] };
    this.notes.push(note);
    return note;
  }

  /** 13, as a party leaves the map with a thing of the hall's: before it is gone. */
  carriedOff(itemId: EntityId, party: EntityId, ctx: TickContext): void {
    const note = this.note(party, ctx);
    if (note !== undefined) this.noteItem(itemId, note, ctx);
  }

  /** `inside`: it was in another thing, which counts for all that is small in it, as in 18's count of a party's loot; an artifact in a bin has its line all the same. */
  private noteItem(id: EntityId, note: GrudgeNote, ctx: TickContext, inside = false): void {
    const { entities } = ctx.world;
    const thing = thingOf(ctx, id);
    if (thing === 'small') note.more += inside ? 0 : entities.get(id, C.Item)?.count ?? 0;
    else if (thing !== null) note.things.push(thing);
    for (const one of entities.get(id, C.Container)?.contents ?? []) this.noteItem(one, note, ctx, true);
  }

  /** 18, as a thief leads an animal off the map. True: the book has it, and it is not to be destroyed. */
  ledOff(animalId: EntityId, party: EntityId, ctx: TickContext): boolean {
    const note = this.note(party, ctx);
    const thing = note === undefined ? null : animalThing(ctx, animalId);
    if (note === undefined || thing === null) return false;
    note.things.push(thing);
    return true;
  }

  /** A death: one of ours by one of theirs is noted, and one of theirs settles his own account here. */
  death(event: GameEvent, ctx: TickContext): void {
    const id = event['id'] as EntityId;
    for (const note of this.notes) note.dead = note.dead.filter((d) => d.killer !== id);
    if (event['faction'] !== 'fortress' || event['species'] !== this.registry().table('creatures').index('dwarf')) return;
    const killer = Number(event['killerId'] ?? 0);
    const { entities } = ctx.world;
    const party = killer === 0 || !entities.alive(killer) ? 0 : entities.get(killer, C.Hostile)?.partyId ?? 0;
    const note = party === 0 ? undefined : this.note(party, ctx);
    const species = this.registry().table<{ id: string }>('creatures').byIndex(entities.get(killer, C.Creature)?.species ?? -1)?.id ?? '';
    note?.dead.push({ id, name: String(event['name'] ?? ''), friends: friendsOf(ctx, id), killer, species });
  }

  /** The party is gone: what it got away with is written down. */
  gone(party: EntityId, ctx: TickContext): void {
    const note = this.notes.find((n) => n.party === party);
    if (note === undefined) return;
    this.notes = this.notes.filter((n) => n !== note);
    const { place, kind } = note;
    const written: GrudgeLine[] = [];
    // One line an artifact: there is one of it.
    for (const thing of note.things.filter((t) => t.kind === 'artifact')) written.push(this.line('artifact', place, ctx.tick, [thing], 0));
    const goods = note.things.filter((t) => t.kind !== 'artifact');
    // What a thief slips out with is always written: it is one thing, and he chose it.
    if (goods.length > 0 && (kind === 'theft' || this.worthy(goods))) written.push(this.line(kind, place, ctx.tick, goods, note.more));
    else this.small += note.more + units(goods);
    // One who lies dead or in a cage here has answered for it at the gate.
    const dead = note.dead.filter((d) => !ctx.world.entities.alive(d.killer));
    if (dead.length > 0) {
      const one = new Set(dead.map((d) => d.killer)).size === 1;
      written.push(this.line('kin_killed', place, ctx.tick, [], 0, dead.map(({ id, name, friends }) => ({ id, name, friends })), one ? dead[0]?.species : undefined));
    }
    this.told(written, place, ctx);
  }

  private worthy(things: readonly LostThing[]): boolean {
    return things.some(dear) || things.reduce((sum, t) => sum + t.worth, 0) >= GRUDGE_LEAST_WORTH;
  }

  private line(kind: GrudgeKind, place: string, tick: Tick, things: readonly LostThing[], more: number, dead: readonly LostDwarf[] = [], killer?: string): GrudgeLine {
    const kept = [...things].sort(byDearness);
    const rest = more + units(kept.splice(Math.max(GRUDGE_THINGS_KEPT, kept.filter((t) => t.kind === 'body').length)));
    this.small += rest;
    const years = grudgeKinds(this.registry()).find((k) => k.id === kind)?.years;
    const line: GrudgeLine = {
      id: this.lines.length + 1, kind, place, tick,
      ...(kept.length === 0 ? {} : { things: kept }), ...(rest === 0 ? {} : { more: rest }), ...(dead.length === 0 ? {} : { dead }),
      ...(killer === undefined ? {} : { killer }), ...(years === undefined ? {} : { until: tick + years * TICKS_PER_YEAR }),
    };
    this.lines.push(line);
    return line;
  }

  private told(written: readonly GrudgeLine[], place: string, ctx: TickContext): void {
    if (written.length === 0) return;
    this.host.learn(place, ctx);
    ctx.emit({ type: 'GrudgeWritten', place, lines: written.map((l) => l.id) });
  }

  // ---------- what a raid of our own leaves there ----------

  /** A thing of ours that will not come home from where a raid left it, before it is gone; null: not worth the ink. */
  leaving(itemId: EntityId, ctx: TickContext): LostThing | null {
    const thing = thingOf(ctx, itemId);
    return thing === 'small' ? null : thing;
  }

  /** The body of one who fell there and was not carried home, before he is gone. */
  fallen(id: EntityId, ctx: TickContext): { readonly thing: LostThing; readonly who: LostDwarf } {
    const thing = bodyThing(ctx, id);
    return { thing, who: { id, name: thing.name ?? '', friends: friendsOf(ctx, id) } };
  }

  /** One line for all that a raid left behind: its dead with their kit, or the kit alone. */
  leftThere(place: string, things: readonly LostThing[], dead: readonly LostDwarf[], ctx: TickContext): void {
    if (dead.length === 0 && !this.worthy(things)) return;
    const line = this.line(dead.length > 0 ? 'body_left' : 'kit_left', place, ctx.tick, things, 0, dead);
    this.told([line], place, ctx);
  }

  /** Those of the hall whom a people keeps, a line for each: it stands until he is home or given up. */
  heldThere(place: string, ids: readonly EntityId[], ctx: TickContext): void {
    this.told(ids.map((id) => this.line('kin_held', place, ctx.tick, [], 0, [{ id, name: ctx.world.entities.get(id, C.Creature)?.name ?? '', friends: friendsOf(ctx, id) }])), place, ctx);
  }

  private heldLine(id: EntityId): GrudgeLine | undefined {
    return this.open().find((l) => l.kind === 'kin_held' && l.dead?.some((d) => d.id === id));
  }

  /** He is home, however he came. */
  heldHome(id: EntityId, ctx: TickContext): void {
    const line = this.heldLine(id);
    if (line === undefined) return;
    line.closed = { how: 'home', tick: ctx.tick };
    this.strike([line], [], line.place, ctx);
  }

  /** He is given up: his line is closed, and they owe the hall for a dead dwarf. */
  heldLost(id: EntityId, ctx: TickContext): void {
    const line = this.heldLine(id);
    if (line === undefined) return;
    line.closed = { how: 'lost', tick: ctx.tick };
    this.told([this.line('kin_killed', line.place, ctx.tick, [], 0, line.dead)], line.place, ctx);
  }

  // ---------- striking a line ----------

  /** The things that lie in a place now, with the keys {@link settle} knows them by and when they were lost. */
  lostAt(place: string): { readonly key: string; readonly thing: LostThing; readonly since: Tick }[] {
    return this.open().filter((l) => l.place === place).flatMap((l) => (l.things ?? []).map((thing, k) => ({ key: lostKey(l, k), thing, since: l.tick })).filter(({ thing }) => thing.home === undefined));
  }

  /** The dead of the lines that are open against the place: not those it holds. */
  unavenged(place: string): readonly LostDwarf[] {
    return this.open().filter((l) => l.place === place && l.kind !== 'kin_held').flatMap((l) => l.dead ?? []);
  }

  /** Every dwarf of the hall whom a line, open or closed, has as dead; not one who is held. */
  fallenOfOurs(): { id: EntityId; name: string }[] {
    return this.lines.filter((l) => l.kind !== 'kin_held').flatMap((l) => l.dead ?? []).map(({ id, name }) => ({ id, name }));
  }

  /** A line of the book is open against the place. */
  owes(place: string): boolean {
    return this.open().some((l) => l.place === place);
  }

  private open(): GrudgeLine[] {
    return this.lines.filter((l) => l.closed === undefined);
  }

  /**
   * The one call for a raid that is home (T-1650): `SortiesSystem.settleGrudges(place, { things, won, at }, ctx)`, or this
   * on the road's `host.book`. `things`: the keys of those that came home, as {@link lostAt} gives them, or `all`;
   * `won`: those who held the place fell; `at`: the tile they are laid down on.
   *
   * A raid of the hall's is home from a place: "this thing came home", "those who did it fell". Each thing named is
   * laid down as it was; of one that came home in part the rest lies there still. A line is struck when all its things are home, the bodies among them, and one of dwarves
   * killed in the hall when those who hold the place have fallen. The entities laid down, ascending.
   */
  settle(place: string, news: GrudgeNews, ctx: TickContext): EntityId[] {
    const laid: EntityId[] = [];
    const back: LostThing[] = [];
    const struck: GrudgeLine[] = [];
    // One who is held is home when he is home (`heldHome`).
    for (const line of this.open().filter((l) => l.place === place && l.kind !== 'kin_held')) {
      for (const [k, whole] of (line.things ?? []).map((t, n) => [n, t] as const)) {
        const came = news.things === 'all' ? { count: whole.count } : news.things.find((t) => t.key === lostKey(line, k));
        if (whole.home !== undefined || came === undefined) continue;
        const thing = this.part(line, k, whole, came.count ?? whole.count);
        const id = layThing(ctx, thing, news.at);
        // An artifact that a captain has in his hand is not there to be found.
        if (id === 0 && thing.kind === 'artifact') continue;
        if (id !== 0) laid.push(id);
        this.cameHome(thing, ctx.tick);
        back.push(thing);
      }
      const home = (line.things ?? []).every((t) => t.home !== undefined);
      // Those a raid left behind are owed their way home; those killed at our own door are owed the killers.
      if (!home || (line.dead !== undefined && line.things === undefined && !news.won)) continue;
      line.closed = { how: line.dead !== undefined && news.won ? 'avenged' : 'home', tick: ctx.tick };
      struck.push(line);
    }
    this.strike(struck, back, place, ctx);
    return laid.sort((a, b) => a - b);
  }

  /** What came home of a thing: itself, or some units of it, which the line has at its end from now on. */
  private part(line: GrudgeLine, k: number, whole: LostThing, count: number): LostThing {
    if (count >= whole.count) return whole;
    const some = (n: number): LostThing => ({ ...whole, count: n, worth: Math.round((whole.worth * n) / whole.count) });
    const part = some(count);
    (line.things as LostThing[])[k] = some(whole.count - count);
    line.things?.push(part);
    return part;
  }

  private cameHome(thing: LostThing, tick: Tick): void {
    delete thing.item;
    delete thing.corpse;
    thing.home = tick;
  }

  private strike(struck: readonly GrudgeLine[], back: readonly LostThing[], place: string, ctx: TickContext): void {
    if (struck.length === 0 && back.length === 0) return;
    const ids = (some: readonly (EntityId | undefined)[]): EntityId[] => [...new Set(some.filter((id): id is EntityId => id !== undefined))].sort((a, b) => a - b);
    const dead = struck.flatMap((l) => (l.closed?.how === 'avenged' ? l.dead ?? [] : []));
    ctx.emit({
      type: 'GrudgeStruck', place, lines: struck.map((l) => l.id), how: struck.length === 0 ? 'some' : 'struck',
      owners: ids(back.map((t) => t.ownerId)), makers: ids(back.map((t) => (t.makerId === t.ownerId ? undefined : t.makerId))),
      friends: ids(dead.flatMap((d) => d.friends)), dead: dead.map((d) => d.name),
    });
  }

  /** An artifact is the hall's again, whoever brought it: its line is struck. */
  regained(name: string, ctx: TickContext): void {
    for (const line of this.open()) {
      const thing = line.things?.find((t) => t.kind === 'artifact' && t.name === name && t.home === undefined);
      if (thing === undefined) continue;
      this.cameHome(thing, ctx.tick);
      // Of a line about more than it the rest may lie there still, or be home already.
      if (!(line.things ?? []).every((t) => t.home !== undefined)) continue;
      line.closed = { how: 'home', tick: ctx.tick };
      this.strike([line], [thing], line.place, ctx);
    }
  }

  /** A day is over: what bandits had long enough is sold. */
  day(ctx: TickContext): void {
    for (const line of this.open()) {
      if (line.until === undefined || line.until > ctx.tick || line.things?.some((_thing, k) => this.host.sought(lostKey(line, k))) === true) continue;
      for (const thing of line.things ?? []) {
        if (thing.home !== undefined) continue;
        delete thing.item;
        delete thing.corpse;
        if (thing.kind === 'animal' && thing.who !== undefined && ctx.world.entities.alive(thing.who)) ctx.world.entities.destroy(thing.who);
      }
      line.closed = { how: 'sold', tick: ctx.tick };
      ctx.emit({ type: 'GrudgeStruck', place: line.place, lines: [line.id], how: 'sold', owners: [], makers: [], friends: [], dead: [] });
    }
  }

  // ---------- the book as it is read ----------

  /** Every line, the newest first. `there`: whether an artifact of that name is away and may lie in the place. */
  read(there: (artifact: string) => boolean): GrudgeView[] {
    const lines = new Map<GrudgeKind, number>();
    const next = (kind: GrudgeKind): number => { const n = lines.get(kind) ?? 0; lines.set(kind, n + 1); return n; };
    return this.lines.map((line) => ({
      ...line,
      nth: next(line.kind),
      ...(line.things === undefined ? {} : { things: line.things.map(({ item: _item, corpse: _corpse, ...thing }) => thing) }),
      ...(line.closed === undefined && line.kind === 'artifact' && line.things?.some((t) => !there(t.name ?? '')) ? { onItsWay: true as const } : {}),
    })).reverse();
  }

  /** How many small things were lost besides. */
  uncounted(): number {
    return this.small;
  }

  serialize(): GrudgesState | undefined {
    if (this.lines.length === 0 && this.notes.length === 0 && this.small === 0) return undefined;
    return structuredClone({
      ...(this.lines.length === 0 ? {} : { lines: this.lines }), ...(this.notes.length === 0 ? {} : { notes: this.notes }), ...(this.small === 0 ? {} : { small: this.small }),
    });
  }

  deserialize(state: GrudgesState | undefined): void {
    this.lines = state?.lines ?? [];
    this.notes = state?.notes ?? [];
    this.small = state?.small ?? 0;
  }
}
