/** The permanent record of a finished fortress (24 § The legend record). */
import { otherWordings } from '@ui/voices';
import { dayIndexOf, formatDate } from '@core/calendar';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { Registry } from '@core/registry';
import type { StorageAdapter } from '@platform/storage';
import type { WorldMap } from '@systems/worldgen';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { LegendKill, LegendReader } from '@systems/legend';
import { beastLegendText, outlookOf } from '@ui/beast-lines';
import { LEGEND_BEASTS, LEGEND_BLACK_DAY_DEATHS, LEGEND_EPITAPHS, LEGEND_LOG_LINES, LEGEND_NOTABLE_KILLS } from '@systems/legend/constants';
import type { LogLine } from '@ui/announcements';
import { deathLineKey, lineText } from '@ui/announcements';
import { epitaph } from '@ui/epitaph';
import { lastSentences } from '@ui/persons';
import { speciesPlural } from '@ui/messages';
import { grantedWords } from '@ui/panels/look-lingerer';
import { Strings } from '@ui/strings';
import type { LegendDoer, LegendRecord } from '@ui/screens/legend';
import type { HeadlessGame } from './headless';
import { finalSaveId } from './save-manager';

export type EndReason = { readonly kind: 'retired' } | { readonly kind: 'abandoned' } | {
  /** The last death's cause, and its killer as the death's line names it ('' when none). */
  readonly kind: 'all_dead'; readonly lastName: string; readonly lastCause: string; readonly lastKiller?: string;
};

/**
 * 24 § The legend record: the cause of the end. The last death is told in the words of its line
 * (`announce.died.<cause>`): "The last dwarf, Solveig Deephand, has bled to death."; a cause with no
 * line of its own "has died.".
 */
export function endText(tick: number, population: number, reason: EndReason, strings: Strings): string {
  const year = Math.floor(tick / TICKS_PER_YEAR) + 1;
  if (reason.kind === 'retired') return strings.get('ui.legend.cause.retired', { year, n: population });
  if (reason.kind === 'abandoned') return strings.get('ui.legend.cause.abandoned', { year, n: population });
  const who = strings.get('ui.legend.cause.last_dwarf', { name: reason.lastName });
  const killer = reason.lastKiller ?? '';
  const key = deathLineKey(strings, reason.lastCause, killer);
  const how = key === null ? strings.get('announce.dwarf_died', { dwarf: who }) : strings.get(key, { name: who, killer });
  return strings.get('ui.legend.cause.fell', { date: formatDate(tick), how });
}

