/**
 * A film: how a set of plain trees changed over time, written down small, and played again without what changed them.
 *
 * The trees are named by a subject (a number) and a part (a string); an entity and its component, for the one film there
 * is (`src/app/pocket-film.ts`). Of each leaf only its changes are kept. A leaf's changes lie side by side, so that what
 * grows by the same step each time is the same letters over and over, and the save's own packing does the rest. All of
 * it is text and plain lists: a save writes a film as it is.
 *
 * Content is named by its string id wherever `id-fields.ts` knows of it, so a row added to a table changes no film.
 */

import { ID_FIELDS } from './id-fields';
import type { GameEvent } from './events';
import type { Registry } from './registry';

/** How a leaf changed. A list or a record is made empty, and what is in it follows. */
enum Op { Int, Text, Float, True, False, None, Record, List, Gone, Length, Bytes, /** A row of the leaf's table, by its string id. */ Id }

/** Kinds of numbers lists the bytes of a component are held in. */
const TYPED = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array, f64: Float64Array } as const;
type TypedCode = keyof typeof TYPED;
type Typed = InstanceType<(typeof TYPED)[TypedCode]>;

export interface Film {
  readonly version: 1;
  /** How many ticks it runs. */
  readonly ticks: number;
  readonly words: readonly string[];
  /** Every leaf that ever changed: the number of what it is in (-1: a part itself) and its name there, in `words`. */
  readonly leaves: readonly (readonly [inside: number, name: number])[];
  /** The changes in the order of `leaves`: whose and how many, when, and to what. */
  readonly who: string;
  readonly when: string;
  readonly what: string;
  /** What was told as it happened: every shape of an event (its type, and each field with how it is written), then which came when, and their fields. */
  readonly shapes: readonly (readonly [type: number, ...fields: (readonly [name: number, as: number])[]])[];
  readonly told: string;
  readonly fields: string;
}

// ---------- numbers as letters ----------

/** The letters a save writes as they are: no quote and no backslash. The first half ends a number, the other says that it goes on. */
const LETTERS = Array.from({ length: 92 }, (_, k) => String.fromCharCode(35 + k)).filter((c) => c !== '\\').slice(0, 90);
const HALF = 45;
const VALUE_OF = new Int16Array(128).fill(-1);
LETTERS.forEach((c, k) => { VALUE_OF[c.charCodeAt(0)] = k; });

class Letters {
  text = '';
  count(n: number): void {
    let rest = n;
    while (rest >= HALF) {
      this.text += LETTERS[HALF + (rest % HALF)] as string;
      rest = Math.floor(rest / HALF);
    }
    this.text += LETTERS[rest] as string;
  }
  /** One that may be below nothing. */
  step(n: number): void { this.count(n < 0 ? -2 * n - 1 : 2 * n); }
}

class Reading {
  private at = 0;
  constructor(private readonly text: string) {}
  get done(): boolean { return this.at >= this.text.length; }
  count(): number {
    let out = 0;
    let by = 1;
    for (;;) {
      const v = VALUE_OF[this.text.charCodeAt(this.at)] ?? -1;
      this.at += 1;
      if (v < 0) throw new Error('film: it breaks off');
      if (v < HALF) return out + v * by;
      out += (v - HALF) * by;
      by *= HALF;
    }
  }
  step(): number {
    const n = this.count();
    return n % 2 === 1 ? -(n + 1) / 2 : n / 2;
  }
}

const INT_MOST = 2 ** 48;
const isInt = (n: number): boolean => Number.isInteger(n) && Math.abs(n) < INT_MOST && !Object.is(n, -0);

// ---------- the leaves ----------

/** The table each id field names, by its path with `[]` for any place in a list. */
const TABLE_OF: ReadonlyMap<string, string> = new Map(ID_FIELDS.map((f) => [`${f.component}.${f.path}`, f.table]));

