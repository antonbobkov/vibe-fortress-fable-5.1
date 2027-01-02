/**
 * Serialization helpers.
 *
 * Implements `04-implementation/save-format.md` § Serialization helpers and the serialization
 * rules of `01-architecture/persistence.md`: plain data only, typed arrays as base64 with a
 * `$type` marker, `Map` and `Set` flattened to sorted arrays, object keys written in sorted order
 * so that two runs that hold the same state write the same bytes.
 *
 * Core migrations live here (`save-format.md` § Migration); there are none yet, because
 * `formatVersion` 1 is the first published version.
 */

/** The element types a typed-array section or marker may carry (`save-format.md`). */
export type TypedArrayCode = 'u8' | 'u16' | 'u32' | 'i8' | 'i16' | 'i32';

export type TypedArray = Uint8Array | Uint16Array | Uint32Array | Int8Array | Int16Array | Int32Array;

/** The `{ "$type": …, "$b64": … }` form a typed array takes inside a JSON section. */
export interface TypedArrayMarker {
  readonly $type: TypedArrayCode;
  readonly $b64: string;
}

export class SerializationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SerializationError';
  }
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_INVERSE: Int16Array = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/** Standard base64 of a byte array. Written out so no platform global is needed in `core`. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8) | (bytes[i + 2] as number);
    out += `${BASE64_ALPHABET[(n >> 18) & 63] as string}${BASE64_ALPHABET[(n >> 12) & 63] as string}${
      BASE64_ALPHABET[(n >> 6) & 63] as string
    }${BASE64_ALPHABET[n & 63] as string}`;
  }
  const left = bytes.length - i;
  if (left === 1) {
    const n = (bytes[i] as number) << 16;
    out += `${BASE64_ALPHABET[(n >> 18) & 63] as string}${BASE64_ALPHABET[(n >> 12) & 63] as string}==`;
  } else if (left === 2) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8);
    out += `${BASE64_ALPHABET[(n >> 18) & 63] as string}${BASE64_ALPHABET[(n >> 12) & 63] as string}${
      BASE64_ALPHABET[(n >> 6) & 63] as string
    }=`;
  }
  return out;
}

/** Inverse of {@link bytesToBase64}. Throws on a character outside the alphabet. */
export function base64ToBytes(text: string): Uint8Array {
  let end = text.length;
  while (end > 0 && text.charCodeAt(end - 1) === 61) end -= 1; // strip '='
  const out = new Uint8Array(Math.floor((end * 3) / 4));
  let at = 0;
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < end; i += 1) {
    const code = text.charCodeAt(i);
    const value = code < 128 ? (BASE64_INVERSE[code] as number) : -1;
    if (value < 0) throw new SerializationError(`not base64 at index ${i}: ${text[i] as string}`);
    acc = (acc << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at] = (acc >> bits) & 0xff;
      at += 1;
    }
  }
  return out;
}

const CODE_OF: readonly [TypedArrayCode, new (n: number) => TypedArray][] = [
  ['u8', Uint8Array],
  ['u16', Uint16Array],
  ['u32', Uint32Array],
  ['i8', Int8Array],
  ['i16', Int16Array],
  ['i32', Int32Array],
];

/** The `save-format.md` element-type code of a typed array. */
export function typedArrayCode(value: TypedArray): TypedArrayCode {
  for (let k = 0; k < CODE_OF.length; k += 1) {
    const row = CODE_OF[k] as [TypedArrayCode, new (n: number) => TypedArray];
    if (value instanceof row[1]) return row[0];
  }
  throw new SerializationError(`unsupported typed array: ${value.constructor.name}`);
}

/** Build an empty typed array for a code. */
export function typedArrayOf(code: TypedArrayCode, length: number): TypedArray {
  for (let k = 0; k < CODE_OF.length; k += 1) {
    const row = CODE_OF[k] as [TypedArrayCode, new (n: number) => TypedArray];
    if (row[0] === code) return new row[1](length);
  }
  throw new SerializationError(`unknown typed array code: ${code}`);
}

export function isTypedArray(value: unknown): value is TypedArray {
  return (
    value instanceof Uint8Array ||
    value instanceof Uint16Array ||
    value instanceof Uint32Array ||
    value instanceof Int8Array ||
    value instanceof Int16Array ||
    value instanceof Int32Array
  );
}

export function isTypedArrayMarker(value: unknown): value is TypedArrayMarker {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return typeof obj['$type'] === 'string' && typeof obj['$b64'] === 'string';
}

