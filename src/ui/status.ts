/**
 * The status bar: `ui-screens/fortress-screen.md` § Sidebar closed, "Status row 1 fields left to
 * right: date; weather glyph, word and temperature; `☺` population; `♥` hall spirit tier (colored);
 * `+n` patients (red, hidden when 0); `!n` hostiles on map (red, hidden when 0); `$` caravan
 * present (hidden otherwise); `z` current level; speed glyphs and multiplier (`║` when paused …);
 * `[?] help` at the right edge", and `glyphs-and-colors.md` § Status bar glyphs (speed `►`, `►►`,
 * `►►►`, paused `║`).
 *
 * A field whose owning system is not running is not drawn: hall spirit (15),
 * patients (17), hostiles (18) and the caravan (20) arrive in later milestones (docs/archive/decisions-archive.md
 * D-066).
 */

import type { ReaderSet } from '@core/readers';
import { isQuiet } from '@core/keeper';
import { glyphOfCreature } from '@core/species-flags';
import { weatherField, weatherGlyph, weatherOf } from './panels/calendar';
import { creaturesAt } from './panels/look';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import { blend } from '@render/palette';
import type { GlyphMap, Surface } from './surface';
import {
  GLYPH_BOULDER, GLYPH_ENGRAVED, GLYPH_FORTIFICATION, GLYPH_GRASS, GLYPH_NONE, GLYPH_RAMP, GLYPH_ROUGH_FLOOR, GLYPH_ROUGH_WALL,
  GLYPH_SAPLING, GLYPH_SMOOTH_FLOOR, GLYPH_SOLID_WALL, GLYPH_STAIRS_DOWN, GLYPH_STAIRS_UP, GLYPH_STAIRS_UPDOWN, GLYPH_TREE,
} from '@render/glyphs';
import type { SpriteKey } from './ui-marks';
import type { Strings } from './strings';
import type { MoraleReader } from '@systems/morale';
import { moodTierName } from './panels/mood';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { CombatReader } from '@systems/combat';
import type { HealthReader } from '@systems/health';
import type { ThreatsReader } from '@systems/threats';
import type { TradeReader } from '@systems/trade';
import { UI_NORMAL_SPACING, UI_COMPACT_SPACING } from './constants';
import { fortressLabels, reachesFortress } from './cavern-reach';
import { nobodyRaids } from './raid-lines';

export type Speed = 0 | 1 | 2 | 4;

/** `►`, `►►`, `►►►` by multiplier; `║` when paused. */
export function speedText(speed: Speed): string {
  if (speed === 0) return '║';
  const arrows = speed === 1 ? '►' : speed === 2 ? '►►' : '►►►';
  return `${arrows} ${speed}×`;
}

/**
 * How short row 1's words are (`fortress-screen.md` § Status row 1): 0 as written; 1 the weather its
 * glyph alone; 2 the date short (`1 Spr Y1`) as well; 3 the hall spirit its `♥` alone as well. The
 * weather's words change most often, so they go first and the date keeps its words at 80 columns.
 */
export type StatusShort = 0 | 1 | 2 | 3;

/**
 * The fields of row 1, left to right, without the right-aligned help. A view-only final save never
 * runs, so it has no speed field. Paused, the speed field reads `║ paused` when the row of `cols`
 * cells has room for it beside `[Esc]  [?] help` (the menu entry gives way first), and `║` alone
 * when it does not. A row too narrow for the fields beside `[Esc]  [?]` shortens their words
 * ({@link statusShort}), so the speed field still shows.
 */
export function statusFields(readers: ReaderSet, strings: Strings, z: number, speed: Speed, loadShedding = false, viewOnly = false, cols = Infinity): string[] {
  let fields: string[] = [];
  for (let short = 0 as StatusShort; short <= 3; short = (short + 1) as StatusShort) {
    fields = statusFieldsAt(readers, strings, z, speed, loadShedding, viewOnly, cols, short);
    if (statusFits(fields, strings, cols)) return fields;
  }
  return fields;
}

