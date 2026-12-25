/**
 * The Bestiary tab of the Animals panel (`ui-screens/panels.md` § Animals, *Bestiary*): a row for each
 * kind that lives in the region, in the breached caverns, and for each great beast the region can
 * send; under the list, the chosen one's entry. It says what the hall has learned (08 § Bestiary) and
 * nothing else. Every row and word comes from the tables, so a kind added to them is here by itself.
 */

import { dayOfSeasonOf, SEASON_NAMES, seasonOf, yearOf } from '@core/calendar';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { AnimalsReader, BestiaryRow } from '@systems/animals';
import type { ForagingReader } from '@systems/foraging';
import type { TerrainReader } from '@systems/terrain';
import type { GreatBeastRow } from '@systems/threats/beast-schedule';
import type { ThreatsReader } from '@systems/threats';
import { beastName, beastStayText, beastTakesText, beastVisitText, beastWaysText, outlookOf, seasonYear } from '../beast-lines';
import { stolenOf, type Stolen } from '../raid-lines';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { captionButtons, label, list, separator, wrapHang, type ListState } from '../widgets';
import { buildings, type PanelContext } from './context';
import { creatureIcon, drawIcon } from './building';
import { seasonName } from './calendar';
import { creatureShown } from './look';

/** The columns of a row, in cells: the picture, then the name, the temper and the year. */
const NAME_COL = 2;
const TEMPER_COL = 16;
const YEAR_COL = 28;
/** The visits an entry tells, the newest first. */
const VISITS_SHOWN = 3;
/** The rows the list keeps however long the entry is. */
const LIST_ROWS_MIN = 4;

const TEMPERS = ['aggressive', 'territorial'] as const;

interface SpeciesRow {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly temper?: string;
  readonly attacks?: readonly { readonly damage: number }[];
  readonly naturalArmor?: number;
  readonly fleeBloodPercent?: number | null;
  readonly flags?: { readonly butcherable?: boolean };
  readonly products?: readonly { readonly kind: string }[];
  readonly remains?: readonly { readonly item: string; readonly count: number }[];
  readonly butcherParts?: readonly { readonly item: string; readonly count: number }[];
}

/** One kind in the list: an animal, or a great beast with its row of the table. */
export interface BestiaryKind {
  readonly species: string;
  /** What the hall has learned of it; null for a great beast of which nothing was ever heard. */
  readonly known: BestiaryRow | null;
  readonly beast?: GreatBeastRow;
}

/** A line of the list: a section's head, or a kind. */
type Line = { readonly head: 'animals' | 'below' | 'beasts' } | { readonly kind: BestiaryKind };

type Tone = 'value' | 'text' | 'dim' | 'good';

export interface EntryLine {
  readonly text: string;
  readonly tone: Tone;
  readonly hang?: number;
}

function speciesOf(ctx: PanelContext, id: string): SpeciesRow | undefined {
  return ctx.registry.table<SpeciesRow>('creatures').byId(id);
}

function reader08(ctx: PanelContext): AnimalsReader | null {
  return ctx.readers.has('08') ? ctx.readers.of<AnimalsReader>('08') : null;
}

function temperOf(ctx: PanelContext, id: string): string {
  return speciesOf(ctx, id)?.temper ?? 'timid';
}

/** The great beasts of the region: none in a quiet one. */
function beastsHere(ctx: PanelContext): GreatBeastRow[] {
  const outlook = outlookOf(ctx.readers);
  if (outlook === null || !ctx.registry.hasDerived('greatBeasts')) return [];
  const rows = ctx.registry.derived<readonly GreatBeastRow[]>('greatBeasts');
  return outlook.sends.flatMap((id) => rows.find((r) => r.id === id) ?? []);
}

/** The list from the top: Animals (vermin last), Below, Great beasts; a section with nothing in it has no head. */
export function bestiaryRows(ctx: PanelContext): Line[] {
  const rows = reader08(ctx)?.bestiary() ?? [];
  const fear = (r: BestiaryRow): number => {
    const at = TEMPERS.indexOf(temperOf(ctx, r.species) as (typeof TEMPERS)[number]);
    return at < 0 ? TEMPERS.length : at;
  };
  const name = (r: BestiaryRow): string => beastName(ctx.registry, r.species);
  const sorted = (place: BestiaryRow['place']): Line[] => rows.filter((r) => r.place === place)
    .sort((a, b) => fear(a) - fear(b) || (name(a) < name(b) ? -1 : 1)).map((known) => ({ kind: { species: known.species, known } }));
  const animals = [...sorted('surface'), ...sorted('vermin')];
  const below = sorted('cavern');
  const beasts = beastsHere(ctx).map((beast): Line => ({ kind: { species: beast.species, known: rows.find((r) => r.species === beast.species) ?? null, beast } }));
  const part = (head: 'animals' | 'below' | 'beasts', lines: readonly Line[]): Line[] => (lines.length === 0 ? [] : [{ head }, ...lines]);
  return [...part('animals', animals), ...part('below', below), ...part('beasts', beasts)];
}