class Leaf {
  readonly kids = new Map<string, Leaf>();
  readonly path: string;
  readonly table: string | undefined;
  constructor(readonly id: number, readonly inside: Leaf | null, readonly name: string) {
    this.path = inside === null ? name : /^\d+$/.test(name) ? `${inside.path}[]` : `${inside.path}.${name}`;
    this.table = TABLE_OF.get(this.path);
  }
}

class Words {
  readonly list: string[] = [];
  private readonly known = new Map<string, number>();
  of(word: string): number {
    let k = this.known.get(word);
    if (k === undefined) {
      k = this.list.length;
      this.list.push(word);
      this.known.set(word, k);
    }
    return k;
  }
}

// ---------- making one ----------

type Tree = Record<string, unknown>;
interface Track { readonly op: Op; readonly by: Map<number, { readonly when: number[]; readonly what: number[] }> }
/** A record as it was last seen: its fields in their order. */
class Seen { constructor(readonly names: readonly string[], readonly values: unknown[]) {} }
export interface FilmedPart { readonly root: Leaf; readonly seen: Map<number, unknown> }
/** How an event's field is written. */
enum As { Int, Text, Plain }

export class FilmMaker {
  private tick = 0;
  private readonly words = new Words();
  private readonly parts = new Map<string, FilmedPart>();
  private readonly leaves: Leaf[] = [];
  /** By leaf, and by how it changed. */
  private readonly tracks: Track[][] = [];
  private readonly shapes = new Map<string, { readonly n: number; readonly type: number; readonly fields: readonly (readonly [string, As])[] }>();
  private readonly events: { readonly at: number; readonly shape: number; readonly values: readonly number[] }[] = [];

  constructor(private readonly registry: Registry) {}

  /** What is seen from now on is of this tick. */
  at(tick: number): void { this.tick = tick; }

  /** The part of that name, whosever it is. */
  part(name: string): FilmedPart {
    let part = this.parts.get(name);
    if (part === undefined) this.parts.set(name, part = { root: this.leaf(null, name), seen: new Map() });
    return part;
  }

  /** A part of a subject as it is now; undefined: it has none. */
  see(subject: number, part: FilmedPart, now: unknown): void {
    const was = part.seen.get(subject);
    if (now === undefined) {
      if (was !== undefined) this.write(part.root, Op.Gone, subject, 0);
      part.seen.delete(subject);
      return;
    }
    const next = this.look(part.root, subject, was, now);
    if (next !== was) part.seen.set(subject, next);
  }

  /** Nothing of a subject is compared with any more; what is said of its going is the caller's. */
  forget(subject: number): void {
    this.parts.forEach(({ seen }) => { seen.delete(subject); });
  }

  tell(event: GameEvent): void {
    const fields: (readonly [string, As])[] = [];
    const values: number[] = [];
    for (const [name, value] of Object.entries(event)) {
      if (name === 'type' || value === undefined) continue;
      const as = typeof value === 'number' && isInt(value) ? As.Int : typeof value === 'string' ? As.Text : As.Plain;
      fields.push([name, as]);
      values.push(as === As.Int ? value as number : this.words.of(as === As.Text ? value as string : JSON.stringify(value)));
    }
    const key = `${event.type} ${fields.map((f) => f.join(' ')).join(' ')}`;
    let shape = this.shapes.get(key);
    if (shape === undefined) this.shapes.set(key, shape = { n: this.shapes.size, type: this.words.of(event.type), fields });
    this.events.push({ at: this.tick, shape: shape.n, values });
  }

  private leaf(inside: Leaf | null, name: string): Leaf {
    const leaf = new Leaf(this.leaves.length, inside, name);
    this.leaves.push(leaf);
    this.tracks.push([]);
    inside?.kids.set(name, leaf);
    return leaf;
  }