/** How short row 1's words are at `cols` cells: the first {@link StatusShort} whose row fits, else 3. */
export function statusShort(readers: ReaderSet, strings: Strings, z: number, speed: Speed, loadShedding = false, viewOnly = false, cols = Infinity): StatusShort {
  for (let short = 0 as StatusShort; short < 3; short = (short + 1) as StatusShort) {
    if (statusFits(statusFieldsAt(readers, strings, z, speed, loadShedding, viewOnly, cols, short), strings, cols)) return short;
  }
  return 3;
}

/** Whether the fields, at their spacing, leave room for `[Esc]  [?]` on a row of `cols` cells. */
function statusFits(fields: readonly string[], strings: Strings, cols: number): boolean {
  const left = 1 + fields.reduce((sum, field) => sum + Array.from(field).length, 0) + Math.max(0, fields.length - 1) * statusFieldSpacing(fields, strings, cols);
  return left + Array.from(strings.get('ui.status.menu_short')).length + 2 + Array.from(strings.get('ui.status.help_short')).length + 3 <= cols;
}

function statusFieldsAt(readers: ReaderSet, strings: Strings, z: number, speed: Speed, loadShedding: boolean, viewOnly: boolean, cols: number, short: StatusShort): string[] {
  const fields = statusFieldsBare(readers, strings, z, speed, loadShedding, viewOnly, short);
  if (speed !== 0 || viewOnly || loadShedding) return fields;
  const named = [...fields.slice(0, -1), `${speedText(0)} ${strings.get('ui.status.paused')}`];
  const spacing = statusFieldSpacing(named, strings, cols);
  const left = 1 + named.reduce((sum, field) => sum + Array.from(field).length, 0) + Math.max(0, named.length - 1) * spacing;
  const right = Array.from(strings.get('ui.status.menu_short')).length + 2 + Array.from(strings.get('ui.status.help')).length + 3;
  return left + right <= cols ? named : fields;
}

/** Row 1's date as written ("Day 1 of Spring, Year 1"), for the short date's tooltip. */
export function statusDate(readers: ReaderSet, strings: Strings): string {
  const cal = readers.calendar;
  const season = cal.seasonName.charAt(0).toUpperCase() + cal.seasonName.slice(1);
  return strings.get('ui.status.date', { day: cal.dayOfSeason, season, year: cal.year });
}

function statusFieldsBare(readers: ReaderSet, strings: Strings, z: number, speed: Speed, loadShedding: boolean, viewOnly: boolean, short: StatusShort = 0): string[] {
  const cal = readers.calendar;
  const fields = [short > 1
    ? strings.get('ui.status.date_short', { day: cal.dayOfSeason, season: strings.get(`ui.season_short.${cal.seasonName}`), year: cal.year })
    : statusDate(readers, strings)];
  // 06 weather (T-M3-08): "weather glyph, word and temperature"; the glyph alone when short.
  const weather = weatherField(readers, strings);
  const w = weatherOf(readers);
  if (weather !== null && w !== null) fields.push(short > 0 ? weatherGlyph(w) : weather);
  if (readers.has('10')) {
    fields.push(strings.get('ui.status.pop', { n: readers.of<{ population(): number }>('10').population() }));
  }
  if (readers.has('15')) fields.push(short > 2 ? '♥' : `♥ ${moodTierName(strings, readers.of<MoraleReader>('15').hallSpiritTier())}`);
  if (readers.has('17') && readers.has('10')) {
    const health = readers.of<HealthReader>('17');
    const n = readers.of<{ list(): number[] }>('10').list().filter((id) => health.isPatient(id)).length;
    if (n > 0) fields.push(`+${n}`);
  }
  if (readers.has('18')) {
    const n = visibleHostiles(readers);
    if (n > 0) fields.push(`!${n}`);
    // 18 § Player-facing behavior: the hall sits in its shelter and nobody is coming.
    else if (hearthForNothing(readers)) fields.push(strings.get('ui.status.hearth_up'));
  }
  if (readers.has('20') && readers.of<TradeReader>('20').activeCaravan() !== null) fields.push('$');
  fields.push(strings.get('ui.status.z', { z }));
  if (!viewOnly) fields.push(loadShedding && speed !== 0 ? `${speedText(speed)} ${strings.get('ui.status.slow')}` : speedText(speed));
  return fields;
}

