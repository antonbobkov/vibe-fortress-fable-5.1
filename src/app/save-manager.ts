/**
 * The save container.
 *
 * Implements `04-implementation/save-format.md` § Container, § Header JSON, § Sections and
 * § Load procedure steps 1-3, and the storage and failure rules of
 * `01-architecture/persistence.md`. What goes *into* the sections is each owner's business;
 * this module only writes, reads, orders and version-checks them.
 */

import { compressor as platformCompressor, type Compressor } from '@platform/compress';
import {
  base64ToBytes,
  bytesToBase64,
  deserializeJson,
  serializeJson,
  typedArrayBytes,
  typedArrayCode,
  typedArrayFromBytes,
  type TypedArray,
  type TypedArrayCode,
} from '@core/serialize';
import type { StorageAdapter } from '@platform/storage';
import type { Registry } from '@core/registry';
import { isLater, RELEASE } from './release';

export const SAVE_MAGIC = 'DHLM';

/** `save-format.md` § Container: the only published version. */
export const SAVE_FORMAT_VERSION = 1;

/** `save-format.md` § Sections (in order). Typed sections carry `:code` after the name. */
export const SECTION_ORDER: readonly string[] = Object.freeze([
  'world',
  'map.kind',
  'map.material',
  'map.fluid',
  'map.designation',
  'map.flags',
  'map.tempOverride',
  'map.buildingAt',
  'map.chunkFluidCounts',
  'entities',
  'fortress',
  'calendar',
  'rng',
  'systems',
  'commandLog',
  'ui',
]);

/** 0 = JSON, 1 = typed array (`save-format.md` § Container). */
export type SectionKind = 0 | 1;

export interface SaveSection {
  /** For a typed section the element type follows a colon, e.g. `map.kind:u8`. */
  readonly name: string;
  readonly kind: SectionKind;
  readonly bytes: Uint8Array;
}

export interface SaveThumbnail {
  readonly cols: number;
  readonly rows: number;
  /** base64 of glyph, fg, bg triples. */
  readonly cells: string;
}

export type SaveKind = 'manual' | 'auto' | 'snapshot' | 'final';

/** How a fortress ended, in its final save's header: the hall fell silent, it retired, or it was abandoned. */
export type SaveEnd = 'fell' | 'retired' | 'abandoned';

/** `save-format.md` § Header JSON. */
export interface SaveHeader {
  readonly formatVersion: number;
  readonly gameVersion: string;
  readonly seed: string;
  readonly fortress: string;
  readonly calendar: { readonly tick: number; readonly year: number; readonly season: number; readonly day: number };
  readonly contentHash: string;
  readonly compressed: boolean;
  readonly population: number;
  readonly wealth: number;
  readonly playTimeSeconds: number;
  readonly thumbnail?: SaveThumbnail;
  readonly kind: SaveKind;
  /** A fortress started in the embark's testing mode (`02` § Testing mode); absent for a normal one. */
  readonly testing?: boolean;
  /** A final save's end (`save-format.md` § Header JSON); absent in any other save, and in a final save written before it was kept. */
  readonly end?: SaveEnd;
  /** The release of the game that wrote it (`save-format.md` § Releases); absent from a build that is not the site's, and in a save written before it was kept. */
  readonly release?: number;
}

/**
 * An error the player may be shown (the Load screen, an import): its words are the strings key
 * `key` filled with `params` (`ui.load.error.*`, `persistence.md` § Failure handling). Its message
 * is for the console and the tests, in the code's own words.
 */
export class WordedError extends Error {
  readonly key: string;
  readonly params: Readonly<Record<string, string | number>>;

  constructor(message: string, key: string, params: Readonly<Record<string, string | number>> = {}) {
    super(message);
    this.key = key;
    this.params = params;
  }
}

/** A container that cannot be read: by default "the save is damaged" (`ui.load.error.damaged`). */
export class SaveFormatError extends WordedError {
  constructor(message: string, key = 'ui.load.error.damaged', params: Readonly<Record<string, string | number>> = {}) {
    super(message, key, params);
    this.name = 'SaveFormatError';
  }
}