  private write(leaf: Leaf, op: Op, subject: number, value: number): void {
    const tracks = this.tracks[leaf.id] as Track[];
    let track = tracks.find((t) => t.op === op);
    if (track === undefined) tracks.push(track = { op, by: new Map() });
    let own = track.by.get(subject);
    if (own === undefined) track.by.set(subject, own = { when: [], what: [] });
    own.when.push(this.tick);
    if (op !== Op.True && op !== Op.False && op !== Op.None && op !== Op.Record && op !== Op.List && op !== Op.Gone) own.what.push(value);
  }

  /** Write down what differs from `was`; gives back what to compare with the next time. */
  private look(leaf: Leaf, subject: number, was: unknown, now: unknown): unknown {
    if (typeof now !== 'object' || now === null) {
      if (now !== was) this.plain(leaf, subject, now);
      return now;
    }
    if (ArrayBuffer.isView(now)) {
      const list = now as Typed;
      let old = was as Typed | undefined;
      if (old?.constructor !== list.constructor || old.length !== list.length) {
        const code = (Object.keys(TYPED) as TypedCode[]).find((c) => list instanceof TYPED[c]) as TypedCode;
        this.write(leaf, Op.Bytes, subject, this.words.of(`${code}${list.length}`));
        old = new TYPED[code](list.length);
      }
      for (let k = 0; k < list.length; k += 1) {
        if (old[k] === list[k]) continue;
        this.plain(this.kid(leaf, String(k)), subject, list[k]);
        old[k] = list[k] as number;
      }
      return old;
    }
    if (Array.isArray(now)) {
      let old = was as unknown[];
      if (!Array.isArray(was)) {
        this.write(leaf, Op.List, subject, 0);
        old = [];
      } else if (old.length > now.length) {
        this.write(leaf, Op.Length, subject, now.length);
        old.length = now.length;
      }
      for (let k = 0; k < now.length; k += 1) {
        const value = (now[k] ?? null) as unknown;
        if (value !== old[k]) old[k] = this.look(this.kid(leaf, String(k)), subject, old[k], value);
      }
      return old;
    }
    const [names, values] = [Object.keys(now), Object.values(now) as unknown[]];
    let old = was as Seen;
    if (!(was instanceof Seen)) {
      this.write(leaf, Op.Record, subject, 0);
      old = new Seen([], []);
    }
    let same = names.length === old.names.length;
    for (let k = 0; same && k < names.length; k += 1) same = names[k] === old.names[k];
    if (!same) {
      const had = new Map(old.names.map((name, k) => [name, old.values[k]]));
      for (const [name, value] of had) if (value !== undefined && (now as Tree)[name] === undefined) this.write(this.kid(leaf, name), Op.Gone, subject, 0);
      old = new Seen(names, names.map((name, k) => (values[k] === undefined ? undefined : had.get(name))));
    }
    for (let k = 0; k < names.length; k += 1) {
      const value = values[k];
      if (value === old.values[k]) continue;
      const kid = this.kid(leaf, names[k] as string);
      if (value === undefined) {
        this.write(kid, Op.Gone, subject, 0);
        old.values[k] = undefined;
      } else old.values[k] = this.look(kid, subject, old.values[k], value);
    }
    return old;
  }

  private plain(leaf: Leaf, subject: number, now: unknown): void {
    if (typeof now === 'string') this.write(leaf, Op.Text, subject, this.words.of(now));
    else if (typeof now === 'boolean') this.write(leaf, now ? Op.True : Op.False, subject, 0);
    else if (typeof now !== 'number') this.write(leaf, Op.None, subject, 0);
    else if (leaf.table !== undefined && now > 0) this.write(leaf, Op.Id, subject, this.words.of(this.registry.table(leaf.table).idOf(now)));
    else if (isInt(now)) this.write(leaf, Op.Int, subject, now);
    else this.write(leaf, Op.Float, subject, this.words.of(String(now)));
  }

  private kid(leaf: Leaf, name: string): Leaf {
    return leaf.kids.get(name) ?? this.leaf(leaf, name);
  }