export function composeLegend(
  game: HeadlessGame,
  worldMap: WorldMap | null,
  registry: Registry,
  journal: LegendReader,
  log: readonly LogLine[],
  reason: EndReason,
): LegendRecord {
  const fortress = game.world.fortress;
  const tick = game.tick;
  const duration = Math.max(0, tick - fortress.embarkTick);
  const region = worldMap?.regions.find((r) => r.id === fortress.regionId);
  const spec = game.terrain?.reader().spec();
  const surfaceZ = game.arrival?.wagon.z ?? game.map.columnSurfaceZ(Math.floor(game.map.w / 2), Math.floor(game.map.h / 2));
  const milestoneTable = registry.table<{ id: string; text: string }>('milestones');
  // The living dwarves, counted now: the cached population is 0 before the first tick (T-686).
  const readers = game.world.readers;
  const population = readers.has('10') ? readers.of<DwarvesReader>('10').population() : fortress.populationCached;
  const strings = new Strings(registry);
  const lost = journal.dwarvesLost?.() ?? 0;
  const dead = readers.has('14') ? readers.of<BuildingsReader>('14').remembered() : [];
  const remembered = dead.slice(-LEGEND_EPITAPHS).reverse();
  const last = lastSentences({ readers, registry, strings }, dead);
  const lingered = journal.lingered?.() ?? [];
  const artifacts = journal.artifacts?.() ?? [];
  const visits = outlookOf(readers)?.visits.slice(-LEGEND_BEASTS) ?? [];
  const notable = journal.kills().filter((entry) => entry.count > 0).slice(0, LEGEND_NOTABLE_KILLS);
  return {
    id: finalSaveId(fortress.name),
    name: fortress.name,
    seed: game.world.seed,
    region: region?.name ?? strings.get('ui.legend.region_unnamed', { id: fortress.regionId }),
    regionId: fortress.regionId,
    // The biome by its name ("forest"), never its content id.
    biome: biomeName(registry, strings, region?.biome ?? spec?.biome),
    wealthRating: region?.wealth ?? spec?.wealth ?? 0,
    perilRating: region?.peril ?? spec?.peril ?? 0,
    foundedTick: fortress.embarkTick,
    endedTick: tick,
    yearsSurvived: Math.floor(duration / TICKS_PER_YEAR),
    daysSurvived: Math.floor((duration % TICKS_PER_YEAR) / TICKS_PER_DAY),
    peakPopulation: Math.max(journal.peakPopulation(), population),
    deepestLevel: Math.max(0, surfaceZ - journal.deepestZ()),
    finalWealth: fortress.wealthCached,
    milestones: milestonesOf(fortress.milestones, journal, strings).map((entry) => ({
      id: entry.id,
      date: formatDate(entry.tick),
      text: entry.text ?? milestoneTable.byId(entry.id)?.text ?? entry.id,
    })),
    // The dwarves who died in the fortress's life; no line when none did, or the journal predates the count.
    ...(lost > 0 ? { dwarvesLost: lost } : {}),
    ...(remembered.length > 0 ? { epitaphs: remembered.map((entry) => epitaph(strings, registry, entry, readers, last.get(entry.dwarfId) ?? '')) } : {}),
    killsOfNote: notable.map((entry) => killLine(registry, strings, entry)),
    // Each kill's doer by its species, for the graphics portrait; a journal entry from an older save has none.
    ...(notable.some((entry) => entry.species !== undefined) ? { killDoers: notable.map(doerOf) } : {}),
    ...(lingered.length > 0 ? { lingered: lingered.map((l) => strings.get(`ui.legend.lingered.${l.why}`, { name: l.name, n: l.days, what: l.what === undefined ? '' : grantedWords(registry, strings, l.why, l.what) })) } : {}),
    ...(artifacts.length > 0 ? { artifacts: artifacts.map((a) => strings.get(`ui.legend.artifact.${a.how}`, { name: a.name, year: Math.floor(a.tick / TICKS_PER_YEAR) + 1 })) } : {}),
    ...(visits.length > 0 ? { beasts: visits.map((v) => beastLegendText(strings, registry, v)) } : {}),
    lastWords: lastWords(log, strings),
    cause: endText(tick, population, reason, strings),
    ...(fortress.testing === true ? { testing: true } : {}),
  };
}

/**
 * The record's milestones in date order: the fortress's firsts, and the black day (the day the most
 * fortress dwarves died, when at least `LEGEND_BLACK_DAY_DEATHS` did) in its words with its count.
 */
function milestonesOf(
  named: readonly { readonly id: string; readonly tick: number; readonly name?: string }[],
  journal: LegendReader,
  strings: Strings,
): { readonly id: string; readonly tick: number; readonly text?: string }[] {
  const firsts = named.map(({ id, tick, name }) => ({ id, tick, ...(name === undefined ? {} : { text: strings.get(`milestone.${id}`, { name }) }) }));
  const black = journal.blackDay?.() ?? null;
  if (black === null || black.deaths < LEGEND_BLACK_DAY_DEATHS) return firsts;
  const day = { id: 'm_black_day', tick: black.tick, text: strings.get('milestone.m_black_day', { n: black.deaths }) };
  const at = firsts.findIndex((entry) => entry.tick > black.tick);
  return at < 0 ? [...firsts, day] : [...firsts.slice(0, at), day, ...firsts.slice(at)];
}

/**
 * A kill of note in the record's words: "Fang slew 3 enemies." An unnamed beast's kills count to its
 * species' name, all of that species' together, so its line names them as the fortress's
 * ("The fortress's dogs slew 3 enemies."), not as a name in lower case ("dog slew 3 enemies.").
 */
function killLine(registry: Registry, strings: Strings, entry: LegendKill): string {
  const row = entry.species === undefined ? undefined : registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(entry.species);
  if (row !== undefined && entry.name === row.name) return strings.get('ui.legend.kill_beasts', { beasts: speciesPlural(row), n: entry.count });
  if (entry.with !== undefined) return strings.get('ui.legend.kill_with', { name: entry.name, n: entry.count, weapon: entry.with });
  return strings.get('ui.legend.kill', { name: entry.name, n: entry.count });
}