/** The words for a save that a newer version of the game made. */
export const NEWER_KEY = 'ui.load.error.newer';

/** `save-format.md` § Load procedure step 1: refused if `formatVersion > supported`. */
export class SaveVersionError extends WordedError {
  readonly found: number;
  readonly supported: number;

  constructor(found: number, supported: number) {
    super(`this save needs a newer game version (save format ${found}, this build reads ${supported})`, NEWER_KEY);
    this.name = 'SaveVersionError';
    this.found = found;
    this.supported = supported;
  }
}

/** `save-format.md` § Load procedure step 2: a save of a later release than the page's is refused. */
export class SaveReleaseError extends WordedError {
  constructor(found: unknown, own: number | null) {
    super(`this save is of release ${String(found)}, this page of ${String(own)}`, NEWER_KEY);
    this.name = 'SaveReleaseError';
  }
}

/** A save was not written or deleted: under its id lies one of a later release, which stays. */
export class LaterSaveThere extends Error {
  constructor(readonly id: string) {
    super(`a save of a later release lies under ${id}`);
    this.name = 'LaterSaveThere';
  }
}

/** Runs a step of reading a save: an error of the code's own (a value that is not what it expects) means the save is damaged, and the player reads that. */
export function orDamaged<T>(step: () => T): T {
  try {
    return step();
  } catch (error) {
    if (error instanceof WordedError) throw error;
    const damaged = new SaveFormatError(`the save cannot be read: ${error instanceof Error ? error.message : String(error)}`);
    damaged.cause = error;
    throw damaged;
  }
}

/** Whether a save did not open for what it holds, and not for what it is or where it is kept. */
export function isDamage(error: unknown): boolean {
  return error instanceof WordedError && (error.key === 'ui.load.error.damaged' || error.key === 'ui.load.error.section');
}