/**
 * `!n` (D-U8, S6): the hostiles on discovered tiles that are not hidden, plus every spotted one,
 * less those with no way in ({@link hostilesSeen}). A creature in a sealed cavern far below is not
 * counted; the threats panel's "Active" agrees.
 */
export function visibleHostiles(readers: ReaderSet): number {
  return visibleHostileIds(readers).length;
}

/** 18 § Player-facing behavior, "The alert can come down": the alert is Hearth, no foe is in view, no party but a thief's is on the map and none is announced. */
export function hearthForNothing(readers: ReaderSet): boolean {
  if (!readers.has('16') || !readers.has('18') || readers.of<CombatReader>('16').alert?.() !== 'hearth') return false;
  return (readers.of<ThreatsReader>('18').coming?.() ?? []).length === 0 && nobodyRaids(readers) && visibleHostiles(readers) === 0;
}

/** The hostiles {@link visibleHostiles} counts, in entity order. */
export function visibleHostileIds(readers: ReaderSet): readonly number[] {
  return hostilesSeen(readers).threat;
}

/**
 * The hostiles in view (on discovered tiles and not hidden, or spotted), in entity order, parted by
 * whether they are a threat now: one of a raiding party always is (its breakers dig and blast their
 * way in); any other only while it can walk to the fortress (18's reach rule, `reachesFortress`). The
 * rest, a cavern's crawlers cut off from the halls and a quiet barrow's keeper asleep, have `noWayIn`: the threats panel shows them dim,
 * and they are counted again the moment a way opens.
 */
export function hostilesSeen(readers: ReaderSet): { readonly threat: readonly number[]; readonly noWayIn: readonly number[] } {
  if (!readers.has('18')) return { threat: [], noWayIn: [] };
  const threats = readers.of<ThreatsReader>('18');
  const map = readers.map;
  const seen = readers.entities.with(C.Creature, C.Position).filter((id) => {
    if (!readers.entities.alive(id) || !threats.isHostile(id)) return false;
    if (threats.isSpotted(id)) return true;
    const p = readers.entities.get(id, C.Position);
    if (p === undefined || threats.isStealthed(id)) return false;
    return (map.flagsAt(map.index(p.x, p.y, p.z)) & TileFlag.Discovered) !== 0;
  });
  if (seen.length === 0) return { threat: seen, noWayIn: [] };
  // With no dwarf standing anywhere (no pathing to ask), every hostile in view counts.
  const found = fortressLabels(readers);
  const labels = found !== null && found.size === 0 ? null : found;
  const threat: number[] = [];
  const noWayIn: number[] = [];
  for (const id of seen) {
    const comes = threats.partyOf(id) !== undefined || (!isQuiet(readers.entities.get(id, C.Hostile)) && reachesFortress(readers, id, labels));
    (comes ? threat : noWayIn).push(id);
  }
  return { threat, noWayIn };
}

/**
 * The right edge of row 1: `[Esc] menu  [?] help`. When the row is too narrow for the word the
 * menu entry shrinks to `[Esc]`, and then the help entry to `[?]`, never a cut word.
 */
export function statusRight(strings: Strings, leftLength: number, cols: number): { menu: string; help: string; text: string } {
  const fits = (menu: string, help: string): boolean => leftLength + Array.from(menu).length + 2 + Array.from(help).length + 3 <= cols;
  const full = strings.get('ui.status.menu');
  const short = strings.get('ui.status.menu_short');
  const help = strings.get('ui.status.help');
  const menu = fits(full, help) ? full : short;
  const helpShown = fits(menu, help) ? help : strings.get('ui.status.help_short');
  return { menu, help: helpShown, text: `${menu}  ${helpShown} ` };
}