  finish(): Film {
    const [who, when, what, told, fields] = [new Letters(), new Letters(), new Letters(), new Letters(), new Letters()];
    this.tracks.forEach((tracks) => {
      who.count(tracks.length);
      for (const { op, by } of tracks) {
        who.count(op);
        who.count(by.size);
        let [subject, first, last] = [0, 0, 0];
        for (const [id, own] of by) {
          who.step(id - subject);
          who.count(own.when.length - 1);
          subject = id;
          // Things of a kind are much the same as they come: each begins where the one before it did.
          last = first;
          own.when.forEach((tick, k) => { when.count(k === 0 ? tick : tick - (own.when[k - 1] as number)); });
          own.what.forEach((value, k) => {
            if (op === Op.Int) what.step(value - last);
            else what.count(value);
            last = value;
            if (k === 0) first = value;
          });
        }
      }
    });
    const columns = new Map<number, number>();
    let at = 0;
    for (const event of this.events) {
      told.count(event.at - at);
      told.count(event.shape);
      at = event.at;
    }
    // A field of one shape after another, each number as its step from the last.
    [...this.shapes.values()].forEach((shape) => {
      const own = this.events.filter((e) => e.shape === shape.n);
      shape.fields.forEach(([, as], k) => {
        columns.set(k, 0);
        for (const { values } of own) {
          const value = values[k] as number;
          if (as === As.Int) fields.step(value - (columns.get(k) as number));
          else fields.count(value);
          columns.set(k, value);
        }
      });
    });
    return {
      version: 1, ticks: this.tick,
      leaves: this.leaves.map((leaf) => [leaf.inside?.id ?? -1, this.words.of(leaf.name)] as const),
      shapes: [...this.shapes.values()].map(({ type, fields: own }) => [type, ...own.map(([name, as]) => [this.words.of(name), as] as const)] as const),
      words: this.words.list, who: who.text, when: when.text, what: what.text, told: told.text, fields: fields.text,
    };
  }
}

// ---------- playing one ----------

interface Change { readonly leaf: Leaf; readonly op: Op; readonly subject: number; readonly value: number }

export interface FilmTick {
  /** The parts that changed, each once: whose, which, and what it is now (undefined: gone). The trees are the film's own: they go on changing. */
  readonly parts: readonly { readonly subject: number; readonly part: string; readonly value: unknown }[];
  readonly events: readonly GameEvent[];
}

/** A film read once, to be played as often as one likes from its beginning. */
export class FilmReel {
  readonly ticks: number;
  private readonly changes: Change[][] = [];
  private readonly events = new Map<number, GameEvent[]>();
  private readonly words: readonly string[];
  private trees = new Map<number, Map<string, unknown>>();
  private next = 0;

  constructor(film: Film, private readonly registry: Registry) {
    if (film.version !== 1) throw new Error('film: of another version');
    this.ticks = film.ticks;
    this.words = film.words;
    for (let t = 0; t <= film.ticks; t += 1) this.changes.push([]);
    const [who, when, what] = [new Reading(film.who), new Reading(film.when), new Reading(film.what)];
    const leaves: Leaf[] = [];
    for (const [inside, name] of film.leaves) leaves.push(new Leaf(leaves.length, leaves[inside] ?? null, this.word(name)));
    for (const leaf of leaves) {
      for (let tracks = who.count(); tracks > 0; tracks -= 1) {
        const op = who.count() as Op;
        let [subject, first, last] = [0, 0, 0];
        for (let n = who.count(); n > 0; n -= 1) {
          subject += who.step();
          last = first;
          let tick = 0;
          const times = who.count() + 1;
          for (let k = 0; k < times; k += 1) {
            tick += when.count();
            const value = op === Op.Int ? last + what.step() : op === Op.Text || op === Op.Id || op === Op.Float || op === Op.Length || op === Op.Bytes ? what.count() : 0;
            last = value;
            if (k === 0) first = value;
            (this.changes[tick] as Change[]).push({ leaf, op, subject, value });
          }
        }
      }
    }
    this.readEvents(film);
  }