/** The words of an error the Load screen or an import shows: a {@link WordedError}'s key, or the message of any other. */
export function errorWords(strings: { get(key: string, params?: Readonly<Record<string, string | number>>): string }, error: unknown): string {
  if (error instanceof WordedError) return strings.get(error.key, error.params);
  return error instanceof Error ? error.message : String(error);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// ---------- sections ----------

/** A JSON section; the value goes through the canonical serializer of `core/serialize.ts`. */
export function jsonSection(name: string, value: unknown): SaveSection {
  if (name.includes(':')) throw new SaveFormatError(`a JSON section name may not carry a type: ${name}`);
  return { name, kind: 0, bytes: encoder.encode(serializeJson(value)) };
}

/** The section {@link jsonSection} makes, a piece at a time: it yields wherever the writer may stop. */
export function* jsonSectionSteps(name: string, pieces: Iterable<string>): Generator<undefined, SaveSection, undefined> {
  if (name.includes(':')) throw new SaveFormatError(`a JSON section name may not carry a type: ${name}`);
  let bytes = new Uint8Array(1 << 16);
  let length = 0;
  let text = '';
  const write = (): void => {
    // A letter takes three bytes at most.
    if (length + text.length * 3 > bytes.byteLength) {
      const more = new Uint8Array(Math.max(bytes.byteLength * 2, length + text.length * 3));
      more.set(bytes.subarray(0, length));
      bytes = more;
    }
    length += encoder.encodeInto(text, bytes.subarray(length)).written;
    text = '';
  };
  for (const piece of pieces) {
    text += piece;
    if (text.length >= 1 << 14) write();
    yield undefined;
  }
  write();
  return { name, kind: 0, bytes: bytes.slice(0, length) };
}

/** A typed-array section; the element type is appended to the name, as the format requires. */
export function typedSection(name: string, array: TypedArray): SaveSection {
  const base = name.includes(':') ? (name.split(':')[0] as string) : name;
  return { name: `${base}:${typedArrayCode(array)}`, kind: 1, bytes: new Uint8Array(typedArrayBytes(array)) };
}

/** The base name of a section, without the `:code` of a typed one. */
export function sectionBaseName(name: string): string {
  const at = name.indexOf(':');
  return at < 0 ? name : name.slice(0, at);
}

/** The element type of a typed section. */
export function sectionElementType(name: string): TypedArrayCode {
  const at = name.indexOf(':');
  if (at < 0) throw new SaveFormatError(`section ${name} carries no element type`);
  return name.slice(at + 1) as TypedArrayCode;
}

export function readJsonSection(section: SaveSection): unknown {
  if (section.kind !== 0) throw new SaveFormatError(`section ${section.name} is not JSON`);
  return deserializeJson(decoder.decode(section.bytes));
}

export function readTypedSection(section: SaveSection): TypedArray {
  if (section.kind !== 1) throw new SaveFormatError(`section ${section.name} is not a typed array`);
  return typedArrayFromBytes(sectionElementType(section.name), section.bytes);
}

/**
 * Sections in the documented order; anything the document does not name keeps its relative
 * position after the ones it does.
 */
export function orderSections(sections: readonly SaveSection[]): SaveSection[] {
  const rank = (section: SaveSection): number => {
    const at = SECTION_ORDER.indexOf(sectionBaseName(section.name));
    return at < 0 ? SECTION_ORDER.length : at;
  };
  return sections
    .map((section, index) => ({ section, index, rank: rank(section) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index))
    .map((row) => row.section);
}

// ---------- the container ----------

function encodeSectionStream(sections: readonly SaveSection[]): Uint8Array {
  let length = 4;
  const names = sections.map((s) => encoder.encode(s.name));
  for (let k = 0; k < sections.length; k += 1) {
    length += 2 + (names[k] as Uint8Array).byteLength + 1 + 4 + (sections[k] as SaveSection).bytes.byteLength;
  }
  const out = new Uint8Array(length);
  const view = new DataView(out.buffer);
  let at = 0;
  view.setUint32(at, sections.length, true);
  at += 4;
  for (let k = 0; k < sections.length; k += 1) {
    const section = sections[k] as SaveSection;
    const name = names[k] as Uint8Array;
    view.setUint16(at, name.byteLength, true);
    at += 2;
    out.set(name, at);
    at += name.byteLength;
    view.setUint8(at, section.kind);
    at += 1;
    view.setUint32(at, section.bytes.byteLength, true);
    at += 4;
    out.set(section.bytes, at);
    at += section.bytes.byteLength;
  }
  return out;
}

function decodeSectionStream(bytes: Uint8Array): SaveSection[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 4) throw new SaveFormatError('the section stream is truncated');
  const count = view.getUint32(0, true);
  const out: SaveSection[] = [];
  let at = 4;
  for (let k = 0; k < count; k += 1) {
    if (at + 2 > bytes.byteLength) throw new SaveFormatError(`section ${k} is truncated`);
    const nameLength = view.getUint16(at, true);
    at += 2;
    const name = decoder.decode(bytes.subarray(at, at + nameLength));
    at += nameLength;
    const kind = view.getUint8(at) as SectionKind;
    at += 1;
    const byteLength = view.getUint32(at, true);
    at += 4;
    if (at + byteLength > bytes.byteLength) throw new SaveFormatError(`section ${name} is truncated`);
    out.push({ name, kind, bytes: bytes.slice(at, at + byteLength) });
    at += byteLength;
  }
  return out;
}

/**
 * Write the container of `save-format.md` § Container. The header records whether the body was
 * actually compressed, so a platform without `CompressionStream` writes a readable save.
 */
export async function writeSave(
  header: Omit<SaveHeader, 'formatVersion' | 'compressed'>,
  sections: readonly SaveSection[],
  compress: Compressor = platformCompressor,
): Promise<Uint8Array> {
  return sealSave(header, await packSections(sections, compress));
}

/** The body of a save: its sections in one stream, compressed when the platform can. */
export interface SaveBody { readonly compressed: boolean; readonly bytes: Uint8Array }

export async function packSections(sections: readonly SaveSection[], compress: Compressor = platformCompressor): Promise<SaveBody> {
  const raw = encodeSectionStream(orderSections(sections));
  const compressed = compress.available;
  return { compressed, bytes: compressed ? await compress.deflateRaw(raw) : raw };
}

/** The container of a body: two saves of one moment differ in the header alone. */
export function sealSave(header: Omit<SaveHeader, 'formatVersion' | 'compressed'>, { compressed, bytes: body }: SaveBody): Uint8Array {
  const full: SaveHeader = { ...header, formatVersion: SAVE_FORMAT_VERSION, compressed };
  const headerBytes = encoder.encode(serializeJson(full));
  const out = new Uint8Array(4 + 4 + 4 + headerBytes.byteLength + 4 + body.byteLength);
  const view = new DataView(out.buffer);
  out.set(encoder.encode(SAVE_MAGIC), 0);
  view.setUint32(4, SAVE_FORMAT_VERSION, true);
  view.setUint32(8, headerBytes.byteLength, true);
  out.set(headerBytes, 12);
  view.setUint32(12 + headerBytes.byteLength, body.byteLength, true);
  out.set(body, 16 + headerBytes.byteLength);
  return out;
}

/**
 * `save-format.md` § Load procedure steps 1-2: magic, version and header only. The body is never
 * touched, so the Load screen can list saves without inflating them.
 */
export function readSaveHeader(blob: Uint8Array): SaveHeader {
  if (blob.byteLength < 16) throw new SaveFormatError('not a Deepholm save: too short', 'ui.load.error.not_a_save');
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  if (decoder.decode(blob.subarray(0, 4)) !== SAVE_MAGIC) {
    throw new SaveFormatError('not a Deepholm save: bad magic', 'ui.load.error.not_a_save');
  }
  const formatVersion = view.getUint32(4, true);
  if (formatVersion > SAVE_FORMAT_VERSION) throw new SaveVersionError(formatVersion, SAVE_FORMAT_VERSION);
  const headerLength = view.getUint32(8, true);
  if (12 + headerLength + 4 > blob.byteLength) throw new SaveFormatError('the header is truncated');
  let header: SaveHeader;
  try {
    header = JSON.parse(decoder.decode(blob.subarray(12, 12 + headerLength))) as SaveHeader;
  } catch {
    throw new SaveFormatError('the header JSON is corrupt');
  }
  if (header.formatVersion !== formatVersion) {
    throw new SaveFormatError(
      `the container says format ${formatVersion} and the header says ${header.formatVersion}`,
    );
  }
  return header;
}

export interface LoadedSave {
  readonly header: SaveHeader;
  /** In the order they were written. */
  readonly sections: readonly SaveSection[];
  section(name: string): SaveSection | undefined;
}

/** `save-format.md` § Load procedure step 3: inflate the body and split it into sections. */
export async function readSave(blob: Uint8Array, compress: Compressor = platformCompressor): Promise<LoadedSave> {
  const header = readSaveHeader(blob);
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const headerLength = view.getUint32(8, true);
  const bodyLength = view.getUint32(12 + headerLength, true);
  const bodyStart = 16 + headerLength;
  if (bodyStart + bodyLength > blob.byteLength) throw new SaveFormatError('the body is truncated');
  const body = blob.slice(bodyStart, bodyStart + bodyLength);
  let raw: Uint8Array;
  try {
    raw = header.compressed ? await compress.inflateRaw(body) : body;
  } catch (error) {
    throw new SaveFormatError(`failed to decompress save body: ${error instanceof Error ? error.message : String(error)}`);
  }
  const sections = orDamaged(() => decodeSectionStream(raw));
  const byBase = new Map<string, SaveSection>();
  for (let k = 0; k < sections.length; k += 1) {
    const section = sections[k] as SaveSection;
    byBase.set(section.name, section);
    byBase.set(sectionBaseName(section.name), section);
  }
  return { header, sections, section: (name) => byBase.get(name) };
}

// ---------- content compatibility ----------

/** What the loader needs to know about the current content tables. */
export interface ContentSource {
  readonly contentHash: string;
  hasId(id: string): boolean;
}

/** A {@link ContentSource} over the loaded {@link Registry}. */
export function contentSourceOf(registry: Registry): ContentSource {
  return {
    contentHash: registry.contentHash,
    hasId: (id) => {
      const names = registry.tableNames();
      for (let k = 0; k < names.length; k += 1) {
        if (registry.table(names[k] as string).has(id)) return true;
      }
      return false;
    },
  };
}

export interface ContentCheck {
  readonly match: 'exact' | 'soft' | 'failed';
  /** The referenced ids the current tables no longer have. */
  readonly missing: readonly string[];
}

/**
 * `content-pipeline.md`: on a hash mismatch the load proceeds with a warning when every content id
 * the save references still exists, and fails with the list of missing ids when one does not.
 * The referenced ids come from the caller, which owns the map from component fields to content
 * tables (`save-format.md` § Serialization helpers). See docs/04-implementation/save-format.md § Serialization helpers.
 */
export function checkContent(
  header: SaveHeader,
  content: ContentSource,
  referencedIds: readonly string[],
): ContentCheck {
  if (header.contentHash === content.contentHash) return { match: 'exact', missing: [] };
  const missing: string[] = [];
  for (let k = 0; k < referencedIds.length; k += 1) {
    const id = referencedIds[k] as string;
    if (!content.hasId(id) && !missing.includes(id)) missing.push(id);
  }
  missing.sort();
  return missing.length === 0 ? { match: 'soft', missing: [] } : { match: 'failed', missing };
}

// ---------- save ids and storage ----------

/** `persistence.md` § Storage: `manual-<unixMs>`. */
export function manualSaveId(unixMs: number): string {
  return `manual-${Math.trunc(unixMs)}`;
}

/** `auto-<year>-<season>`. */
export function autoSaveId(year: number, season: number): string {
  return `auto-${year}-${season}`;
}

/**
 * The autosave id a hall writes to: the season's own, or numbered from the second hall on that comes to the same
 * season of the same year. A hall that has an autosave of the season already, of a game loaded and played again, writes over it,
 * unless a page of a later release wrote that one.
 */
export async function autoSaveSlot(saves: SaveManager, own: string, hall: Pick<SaveHeader, 'seed' | 'fortress'>): Promise<string> {
  const held = new Map((await saves.list()).map((s) => [s.id, s.header]));
  const mine = (id: string): boolean => held.get(id)?.seed === hall.seed && held.get(id)?.fortress === hall.fortress && !saves.isLater(held.get(id));
  const again = [...held.keys()].find((id) => (id === own || (id.startsWith(`${own}-`) && /^\d+$/.test(id.slice(own.length + 1)))) && mine(id));
  if (again !== undefined) return again;
  let id = own;
  for (let n = 2; held.has(id); n += 1) id = `${own}-${n}`;
  return id;
}

/** `snapshot-<n>`, n rolling 0..3. */
export function snapshotSaveId(n: number): string {
  return `snapshot-${n}`;
}

/** `final-<fortressSlug>`. */
export function finalSaveId(fortressName: string): string {
  return `final-${slugify(fortressName)}`;
}

/** Lower case, non-alphanumerics folded to single dashes; the form the export file name uses. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** `persistence.md` § Export and import: `<fortress-slug>-y<year>-<season>-d<day>.deepholm`, the day of the season. */
export function exportFileName(fortressName: string, year: number, season: number, day: number): string {
  return `${slugify(fortressName)}-y${year}-${season}-d${day}.deepholm`;
}

/** What the `saves` object store holds: the blob plus a header copy for listing. */
export interface StoredSave {
  readonly header: SaveHeader;
  /** base64 of the container, so the record is plain JSON in every adapter. */
  readonly blob: string;
  /** When the save was written, unix ms (`persistence.md` § Storage); absent in a record written before it was kept. */
  readonly writtenAt?: number;
}

/** A save as the store lists it: its id, its header and when it was written, where that is known. */
export interface SaveEntry {
  readonly id: string;
  readonly header: SaveHeader;
  /** Unix ms: the record's own time, or for an older record a `manual-<unixMs>` id's; absent when neither says. */
  readonly writtenAt?: number;
}

/** When a save was written: its record's time, else the time a `manual-<unixMs>` id carries, else undefined. */
export function writtenAtOf(id: string, record: Pick<StoredSave, 'writtenAt'>): number | undefined {
  if (record.writtenAt !== undefined) return record.writtenAt;
  const manual = /^manual-(\d+)$/.exec(id);
  return manual === null ? undefined : Number(manual[1]);
}

/** Reads and writes saves through a {@link StorageAdapter}. */
export class SaveManager {
  private readonly storage: StorageAdapter;
  /** The wall clock a record's `writtenAt` is read from. */
  private readonly clock: () => number;
  /** The page's release: what a later one wrote is not opened, written over or rolled away here. */
  readonly release: number | null;
  /** Told of each save that has been written. */
  private readonly written: () => void;

  constructor(storage: StorageAdapter, clock: () => number = () => Date.now(), release: number | null = RELEASE, written: () => void = () => {}) {
    this.storage = storage;
    this.clock = clock;
    this.release = release;
    this.written = written;
  }

  /** Whether a later release than this page's wrote the save. */
  isLater(header: Pick<SaveHeader, 'release'> | undefined): boolean {
    return isLater(header?.release, this.release);
  }

  /** Throws for a container that this page may not open, by its header alone. */
  checkRelease(blob: Uint8Array): void {
    const header = readSaveHeader(blob);
    if (this.isLater(header)) throw new SaveReleaseError(header.release, this.release);
  }

  /** What the store asks of a record before it goes: a save of a later release stays. */
  private readonly stays = (held: unknown): boolean => this.isLater((held as Partial<StoredSave>).header);

  /** Stores a save. It throws {@link LaterSaveThere} where one of a later release lies under the id. */
  async write(id: string, blob: Uint8Array): Promise<void> {
    const header = readSaveHeader(blob);
    const record: StoredSave = { header, blob: bytesToBase64(blob), writtenAt: this.clock() };
    if (!(await this.storage.replace('saves', id, record, this.stays))) throw new LaterSaveThere(id);
    this.written();
  }

  async read(id: string): Promise<Uint8Array | undefined> {
    const record = await this.storage.get<StoredSave>('saves', id);
    return record === undefined ? undefined : base64ToBytes(record.blob);
  }

  /** Every save's header and when it was written, by id, ascending. No body is inflated. */
  async list(): Promise<SaveEntry[]> {
    const rows = await this.storage.all<StoredSave>('saves');
    return rows.map((row) => {
      const writtenAt = writtenAtOf(row.key, row.value);
      const held = row.value.header;
      // An autosave or a snapshot that was imported is the player's own save: it does not roll away.
      const header: SaveHeader = row.key.startsWith('manual-') && (held.kind === 'auto' || held.kind === 'snapshot') ? { ...held, kind: 'manual' } : held;
      return writtenAt === undefined ? { id: row.key, header } : { id: row.key, header, writtenAt };
    });
  }

  /** Deletes a save, as the player asks. */
  async delete(id: string): Promise<void> {
    await this.storage.delete('saves', id);
  }

  /** Lets a save roll away; one of a later release stays. */
  async rollAway(id: string): Promise<void> {
    await this.storage.replace('saves', id, undefined, this.stays);
  }
}

/** So often a place is looked for anew: two tabs do not meet at one so often. */
const SLOT_TRIES = 8;

/**
 * Writes a save under the id that `find` gives, and returns it. Another tab may be open on a later release and write there
 * between the two: then `find` is asked again, and now sees that save.
 */
export async function writeInto(saves: SaveManager, find: () => Promise<string>, blob: Uint8Array): Promise<string> {
  for (let tries = 1; ; tries += 1) {
    const id = await find();
    try {
      await saves.write(id, blob);
      return id;
    } catch (error) {
      if (!(error instanceof LaterSaveThere) || tries === SLOT_TRIES) throw error;
    }
  }
}

/** `persistence.md` § Autosave and snapshots: "keeps the four most recent autosaves". */
export const AUTOSAVES_KEPT = 4;

/** `persistence.md` § Autosave and snapshots: rolling snapshots count. */
export const SNAPSHOTS_KEPT = 4;

/**
 * Returns the next snapshot id to write (`snapshot-<n>`), rolling across the first `keep` slots, 0..(keep - 1).
 * Unused slots are filled first (ascending). Once all exist, the one written first is chosen, whichever
 * fortress it is of. Any snapshot beyond them is pruned. A slot that holds a snapshot of a later release is
 * passed over: the slots after it are taken instead.
 */
export async function rollSnapshots(saves: SaveManager, keep: number = SNAPSHOTS_KEPT): Promise<string> {
  const slot = (id: string): number => Number(/^snapshot-(\d+)$/.exec(id)?.[1] ?? -1);
  const held = (await saves.list()).filter((s) => slot(s.id) >= 0);
  const later = new Set(held.filter((s) => saves.isLater(s.header)).map((s) => slot(s.id)));
  const own = new Map(held.filter((s) => s.header.kind === 'snapshot' && !saves.isLater(s.header)).map((s) => [slot(s.id), s]));
  const slots: number[] = [];
  for (let n = 0; slots.length < keep; n += 1) if (!later.has(n)) slots.push(n);

  for (const [n, s] of own) if (!slots.includes(n)) await saves.rollAway(s.id);

  const free = slots.find((n) => !own.has(n));
  if (free !== undefined) return snapshotSaveId(free);

  // All are taken: pick the one written first
  return slots.map((n) => own.get(n) as SaveEntry).reduce((first, s) => (writtenAfter(first, s) ? s : first)).id;
}

/**
 * "Older ones are deleted": every autosave beyond the {@link AUTOSAVES_KEPT} written last. The calendar does not
 * say which those are: a hall just begun is years behind the one before it, and its autosave is the newest there is.
 * "A manual save is never deleted automatically." Those of a later release than the page's are not counted and stay.
 * Returns the ids deleted.
 */
export async function rollAutosaves(saves: SaveManager, keep: number = AUTOSAVES_KEPT): Promise<string[]> {
  const autos = (await saves.list()).filter((s) => s.header.kind === 'auto' && !saves.isLater(s.header));
  autos.sort((a, b) => (writtenAfter(a, b) ? -1 : 1));
  const doomed = autos.slice(keep).map((s) => s.id);
  for (const id of doomed) await saves.rollAway(id);
  return doomed;
}

/** The quick save `F9` loads: the newest `manual-<unixMs>` save (docs/04-implementation/save-format.md § Snapshots and ids). */
export async function newestManualId(saves: SaveManager): Promise<string | null> {
  const manual = (await saves.list()).filter((s) => s.header.kind === 'manual' && /^manual-\d+$/.test(s.id));
  if (manual.length === 0) return null;
  manual.sort((a, b) => Number(b.id.slice(7)) - Number(a.id.slice(7)));
  return (manual[0] as { id: string }).id;
}

/**
 * Whether save `a` was written after save `b` (24 § Main menu, Continue): by the time each was
 * written; a save whose time is not known (a record older than the time's keeping) counts as written
 * before any whose time is. Between two of the same time, or neither known, the later game tick, then
 * the larger id.
 */
export function writtenAfter(a: { readonly id: string; readonly header: SaveHeader; readonly writtenAt?: number },
  b: { readonly id: string; readonly header: SaveHeader; readonly writtenAt?: number }): boolean {
  const at = a.writtenAt ?? -1;
  const bt = b.writtenAt ?? -1;
  if (at !== bt) return at > bt;
  if (a.header.calendar.tick !== b.header.calendar.tick) return a.header.calendar.tick > b.header.calendar.tick;
  return a.id > b.id;
}

/** The save `Continue` loads: the one written last that is not a final save, or null when there is none. */
export function newestPlayable<T extends { readonly id: string; readonly header: SaveHeader; readonly writtenAt?: number }>(saves: readonly T[]): T | null {
  let newest: T | null = null;
  for (const save of saves) {
    if (save.header.kind === 'final') continue;
    if (newest === null || writtenAfter(save, newest)) newest = save;
  }
  return newest;
}