/** Row 1 as one line of `cols` cells: the fields three spaces apart, `[Esc] menu  [?] help` at the right edge. */
export function statusRow1(readers: ReaderSet, strings: Strings, z: number, speed: Speed, cols: number, loadShedding = false, viewOnly = false): string {
  const fields = statusFields(readers, strings, z, speed, loadShedding, viewOnly, cols);
  const left =` ${fields.join(' '.repeat(statusFieldSpacing(fields, strings, cols)))}`;
  const right = statusRight(strings, Array.from(left).length, cols).text;
  const pad = Math.max(1, cols - Array.from(left).length - Array.from(right).length);
  return `${left}${' '.repeat(pad)}${right}`;
}

/** Keep the help field inside the minimum viewport without changing field order. */
export function statusFieldSpacing(fields: readonly string[], strings: Strings, cols: number): number {
  const normal = fields.reduce((sum, field) => sum + Array.from(field).length, 0) +
    Math.max(0, fields.length - 1) * UI_NORMAL_SPACING + Array.from(strings.get('ui.status.menu')).length + 2 + Array.from(strings.get('ui.status.help')).length + 3;
  return normal <= cols ? UI_NORMAL_SPACING : UI_COMPACT_SPACING;
}

/**
 * The hotkey strip: its entries, then `[≡] more` (the list of every panel), two cells apart, or one
 * where that shows an entry more. A narrow strip drops complete trailing entries before `[≡] more`,
 * rather than clipping an accelerator; with no room even for `[≡] more` it is empty, so no caller
 * runs past its columns.
 */
export function statusPanelStrip(strings: Strings, cols: number): string {
  const more = strings.get('ui.status.strip_more');
  const cells = (text: string): number => Array.from(text).length;
  if (cells(more) > cols) return '';
  const entries = strings.get('ui.status.strip').split('  ');
  const fitting = (gap: string): string[] => {
    const shown: string[] = [];
    for (const entry of entries) {
      if (cells([...shown, entry, more].join(gap)) > cols) break;
      shown.push(entry);
    }
    return shown;
  };
  const [wide, close] = [fitting('  '), fitting(' ')];
  return close.length > wide.length ? [...close, more].join(' ') : [...wide, more].join('  ');
}

// ---------- graphics mode ----------

/** The view's columns on its level, for whether a hostile is in view. */
export interface StatusView {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z: number;
}

/** A row 1 field's icon in graphics mode: its sprite, and its fact in words (null: a tooltip it has already). */
export interface StatusIcon {
  readonly sprite: SpriteKey;
  readonly tip: string | null;
}

/**
 * The icon of a row 1 field (24 § Graphical interface › The status bar, the log and notifications):
 * the weather's by its state (the moon's at night), `☺` the population, `♥` the hall spirit, `+n`
 * the patients, `!n` the hostiles, `$` the caravan; null for the date, `z` and the speed, which
 * have no glyph standing for a fact. The tooltip says the fact the picture stands for; `+n` and
 * `!n` have theirs in either mode.
 */
export function statusIcon(readers: ReaderSet, strings: Strings, field: string, isWeather: boolean): StatusIcon | null {
  if (isWeather) {
    const w = weatherOf(readers);
    if (w === null) return null;
    const night = w.state() === 'clear' && !w.isDaylight();
    const line = strings.get('ui.calendar.weather', { word: w.state().replace('_', ' '), hours: w.forecast(), temp: w.surfaceTempC() });
    return {
      sprite: `icon:status/weather/${night ? 'night' : w.state()}`,
      tip: strings.get(w.isDaylight() ? 'ui.status.weather_tip_day' : 'ui.status.weather_tip_night', { line }),
    };
  }
  if (field.startsWith('☺')) {
    const n = readers.has('10') ? readers.of<{ population(): number }>('10').population() : 0;
    return { sprite: 'icon:status/population', tip: strings.get('ui.units.count.dwarf', { n }) };
  }
  if (field.startsWith('♥')) {
    const morale = readers.of<MoraleReader>('15');
    return { sprite: 'icon:status/spirit', tip: strings.get('ui.mood.hall_spirit', { tier: moodTierName(strings, morale.hallSpiritTier()), value: Math.floor(morale.hallSpirit()) }) };
  }
  if (field.startsWith('+')) return { sprite: 'icon:status/patients', tip: null };
  if (field.startsWith('!')) return { sprite: 'icon:status/hostiles', tip: null };
  if (field === '$') return { sprite: 'icon:status/caravan', tip: strings.get('ui.status.caravan_tip') };
  return null;
}