/** How many of the animals listed have been seen, and how many there are; the great beasts are not counted. */
export function bestiaryCount(ctx: PanelContext): { readonly known: number; readonly total: number } {
  const rows = (reader08(ctx)?.bestiary() ?? []).filter((r) => r.place !== 'great');
  return { known: rows.filter((r) => r.seen !== null).length, total: rows.length };
}

/** Whether a great beast's visit is going on. */
function beastPresent(ctx: PanelContext, id: string): boolean {
  if (!ctx.readers.has('18')) return false;
  const threats = ctx.readers.of<ThreatsReader>('18');
  return threats.activeParties().some((p) => threats.party(p)?.beast?.species === id);
}

/** The year of a beast's last visit, one going on among them; null for none. */
function lastCame(ctx: PanelContext, beast: GreatBeastRow): number | null {
  if (beastPresent(ctx, beast.id)) return yearOf(ctx.readers.calendar.tick);
  const last = outlookOf(ctx.readers)?.visits.filter((v) => v.species === beast.id).at(-1);
  return last === undefined ? null : yearOf(last.tick);
}

/** The hall has been warned of the beast at least once: it knows how to be rid of it, and what it leaves. */
function heardOf(ctx: PanelContext, kind: BestiaryKind, beast: GreatBeastRow): boolean {
  const outlook = outlookOf(ctx.readers);
  return (kind.known?.seen ?? null) !== null || outlook?.coming?.species === beast.id || beastPresent(ctx, beast.id) || outlook?.visits.some((v) => v.species === beast.id) === true;
}

/** The first whose bound the ratio is under. */
function word(ratio: number, steps: readonly (readonly [number, string])[], last: string): string {
  return steps.find(([below]) => ratio < below)?.[1] ?? last;
}

/** "Beside a wolf: tiny, does not bite, no armour, flees at a scratch.": its numbers in words, against the wolf's. */
export function besideAWolf(strings: Strings, row: SpeciesRow, wolf: SpeciesRow): string {
  const get = (key: string, params: Readonly<Record<string, string | number>> = {}): string => strings.get(`ui.bestiary.beside.${key}`, params);
  const times = (n: number): string => strings.get(`ui.bestiary.times.${Math.min(8, Math.max(2, Math.round(n)))}`);
  if (row.id === wolf.id) return get('itself');
  const bite = (r: SpeciesRow): number => Math.max(0, ...(r.attacks ?? []).map((a) => a.damage));
  const size = row.size / wolf.size;
  const hits = bite(row) / Math.max(1, bite(wolf));
  const armor = row.naturalArmor ?? 0;
  const flees = row.fleeBloodPercent ?? null;
  const wolfFlees = wolf.fleeBloodPercent ?? 50;
  return get('line', {
    size: size >= 1.75 ? get('size.times', { times: times(size) }) : get(`size.${word(size, [[0.3, 'tiny'], [0.8, 'smaller'], [1.25, 'same']], 'larger')}`),
    bite: hits >= 1.6 ? get('bite.times', { times: times(hits) }) : get(`bite.${word(hits, [[0.01, 'none'], [0.8, 'less'], [1.25, 'same']], 'harder')}`),
    armour: get(`armour.${word(armor, [[1, 'none'], [4, 'some']], 'thick')}`),
    flees: get(`flees.${flees === null ? 'never' : flees >= 75 ? 'scratch' : word(flees - wolfFlees, [[-5, 'later'], [6, 'same']], 'sooner')}`),
  });
}

/** Counted goods as a list: "11 meat, 2 hide and a skull"; '' for none. */
function counted(ctx: PanelContext, goods: readonly { readonly item: string; readonly count: number }[]): string {
  const words = goods.filter((g) => g.count > 0).map((g) => {
    const it = stolenOf(ctx.strings, ctx.registry, { itemType: g.item, count: g.count }) as Stolen;
    return `${g.count} ${g.count === 1 ? it.name : it.plural}`;
  });
  return words.join(', ');
}