/** The raw bytes of a typed array, without copying more than once. */
export function typedArrayBytes(value: TypedArray): Uint8Array {
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

/** Reinterpret bytes as a typed array of the given element type. */
export function typedArrayFromBytes(code: TypedArrayCode, bytes: Uint8Array): TypedArray {
  const empty = typedArrayOf(code, 0);
  const elementSize = empty.BYTES_PER_ELEMENT;
  if (bytes.byteLength % elementSize !== 0) {
    throw new SerializationError(`${bytes.byteLength} bytes is not a whole number of ${code} elements`);
  }
  const out = typedArrayOf(code, bytes.byteLength / elementSize);
  typedArrayBytes(out).set(bytes);
  return out;
}

/** Canonical order for the keys of a `Map` or the members of a `Set`. */
function compareKeys(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * `serializeValue` of `save-format.md`: typed arrays become markers, `Map`s and `Set`s become
 * sorted arrays, objects keep their keys in sorted order, and anything that is not plain data
 * is refused rather than silently written as `{}`.
 */
export function serializeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  const kind = typeof value;
  if (kind === 'number') {
    if (!Number.isFinite(value as number)) {
      throw new SerializationError(`non-finite number in state: ${String(value)}`);
    }
    return value;
  }
  if (kind === 'string' || kind === 'boolean') return value;
  if (kind === 'function' || kind === 'symbol' || kind === 'bigint') {
    throw new SerializationError(`${kind} is not plain data`);
  }
  if (isTypedArray(value)) {
    return { $type: typedArrayCode(value), $b64: bytesToBase64(typedArrayBytes(value)) };
  }
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value instanceof Map) {
    const entries = Array.from(value.entries());
    entries.sort((a, b) => compareKeys(a[0], b[0]));
    return entries.map(([k, v]) => [serializeValue(k), serializeValue(v)]);
  }
  if (value instanceof Set) {
    const members = Array.from(value.values());
    members.sort(compareKeys);
    return members.map(serializeValue);
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  if (proto !== Object.prototype && proto !== null) {
    throw new SerializationError(
      `class instances are not plain data: ${(value as object).constructor?.name ?? 'unknown'}`,
    );
  }
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort()) {
    const field = source[key];
    if (field === undefined) continue;
    out[key] = serializeValue(field);
  }
  return out;
}

/** Inverse of {@link serializeValue}: `$type` markers become typed arrays again. */
export function deserializeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(deserializeValue);
  if (isTypedArrayMarker(value)) return typedArrayFromBytes(value.$type, base64ToBytes(value.$b64));
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source)) out[key] = deserializeValue(source[key]);
  return out;
}

/** JSON text of a value in the canonical form. Two equal states produce equal bytes. */
export function serializeJson(value: unknown): string {
  return JSON.stringify(serializeValue(value));
}

/** The keys of an object in the order {@link serializeJson} writes them: sorted, but whole numbers first, as an object keeps its keys. */
export function canonicalKeys(keys: readonly string[]): string[] {
  return Object.keys(Object.fromEntries(Array.from(keys).sort().map((key) => [key, 0])));
}

/** Rows of a long array that {@link jsonPieces} writes at a time. */
const PIECE_ROWS = 256;
const KEPT_JSON = new WeakMap<object, string>();

/**
 * The text of {@link serializeJson} in pieces, for a writer that stops between them: an object or an array is opened
 * `depth` deep, a long array is written {@link PIECE_ROWS} rows at a time, and all else whole. `never` names the values
 * that never change once they are made: the text of each is written once and kept as long as the value is.
 */
export function* jsonPieces(value: unknown, depth: number, never: ReadonlySet<unknown> = new Set()): Generator<string, void, undefined> {
  const plain = value !== null && typeof value === 'object' && (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype);
  if (plain && never.has(value)) {
    let text = KEPT_JSON.get(value as object);
    if (text === undefined) {
      const pieces: string[] = [];
      for (const piece of jsonPieces(value, depth)) {
        pieces.push(piece);
        yield '';
      }
      KEPT_JSON.set(value as object, text = pieces.join(''));
    }
    yield text;
    return;
  }
  if (!plain || depth <= 0) {
    yield serializeJson(value);
    return;
  }
  let before = '';
  if (Array.isArray(value)) {
    yield '[';
    const long = value.length > PIECE_ROWS;
    for (let k = 0; k < value.length; k += long ? PIECE_ROWS : 1) {
      yield before;
      if (long) yield serializeJson(value.slice(k, k + PIECE_ROWS)).slice(1, -1);
      else yield* jsonPieces(value[k] ?? null, depth - 1, never);
      before = ',';
    }
    yield ']';
    return;
  }
  yield '{';
  for (const key of canonicalKeys(Object.keys(value as object))) {
    const field = (value as Record<string, unknown>)[key];
    if (field === undefined) continue;
    yield `${before}${JSON.stringify(key)}:`;
    yield* jsonPieces(field, depth - 1, never);
    before = ',';
  }
  yield '}';
}

/** Parse canonical JSON text back to a value with its typed arrays restored. */
export function deserializeJson(text: string): unknown {
  return deserializeValue(JSON.parse(text));
}

// ---------- state hashing ----------

/** The prime of {@link StateHasher.number}'s first half, multiplied in twice. */
const PRIME_TWICE = Math.imul(0x01000193, 0x01000193);

/**
 * The mixing function behind the world hash of `simulation-core.md` § Determinism. Two 32-bit
 * words, fed in a fixed order, printed as 16 hex digits. It is the same function
 * `scripts/world-hash.mjs` implements, and `test/unit/world-hash-script.test.ts` pins the two
 * together.
 */