/** Whether a hostile the `!n` field counts stands in the view's columns on its level: the pill glows. */
export function hostileInView(readers: ReaderSet, view: StatusView): boolean {
  return visibleHostileIds(readers).some((id) => {
    const p = readers.entities.get(id, C.Position);
    return p !== undefined && p.z === view.z && p.x >= view.x0 && p.x <= view.x1 && p.y >= view.y0 && p.y <= view.y1;
  });
}

/**
 * Graphics mode, over row 1 as the fortress drew it at `rect`: an icon over each field's glyph, its
 * fact as its tooltip; the hostiles' `!n` a red pill, bright while a hostile is in `view`, dark red
 * when none is; the speed field a button, hot while paused. The cells' words stay where they are.
 */
export function markStatusRow1(s: Surface, rect: Rect, readers: ReaderSet, strings: Strings, z: number, speed: Speed, view: StatusView, loadShedding = false, viewOnly = false): void {
  if (s.mode !== 'graphics' || rect.rows <= 0) return;
  const fields = statusFields(readers, strings, z, speed, loadShedding, viewOnly, rect.cols);
  const spacing = statusFieldSpacing(fields, strings, rect.cols);
  const weather = weatherOf(readers) !== null;
  const speedField = viewOnly ? -1 : fields.length - 1;
  let col = rect.col + 1;
  fields.forEach((field, k) => {
    const width = Array.from(field).length;
    const cells = { col, row: rect.row, cols: Math.min(width, rect.col + rect.cols - col), rows: 1 };
    col += width + spacing;
    if (cells.cols <= 0) return;
    if (k === speedField) {
      s.mark({ kind: 'button', rect: cells, state: speed === 0 ? 'hot' : 'normal' });
      return;
    }
    if (field.startsWith('!')) {
      const glow = hostileInView(readers, view);
      const bg = glow ? s.theme.danger : blend(s.theme.danger, s.theme.black, 0.5);
      const chars = Array.from(field);
      chars.forEach((ch, c) => { if (c < cells.cols) s.put(cells.col + c, rect.row, s.glyphs.index(ch), s.theme.text, bg); });
      // With room between the fields, the pill takes a blank cell at each side.
      if (spacing > 2) {
        s.put(cells.col - 1, rect.row, 32, s.theme.text, bg);
        if (cells.col + cells.cols < rect.col + rect.cols) s.put(cells.col + cells.cols, rect.row, 32, s.theme.text, bg);
      }
    }
    const icon = statusIcon(readers, strings, field, k === 1 && weather);
    if (icon === null) return;
    const at = { col: cells.col, row: rect.row, cols: 1, rows: 1 };
    s.mark({ kind: 'icon', rect: at, sprite: icon.sprite });
    if (icon.tip !== null) s.tooltip(at, icon.tip);
  });
}

/** What the hover line describes, as a picture: its sprite, and the glyph and colour drawn until the sprite is. */
export interface HoverPicture {
  readonly sprite: SpriteKey;
  /** A glyph index. */
  readonly glyph: number;
  readonly fg: string;
}

/** `tile:<kind>/<finish>`'s kind word for each terrain kind. */
const KIND_WORDS: Readonly<Record<number, string>> = Object.freeze({
  [TileKind.Open]: 'open',
  [TileKind.Wall]: 'wall',
  [TileKind.Floor]: 'floor',
  [TileKind.Ramp]: 'ramp',
  [TileKind.StairsUp]: 'stairs_up',
  [TileKind.StairsDown]: 'stairs_down',
  [TileKind.StairsUpDown]: 'stairs_updown',
  [TileKind.Fortification]: 'fortification',
  [TileKind.Tree]: 'tree',
  [TileKind.Sapling]: 'sapling',
  [TileKind.Shrub]: 'shrub',
  [TileKind.Boulder]: 'boulder',
});