/** What one gives, dead and alive: "Gives 26 meat, 2 hide, 13 bone. Alive: milk, wool."; null when it gives nothing at all. */
function givesText(ctx: PanelContext, row: SpeciesRow): string | null {
  const s = ctx.strings;
  const yields = row.flags?.butcherable === true && ctx.readers.has('09') ? ctx.readers.of<ForagingReader>('09').butcherYields(row.id) : null;
  const dead: string[] = [];
  if (yields !== null) {
    for (const part of ['meat', 'hide', 'bone', 'fat', 'shell', 'skull'] as const) if (yields[part] > 0) dead.push(s.get(`ui.bestiary.gives.${part}`, { n: yields[part] }));
    const parts = counted(ctx, yields.parts);
    if (parts !== '') dead.push(parts);
  }
  const alive = (row.products ?? []).map((p) => s.get(`ui.bestiary.alive.${p.kind}`));
  if (dead.length === 0 && alive.length === 0) return null;
  return [
    ...(dead.length === 0 ? [] : [s.get('ui.bestiary.gives', { list: dead.join(', ') })]),
    ...(alive.length === 0 ? [] : [s.get('ui.bestiary.gives_alive', { list: alive.join(', ') })]),
  ].join(' ');
}

/** The line of what it does: its habit's own, or, for one with none (or one whose habit has nothing to do in a quiet region), its temper's. */
export function animalLine(ctx: PanelContext, species: string): string {
  const habit = reader08(ctx)?.habit(species);
  const peril = ctx.readers.has('03') ? ctx.readers.of<TerrainReader>('03').spec()?.peril ?? 0 : 0;
  if (habit !== undefined && !(habit.params.trigger === 'war_party' && peril === 0)) return habit.line;
  return ctx.strings.get(`ui.bestiary.temper.${temperOf(ctx, species)}`);
}

function animalEntry(ctx: PanelContext, known: BestiaryRow): EntryLine[] {
  const s = ctx.strings;
  const row = speciesOf(ctx, known.species);
  const wolf = speciesOf(ctx, 'wolf');
  if (row === undefined) return [];
  const temper = temperOf(ctx, known.species);
  const out: EntryLine[] = [
    { text: s.get('ui.bestiary.title', { name: beastName(ctx.registry, known.species), what: s.get(`ui.bestiary.temper_word.${temper}`) }), tone: 'value' },
    { text: animalLine(ctx, known.species), tone: 'text' },
  ];
  if (known.seen === null) return [...out, { text: s.get('ui.bestiary.unseen'), tone: 'dim' }];
  const seen = s.get('ui.bestiary.seen', { day: dayOfSeasonOf(known.seen), season: seasonName(s, SEASON_NAMES[seasonOf(known.seen)] ?? 'spring'), year: yearOf(known.seen) });
  const counts = (['killed', 'caged', 'tamed'] as const).filter((k) => known[k] > 0).map((k) => s.get(`ui.bestiary.count.${k}`, { n: known[k] })).join(', ');
  out.push({ text: counts === '' ? seen : `${seen} ${counts.charAt(0).toUpperCase()}${counts.slice(1)}.`, tone: 'dim' });
  if (wolf !== undefined) out.push({ text: besideAWolf(s, row, wolf), tone: 'text' });
  const gives = givesText(ctx, row);
  if (gives === null) out.push({ text: s.get('ui.bestiary.gives_nothing'), tone: 'dim' });
  else if (known.given) out.push({ text: gives, tone: 'text' });
  return out;
}

/** "Leaves, if killed: 4 wyrmscale, 1 drake's heart, what it carried.": its remains and its body's parts. */
function killedText(ctx: PanelContext, beast: GreatBeastRow): string {
  const row = speciesOf(ctx, beast.species);
  const goods = counted(ctx, [...(row?.remains ?? []), ...(row?.butcherParts ?? [])]);
  const carried = beast.sack !== undefined || beast.aim === 'hoard' ? ctx.strings.get('ui.bestiary.carried') : '';
  const list = [goods, carried].filter((t) => t !== '').join(', ');
  return list === '' ? '' : ctx.strings.get('ui.bestiary.if_killed', { list });
}