export class StateHasher {
  private h1 = 0x811c9dc5;
  private h2 = 0x01000193;
  private counter = 0;

  /** Mix one 32-bit word. */
  number(value: number): this {
    const v = value | 0;
    this.h1 = Math.imul(this.h1 ^ (v & 0xffff), 0x01000193) >>> 0;
    this.h1 = Math.imul(this.h1 ^ ((v >>> 16) & 0xffff), 0x01000193) >>> 0;
    this.counter = (this.counter + 1) >>> 0;
    this.h2 = Math.imul(this.h2 + v + this.counter, 0x85ebca6b) >>> 0;
    return this;
  }

  /** Mix a string, code unit by code unit, length first. */
  string(value: string): this {
    this.number(value.length);
    let h1 = this.h1 | 0;
    let h2 = this.h2 | 0;
    let counter = this.counter | 0;
    for (let i = 0; i < value.length; i += 1) {
      const v = value.charCodeAt(i);
      h1 = Math.imul(h1 ^ v, PRIME_TWICE);
      counter = (counter + 1) | 0;
      h2 = Math.imul((h2 + v + counter) | 0, 0x85ebca6b);
    }
    this.h1 = h1 >>> 0;
    this.h2 = h2 >>> 0;
    this.counter = counter >>> 0;
    return this;
  }

  /** Mix the elements of a typed array, length first. */
  array(values: ArrayLike<number>): this {
    this.number(values.length);
    // The map's grids are most of a world: each kind of array has a loop of its own, which the engine compiles for it alone.
    if (values instanceof Uint8Array) this.bytes(values);
    else if (values instanceof Uint16Array) this.words(values);
    else if (values instanceof Int8Array) this.signed(values);
    else for (let i = 0; i < values.length; i += 1) this.number(values[i] as number);
    return this;
  }

  /** What {@link number} does for each of them: the upper half of such a word is 0, so its two multiplications are one. */
  private bytes(values: Uint8Array): void {
    let h1 = this.h1 | 0;
    let h2 = this.h2 | 0;
    let counter = this.counter | 0;
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i] as number;
      h1 = Math.imul(h1 ^ v, PRIME_TWICE);
      counter = (counter + 1) | 0;
      h2 = Math.imul((h2 + v + counter) | 0, 0x85ebca6b);
    }
    this.h1 = h1 >>> 0;
    this.h2 = h2 >>> 0;
    this.counter = counter >>> 0;
  }

  /** {@link bytes} for 16-bit words. */
  private words(values: Uint16Array): void {
    let h1 = this.h1 | 0;
    let h2 = this.h2 | 0;
    let counter = this.counter | 0;
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i] as number;
      h1 = Math.imul(h1 ^ v, PRIME_TWICE);
      counter = (counter + 1) | 0;
      h2 = Math.imul((h2 + v + counter) | 0, 0x85ebca6b);
    }
    this.h1 = h1 >>> 0;
    this.h2 = h2 >>> 0;
    this.counter = counter >>> 0;
  }

  /** {@link bytes} for signed ones: the upper half of a word below 0 is all ones. */
  private signed(values: Int8Array): void {
    let h1 = this.h1 | 0;
    let h2 = this.h2 | 0;
    let counter = this.counter | 0;
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i] as number;
      h1 = Math.imul(Math.imul(h1 ^ (v & 0xffff), 0x01000193) ^ ((v >> 31) & 0xffff), 0x01000193);
      counter = (counter + 1) | 0;
      h2 = Math.imul((h2 + v + counter) | 0, 0x85ebca6b);
    }
    this.h1 = h1 >>> 0;
    this.h2 = h2 >>> 0;
    this.counter = counter >>> 0;
  }

  /** Mix any plain value through its canonical JSON. */
  value(value: unknown): this {
    return this.string(serializeJson(value));
  }

  digest(): string {
    return `${(this.h1 >>> 0).toString(16).padStart(8, '0')}${(this.h2 >>> 0).toString(16).padStart(8, '0')}`;
  }
}

// ---------- core migrations ----------

/** A migration from one core `formatVersion` to the next. */
export type CoreMigration = (sections: Record<string, unknown>) => Record<string, unknown>;

/**
 * `save-format.md` § Migration: core migrations keyed by the version they migrate *from*. Empty
 * while `formatVersion` 1 is the only published version; a new version adds one entry.
 */
export const CORE_MIGRATIONS: Readonly<Record<number, CoreMigration>> = Object.freeze({});

/** Apply every core migration in sequence from `fromVersion` up to `toVersion`. */
export function migrateCore(
  sections: Record<string, unknown>,
  fromVersion: number,
  toVersion: number,
): Record<string, unknown> {
  let state = sections;
  for (let v = fromVersion; v < toVersion; v += 1) {
    const step = CORE_MIGRATIONS[v];
    if (step === undefined) throw new SerializationError(`no core migration from formatVersion ${v}`);
    state = step(state);
  }
  return state;
}