/** The glyph a terrain kind and finish draw as on the glyph map (23 § Compositor step 2), as a glyph index. */
function terrainGlyph(kind: TileKind, finish: string, grass: boolean): number {
  switch (kind) {
    case TileKind.Wall: return finish === 'rough' ? GLYPH_ROUGH_WALL : finish === 'engraved' ? GLYPH_ENGRAVED : GLYPH_SOLID_WALL;
    case TileKind.Floor: return grass ? GLYPH_GRASS : finish === 'rough' ? GLYPH_ROUGH_FLOOR : GLYPH_SMOOTH_FLOOR;
    case TileKind.Ramp: return GLYPH_RAMP;
    case TileKind.StairsUp: return GLYPH_STAIRS_UP;
    case TileKind.StairsDown: return GLYPH_STAIRS_DOWN;
    case TileKind.StairsUpDown: return GLYPH_STAIRS_UPDOWN;
    case TileKind.Fortification: return GLYPH_FORTIFICATION;
    case TileKind.Tree: return GLYPH_TREE;
    case TileKind.Sapling: return GLYPH_SAPLING;
    case TileKind.Shrub: return GLYPH_GRASS;
    case TileKind.Boulder: return GLYPH_BOULDER;
    case TileKind.Open: return GLYPH_NONE;
  }
}

/**
 * The picture of what the hover line describes (24 § Inspection's tile summary): the creature it
 * names first, by its species; else the tile's terrain by kind and finish, in its material's
 * colour. Null for an undiscovered tile or open air, which the line names in words alone.
 */
export function hoverPicture(readers: ReaderSet, registry: Registry, glyphs: GlyphMap, i: TileIndex): HoverPicture | null {
  if ((readers.map.flagsAt(i) & TileFlag.Discovered) === 0) return null;
  const creature = creaturesAt(readers, i)[0];
  if (creature !== undefined) {
    const c = readers.entities.get(creature, C.Creature);
    const species = registry.table<{ id: string; glyph: string; fg: string }>('creatures').byIndex(c?.species ?? -1);
    if (species === undefined) return null;
    return { sprite: `creature:${species.id}`, glyph: glyphs.index(glyphOfCreature(registry, c)), fg: species.fg };
  }
  const kind = readers.map.kindAt(i);
  if (kind === TileKind.Open) return null;
  const t = readers.has('03') ? readers.of<{ inspect(i: TileIndex): { smoothed: boolean; engraved: boolean } }>('03').inspect(i) : { smoothed: false, engraved: false };
  const finish = t.engraved ? 'engraved' : t.smoothed ? 'smoothed' : 'rough';
  const material = registry.table<{ id: string; color: string }>('materials').byIndex(readers.map.materialAt(i));
  const grass = kind === TileKind.Floor && (readers.map.flagsAt(i) & TileFlag.Grass) !== 0;
  return { sprite: `tile:${KIND_WORDS[kind] ?? 'open'}/${finish}`, glyph: terrainGlyph(kind, finish, grass), fg: material?.color ?? 'gray' };
}

/**
 * Graphics mode: the hover line at (`col`, `row`) starts with the picture of what it describes, an
 * icon in its first cell (a blank in glyph mode's layout), the glyph drawn there until the sprite is.
 */
export function markHoverPicture(s: Surface, col: number, row: number, readers: ReaderSet, registry: Registry, tile: TileIndex | null): void {
  if (s.mode !== 'graphics' || tile === null || !s.inside(col, row)) return;
  const picture = hoverPicture(readers, registry, s.glyphs, tile);
  if (picture === null) return;
  s.put(col, row, picture.glyph, s.color(picture.fg), s.theme.black);
  s.mark({ kind: 'icon', rect: { col, row, cols: 1, rows: 1 }, sprite: picture.sprite });
}