function beastEntry(ctx: PanelContext, kind: BestiaryKind, beast: GreatBeastRow): EntryLine[] {
  const s = ctx.strings;
  const somebody = s.get('ui.bestiary.somebody');
  const out: EntryLine[] = [
    { text: s.get('ui.bestiary.title', { name: beastName(ctx.registry, beast.species), what: s.get('ui.bestiary.stays', { stay: beastStayText(s, beast) }) }), tone: 'value' },
    { text: beastTakesText(s, ctx.registry, beast.id, somebody), tone: 'text' },
    { text: s.get('ui.bestiary.leaves'), tone: 'good' },
  ];
  if (heardOf(ctx, kind, beast)) {
    out.push({ text: beastWaysText(s, ctx.registry, beast.id, somebody), tone: 'text' }, { text: killedText(ctx, beast), tone: 'dim' });
  }
  const visits = outlookOf(ctx.readers)?.visits.filter((v) => v.species === beast.id).slice(-VISITS_SHOWN).reverse() ?? [];
  for (const v of visits) out.push({ text: s.get('ui.bestiary.visit', { when: seasonYear(s, seasonOf(v.tick), yearOf(v.tick)), end: beastVisitText(s, ctx.registry, v) }), tone: 'dim', hang: 2 });
  return out.filter((l) => l.text !== '');
}

/** The chosen kind's entry, a line a thing known. */
export function bestiaryEntry(ctx: PanelContext, kind: BestiaryKind): EntryLine[] {
  if (kind.beast !== undefined) return beastEntry(ctx, kind, kind.beast);
  return kind.known === null ? [] : animalEntry(ctx, kind.known);
}

/** The one of the species the map shows that is nearest the hearth (the wagon with none): where `Enter` goes. */
function nearest(ctx: PanelContext, species: string): TileIndex | null {
  const { entities, map } = ctx.readers;
  const table = ctx.registry.table('creatures');
  if (!table.has(species)) return null;
  const index = table.index(species);
  const b = buildings(ctx);
  const home = b === null ? undefined : b.get(b.hearth() !== 0 ? b.hearth() : b.wagon())?.origin;
  const from = home === undefined ? null : map.unpack(home);
  let best: { id: EntityId; far: number } | null = null;
  for (const id of entities.with(C.Creature)) {
    if (entities.get(id, C.Creature)?.species !== index || entities.has(id, C.Summoned) || !creatureShown(ctx.readers, id)) continue;
    const p = entities.get(id, C.Position);
    if (p === undefined) continue;
    const far = from === null ? 0 : Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y)) + Math.abs(p.z - from.z);
    if (best === null || far < best.far) best = { id, far };
  }
  const p = best === null ? undefined : entities.get(best.id, C.Position);
  return p === undefined ? null : map.index(p.x, p.y, p.z);
}

export class BestiaryTab {
  /** The chosen row among the list's lines, heads counted; it never rests on a head. */
  readonly list: ListState = { selected: 0, scroll: 0 };

  /** Off a head, onto the kind under it (or over it, moving up). */
  private settle(lines: readonly Line[], delta = 1): void {
    const st = this.list;
    st.selected = Math.max(0, Math.min(lines.length - 1, st.selected));
    const on = (k: number): boolean => lines[k] !== undefined && !('head' in (lines[k] as Line));
    if (on(st.selected)) return;
    if (delta < 0 && on(st.selected - 1)) st.selected -= 1;
    else if (on(st.selected + 1)) st.selected += 1;
  }

  move(ctx: PanelContext, delta: number): void {
    const lines = bestiaryRows(ctx);
    this.list.selected += delta;
    this.settle(lines, delta);
  }

  chosen(lines: readonly Line[]): BestiaryKind | null {
    const line = lines[this.list.selected];
    return line === undefined || 'head' in line ? null : line.kind;
  }

  /** `Enter`, or a second click: the view goes to the nearest one in sight; false for none. */
  goTo(ctx: PanelContext): boolean {
    const kind = this.chosen(bestiaryRows(ctx));
    const tile = kind === null ? null : nearest(ctx, kind.species);
    if (tile === null) return false;
    ctx.focusOn(tile);
    return true;
  }