/** A kill of note's doer as the record keeps it: its species and whether it was a child; null when the journal does not say. */
function doerOf(entry: LegendKill): LegendDoer | null {
  if (entry.species === undefined) return null;
  return { species: entry.species, ...(entry.child === true ? { child: true } : {}) };
}

/** A placeholder as `fill` reads it: `{name}` or `{n|day|days}`. */
const PLACEHOLDER = /\{(\w+)(?:\|[^|}]+\|[^|}]+)?\}/g;
/** The placeholders that name the one creature a line is about: its lines fold per creature. */
const SUBJECT_FIELDS: ReadonlySet<string> = new Set(['dwarf', 'name', 'animal']);
/** The lines of a death (`CreatureDied`): never folded. */
const DEATH_KEY = /^announce\.(died\.|dwarf_died$|creature_died$|pet_died$)/;

interface LineKind { readonly key: string; readonly re: RegExp; readonly fields: readonly string[]; readonly literal: number }

/**
 * The announcement templates a line's text can be read back from, the most literal first: a whole
 * sentence with at least four letters of its own, so a fragment ("{n} raiders") or a bare
 * placeholder never claims a line. Only a line with no key of its own (an older save's) is read so.
 */
function lineKinds(strings: Strings): LineKind[] {
  const kinds: LineKind[] = [];
  for (const [key, template] of strings.templates('announce.')) {
    const literal = template.replace(PLACEHOLDER, '').replace(/\s/g, '').length;
    if (literal < 4 || !/[.!?"]$/.test(template)) continue;
    kinds.push(lineKind(key, template, literal));
  }
  return kinds.sort((a, b) => b.literal - a.literal || a.key.localeCompare(b.key));
}

/** A template as a pattern that reads its placeholders back from a line's text. */
function lineKind(key: string, template: string, literal = 0, flags = 's'): LineKind {
  const fields: string[] = [];
  let source = '';
  let at = 0;
  for (const match of template.matchAll(PLACEHOLDER)) {
    source += `${escapeRegExp(template.slice(at, match.index))}(.+?)`;
    fields.push(match[1] as string);
    at = match.index + match[0].length;
  }
  source += escapeRegExp(template.slice(at));
  return { key, re: new RegExp(`^${source}$`, flags), fields, literal };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** How the last words tell a line's kind: by its own key (T-725), else by reading its text back (T-720). */
class LineKinds {
  private readonly kinds: readonly LineKind[];
  private readonly deaths: readonly LineKind[];
  private readonly byKey = new Map<string, readonly LineKind[]>();

  constructor(private readonly strings: Strings) {
    const all = lineKinds(strings);
    this.deaths = all.filter((kind) => DEATH_KEY.test(kind.key));
    this.kinds = all.filter((kind) => !DEATH_KEY.test(kind.key));
  }

  /** A death (`CreatureDied`): never folded, and kept first when the last words are full. */
  isDeath(line: LogLine): boolean {
    if (line.key !== undefined) return DEATH_KEY.test(line.key);
    return this.deaths.some((kind) => kind.re.test(line.text));
  }

  /**
   * What a line folds by: its string key and, for a line about one creature (its template names a
   * `{dwarf}`, `{name}` or `{animal}`), that creature. A line with a key of its own folds by it
   * (T-725), the creature read from its text by that key's template (the line's subject when the
   * text is not the template's: its subject may be an item the event names first, so the name is
   * read first). One without a key (an older save's) folds by the template its text reads back as,
   * the most literal first, and a line no template reads folds only with lines of its own text
   * (T-720). Null for a death, never folded.
   */
  foldKey(line: LogLine): string | null {
    if (this.isDeath(line)) return null;
    if (line.key !== undefined) {
      const kinds = this.kindsOf(line.key);
      if (!kinds.some((kind) => kind.fields.some((field) => SUBJECT_FIELDS.has(field)))) return `${line.key}|`;
      const named = kinds.reduce<string | null>((found, kind) => found ?? who(kind, kind.re.exec(line.text)), null) ?? (line.subject === undefined ? `text|${line.text}` : `#${line.subject}`);
      return `${line.key}|${named}`;
    }
    for (const kind of this.kinds) {
      const named = who(kind, kind.re.exec(line.text));
      if (named !== null) return `${kind.key}|${named}`;
    }
    return `text|${line.text}`;
  }

  /**
   * A key's template and its other wordings (24 § Announcements and the log, More than one voice) as patterns, the most
   * literal first, made once; `get` with no params gives the template as written.
   * They ignore case, as the log capitalizes a line's first letter.
   */
  private kindsOf(key: string): readonly LineKind[] {
    let kinds = this.byKey.get(key);
    if (kinds === undefined) {
      kinds = [this.strings.get(key), ...otherWordings(key)].map((text) => lineKind(key, text, text.replace(PLACEHOLDER, '').length, 'si')).sort((a, b) => b.literal - a.literal);
      this.byKey.set(key, kinds);
    }
    return kinds;
  }
}

/** The creature a line read back by its template names, '' for a template that names none; null when the text is not the template's. */
function who(kind: LineKind, match: RegExpExecArray | null): string | null {
  if (match === null) return null;
  // By the field, once each: a line's wordings name the same ones in another order.
  return [...new Map(kind.fields.flatMap((field, i): [string, string][] => (SUBJECT_FIELDS.has(field) ? [[field, match[i + 1] ?? '']] : [])))].sort(([a], [b]) => a.localeCompare(b)).map(([, name]) => name).join('|');
}

/**
 * 24 § The legend record: the last words, from the alert and danger lines of the log (T-720). Lines
 * of one kind (one string key, and one creature for a line about one) fold into the newest, marked
 * with how many days they came ("! The restless dead rise. (14 days)"); a death is never folded.
 * Up to `LEGEND_LOG_LINES` lines, newest first; when there are more, deaths and danger lines are
 * kept before the other alerts.
 */
export function lastWords(log: readonly LogLine[], strings: Strings): string[] {
  const kinds = new LineKinds(strings);
  const groups = new Map<string, { lines: LogLine[]; order: number }>();
  const entries: { lines: LogLine[]; order: number }[] = [];
  log.forEach((line, order) => {
    if (line.severity !== 'alert' && line.severity !== 'danger') return;
    const key = kinds.foldKey(line);
    const open = key === null ? undefined : groups.get(key);
    if (open !== undefined) { open.lines.push(line); open.order = order; return; }
    const entry = { lines: [line], order };
    if (key !== null) groups.set(key, entry);
    entries.push(entry);
  });
  const newest = entries.sort((a, b) => b.order - a.order);
  const kept = new Set(newest.filter((entry) => isKeptFirst(entry.lines[0] as LogLine, kinds)).slice(0, LEGEND_LOG_LINES));
  for (const entry of newest) if (kept.size < LEGEND_LOG_LINES) kept.add(entry);
  return newest.filter((entry) => kept.has(entry)).map((entry) => {
    const last = entry.lines[entry.lines.length - 1] as LogLine;
    // A standing alert the log already folded (T-741) stands for its days in a row, up to its own.
    const dayset = new Set<number>();
    for (const line of entry.lines) for (let d = 0; d < (line.days ?? 1); d += 1) dayset.add(dayIndexOf(line.last ?? line.tick) - d);
    const days = dayset.size;
    if (days > 1) return strings.get('ui.legend.folded', { line: lineText({ ...last, count: 1, days: 1 }, strings), n: days });
    return lineText({ ...last, count: entry.lines.reduce((sum, line) => sum + line.count, 0), days: 1 }, strings);
  });
}

/** A death or a danger line: kept before the other alerts when the last words are full. */
function isKeptFirst(line: LogLine, kinds: LineKinds): boolean {
  return line.severity === 'danger' || kinds.isDeath(line);
}

function biomeName(registry: Registry, strings: Strings, id: string | undefined): string {
  if (id === undefined) return strings.get('ui.legend.biome_unknown');
  return registry.hasTable('biomes') ? registry.table<{ id: string; name: string }>('biomes').byId(id)?.name ?? id : id;
}

/** IndexedDB's `legends` store, with the same adapter as saves and settings. */
export class LegendStore {
  constructor(private readonly storage: StorageAdapter) {}
  write(record: LegendRecord): Promise<void> { return this.storage.put('legends', record.id, record); }
  read(id: string): Promise<LegendRecord | undefined> { return this.storage.get<LegendRecord>('legends', id); }
  async list(): Promise<LegendRecord[]> {
    const rows = await this.storage.all<LegendRecord>('legends');
    return rows.map((row) => row.value).sort((a, b) => b.endedTick - a.endedTick || a.id.localeCompare(b.id));
  }
}