  private word(k: number): string {
    const word = this.words[k];
    if (word === undefined) throw new Error('film: a word is missing');
    return word;
  }

  private readEvents(film: Film): void {
    const [told, fields] = [new Reading(film.told), new Reading(film.fields)];
    const order: { readonly at: number; readonly shape: number; readonly event: Tree }[] = [];
    for (let at = 0; !told.done;) {
      at += told.count();
      const shape = told.count();
      order.push({ at, shape, event: { type: this.word((film.shapes[shape] as Film['shapes'][number])[0]) } });
    }
    film.shapes.forEach(([, ...named], n) => {
      const own = order.filter((o) => o.shape === n);
      for (const [name, as] of named) {
        let last = 0;
        for (const { event } of own) {
          last = as === As.Int ? last + fields.step() : fields.count();
          event[this.word(name)] = as === As.Int ? last : as === As.Text ? this.word(last) : JSON.parse(this.word(last)) as unknown;
        }
      }
    });
    for (const { at, event } of order) {
      const now = this.events.get(at);
      if (now === undefined) this.events.set(at, [event as unknown as GameEvent]);
      else now.push(event as unknown as GameEvent);
    }
  }

  /** Back to before the first tick. */
  rewind(): void {
    this.trees = new Map();
    this.next = 0;
  }

  /** The next tick, the first time that of tick 0. */
  play(): FilmTick {
    const tick = this.next;
    this.next += 1;
    const touched = new Map<string, { subject: number; part: string; leaf: Leaf }>();
    for (const change of this.changes[tick] ?? []) {
      this.apply(change);
      let root = change.leaf;
      while (root.inside !== null) root = root.inside;
      const key = `${change.subject} ${root.name}`;
      if (!touched.has(key)) touched.set(key, { subject: change.subject, part: root.name, leaf: root });
    }
    return {
      parts: [...touched.values()].map(({ subject, part }) => ({ subject, part, value: this.trees.get(subject)?.get(part) })),
      events: this.events.get(tick) ?? [],
    };
  }

  private apply({ leaf, op, subject, value }: Change): void {
    let parts = this.trees.get(subject);
    if (parts === undefined) this.trees.set(subject, parts = new Map());
    const now = this.valueOf(leaf, op, value);
    if (leaf.inside === null) {
      if (op === Op.Gone) parts.delete(leaf.name);
      else if (op === Op.Length) (parts.get(leaf.name) as unknown[]).length = value;
      else parts.set(leaf.name, now);
      return;
    }
    const into = this.within(leaf.inside, parts);
    if (op === Op.Gone) delete into[leaf.name];
    else if (op === Op.Length) (into[leaf.name] as unknown[]).length = value;
    else into[leaf.name] = now;
  }

  private within(leaf: Leaf, parts: ReadonlyMap<string, unknown>): Tree {
    return (leaf.inside === null ? parts.get(leaf.name) : this.within(leaf.inside, parts)[leaf.name]) as Tree;
  }

  private valueOf(leaf: Leaf, op: Op, value: number): unknown {
    switch (op) {
      case Op.Int: return value;
      case Op.Text: return this.word(value);
      case Op.Id: return this.registry.table(leaf.table ?? '').index(this.word(value));
      case Op.Float: return Number(this.word(value));
      case Op.True: return true;
      case Op.False: return false;
      case Op.Record: return {};
      case Op.List: return [];
      case Op.Bytes: {
        const word = this.word(value);
        const code = (Object.keys(TYPED) as TypedCode[]).find((c) => word.startsWith(c)) as TypedCode;
        return new TYPED[code](Number(word.slice(code.length)));
      }
      case Op.None:
      case Op.Gone:
      case Op.Length: return null;
    }
  }
}