  /** The tab under the panel's two rows of tabs. */
  draw(s: Surface, rect: Rect, ctx: PanelContext): void {
    const t = s.theme;
    const str = ctx.strings;
    const col = rect.col + 1;
    const width = rect.cols - 2;
    const lines = bestiaryRows(ctx);
    if (lines.length === 0) return;
    this.settle(lines);
    const kind = this.chosen(lines);
    const entry = (kind === null ? [] : bestiaryEntry(ctx, kind)).flatMap((l) => wrapHang(l.text, width, l.hang ?? 0).map((text) => ({ text, tone: l.tone })));
    // The entry, a rule on each side of it, and the keys.
    const height = Math.max(LIST_ROWS_MIN, Math.min(lines.length, rect.rows - entry.length - 3));
    // The head over the first row stays with it.
    if (this.list.selected === 1) this.list.scroll = 0;
    const blank = lines.map(() => '');
    list(s, { col, row: rect.row, cols: width, rows: height }, blank, this.list, (i) => {
      const line = lines[i];
      if (line === undefined || 'head' in line) return;
      if (this.list.selected === i) this.goTo(ctx);
      else this.list.selected = i;
    });
    const wide = lines.length > height ? width - 1 : width;
    for (let k = 0; k < height && this.list.scroll + k < lines.length; k += 1) {
      const at = this.list.scroll + k;
      this.drawLine(s, col, rect.row + k, wide, ctx, lines[at] as Line, at === this.list.selected);
    }
    let row = rect.row + height;
    separator(s, col, row, width);
    row += 1;
    for (const l of entry) {
      label(s, col, row, l.text, { fg: t[l.tone], width, keys: false });
      row += 1;
    }
    separator(s, col, row, width);
    row += 1;
    const there = kind !== null && nearest(ctx, kind.species) !== null;
    if (there) captionButtons(s, col, row, str.get('ui.bestiary.keys'), [() => { this.goTo(ctx); }], { width });
    else label(s, col, row, str.get('ui.bestiary.keys'), { fg: t.dim, width, keys: false, relabel: true });
  }

  private drawLine(s: Surface, col: number, row: number, width: number, ctx: PanelContext, line: Line, chosen: boolean): void {
    const t = s.theme;
    const str = ctx.strings;
    if ('head' in line) {
      label(s, col, row, str.get(`ui.bestiary.head.${line.head}`), { fg: t.key, width: TEMPER_COL, keys: false });
      if (line.head === 'below') return;
      label(s, col + TEMPER_COL, row, str.get(line.head === 'beasts' ? 'ui.bestiary.col.stays' : 'ui.bestiary.col.temper'), { fg: t.key, keys: false });
      label(s, col + YEAR_COL, row, str.get(line.head === 'beasts' ? 'ui.bestiary.col.came' : 'ui.bestiary.col.seen'), { fg: t.key, keys: false });
      return;
    }
    const { species, known, beast } = line.kind;
    const year = beast !== undefined ? lastCame(ctx, beast) : known === null || known.seen === null ? null : yearOf(known.seen);
    const temper = temperOf(ctx, species);
    const dim = year === null;
    const second = beast !== undefined ? beastStayText(str, beast) : str.get(`ui.bestiary.temper_word.${temper}`);
    const tone = beast !== undefined ? t.text : dim ? t.dim : temper === 'aggressive' ? t.bad : temper === 'territorial' ? t.alert : t.text;
    const cell = (at: number, text: string, room: number, fg: typeof t.text): void => {
      const chars = Array.from(text);
      const cut = chars.length > room;
      label(s, col + at, row, cut ? `${chars.slice(0, room - 1).join('')}»` : text, { width: room, keys: false, ...(chosen ? { fg: t.black, bg: t.text } : { fg }) });
      if (cut) s.tooltip({ col: col + at, row, cols: room, rows: 1 }, text);
    };
    cell(NAME_COL, beastName(ctx.registry, species), TEMPER_COL - NAME_COL - 1, dim ? t.dim : t.text);
    cell(TEMPER_COL, second, YEAR_COL - TEMPER_COL - 1, tone);
    cell(YEAR_COL, year === null ? '—' : str.get('ui.bestiary.year', { n: year }), Math.max(1, width - YEAR_COL), dim ? t.dim : t.text);
    const index = ctx.registry.table('creatures').has(species) ? ctx.registry.table('creatures').index(species) : -1;
    const icon = creatureIcon(ctx.registry, index);
    if (icon === null) return;
    drawIcon(s, col, row, icon);
    // Over the picture's cell, glyph mode's glyph: inverted with its row, dim for a kind never seen.
    if (s.mode !== 'graphics') s.put(col, row, s.glyphs.index(icon.glyph), chosen ? t.black : dim ? t.dim : s.color(icon.fg), chosen ? t.text : t.black);
  }
}
