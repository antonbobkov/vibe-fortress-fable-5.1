/**
 * The calendar panel and the status bar's weather field: `06` § Player-facing behavior ("Status
 * bar: a weather glyph and word … and the temperature in °C"; "The calendar panel (from the status
 * bar date) shows the season, the day, daylight hours, and the current weather with its remaining
 * hours") and `glyphs-and-colors.md` § Status bar glyphs. docs/04-implementation/ui-screens/fortress-screen.md § Status bar.
 */

import { DAYS_PER_SEASON } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import { FEAST_DAY, HARVEST_DAY } from '@systems/dwarves/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { PlantsReader } from '@systems/plants';
import type { TradeReader } from '@systems/trade';
import { CARAVAN_DAY_MAX, CARAVAN_DAY_MIN } from '@systems/trade/constants';
import type { Strings } from '../strings';
import type { Surface, Theme } from '../surface';
import { label } from '../widgets';
import { buildings, type PanelContext } from './context';
import { cellIcon } from './gfx';
import { plotRipening } from './zones';

interface WeatherLike {
  state(): string;
  surfaceTempC(): number;
  isDaylight(): boolean;
  forecast(): number;
  daylightHours(): readonly [number, number];
}

/** § Status bar glyphs: clear `☼` (the moon `C` at night), overcast `≡`, rain `'`, storm `↯`, snow `*`, fog `≡`, heatwave `☼`, cold snap `*`. */
export const WEATHER_GLYPHS: Readonly<Record<string, string>> = Object.freeze({
  clear: '☼',
  overcast: '≡',
  rain: "'",
  storm: '↯',
  snow: '*',
  fog: '≡',
  heatwave: '☼',
  cold_snap: '*',
});

/** The moon, "`C` in `dark_cyan`". */
export const MOON_GLYPH = 'C';

export function weatherOf(readers: ReaderSet): WeatherLike | null {
  return readers.has('06') ? readers.of<WeatherLike>('06') : null;
}

/** The glyph of the weather field: the state's, with the moon for a clear night. */
export function weatherGlyph(w: WeatherLike): string {
  const state = w.state();
  if (state === 'clear' && !w.isDaylight()) return MOON_GLYPH;
  return WEATHER_GLYPHS[state] ?? '?';
}

/** The glyph's colour: heatwave red, cold snap cyan, fog dim, the moon dark cyan, else the text colour. */
export function weatherColor(w: WeatherLike, theme: Theme): Rgb {
  const state = w.state();
  if (state === 'heatwave') return theme.hot;
  if (state === 'cold_snap') return theme.cold;
  if (state === 'fog') return theme.dim;
  if (state === 'clear' && !w.isDaylight()) return theme.moon;
  return theme.text;
}

/** `☼ clear 21°C`. */
export function weatherField(readers: ReaderSet, strings: Strings): string | null {
  const w = weatherOf(readers);
  if (w === null) return null;
  return strings.get('ui.status.weather', { glyph: weatherGlyph(w), word: w.state().replace('_', ' '), temp: w.surfaceTempC() });
}

/** A season's name as a panel writes it ("Spring"), from the calendar's id of it ("spring"). */
export function seasonName(strings: Strings, season: string): string {
  return strings.has(`ui.season.${season}`) ? strings.get(`ui.season.${season}`) : season;
}

const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

/** One thing that is to come: what, when in words, and the days to it (its first day, of a span). */
export interface ComingRow { readonly days: number; readonly text: string; readonly when: string }

/**
 * What a player may know is to come (`panels.md` § Calendar), the soonest first: the seasons' turns
 * up to winter, each people's next caravan as the span of days it keeps to, the midwinter feast, and
 * what ripens in the farm plots. The day a caravan was drawn is not told.
 */
export function comingRows(ctx: PanelContext): ComingRow[] {
  const { readers, strings } = ctx;
  const cal = readers.calendar;
  const today = (cal.year * 4 + cal.season) * DAYS_PER_SEASON + cal.dayOfSeason;
  const until = (year: number, season: number, day: number): number => (year * 4 + season) * DAYS_PER_SEASON + day - today;
  const inDays = (days: number): string => strings.get(days <= 0 ? 'ui.calendar.today' : days === 1 ? 'ui.calendar.tomorrow' : 'ui.calendar.in_days', { n: days });
  const rows: ComingRow[] = [];
  const add = (days: number, text: string, when = inDays(days)): void => { rows.push({ days, text, when }); };

  const next = cal.season === 3 ? 0 : cal.season + 1;
  const turn = DAYS_PER_SEASON + 1 - cal.dayOfSeason;
  if (next !== 3) add(turn, strings.get('ui.calendar.begins', { season: seasonName(strings, SEASONS[next] as string) }));
  if (cal.season !== 3) add(until(cal.year, 3, 1), strings.get('ui.calendar.winter'));

  if (readers.has('20')) {
    const trade = readers.of<TradeReader>('20');
    const here = trade.activeCaravan();
    for (const [id, season] of Object.entries(trade.schedule())) {
      const civ = id as Parameters<TradeReader['dueYear']>[0];
      const text = strings.get('ui.calendar.caravan', { civ: strings.get(`ui.civ.name.${civ}`) });
      if (here?.civ === civ) { add(0, text, strings.get('ui.calendar.here')); continue; }
      const year = Math.max(trade.dueYear(civ), trade.awayUntil(civ));
      if (year === Infinity) continue;
      const at = SEASONS.indexOf(season as (typeof SEASONS)[number]);
      const from = until(year, at, CARAVAN_DAY_MIN);
      if (from > 0) add(from, text, strings.get('ui.calendar.in_span', { from, to: until(year, at, CARAVAN_DAY_MAX) }));
      else add(0, text, strings.get('ui.calendar.any_day'));
    }
  }

  // 10 § The midwinter feast: its evening once it is called, else the day it is held on. One declined is not to come.
  if (readers.has('10')) {
    // § The harvest evening: while it is offered or called; before that nobody has thought of it.
    const harvest = readers.of<DwarvesReader>('10').harvest?.() ?? null;
    if (harvest !== null && harvest.state !== 'declined') add(Math.max(0, until(cal.year, 2, HARVEST_DAY)), strings.get(harvest.state === 'offered' ? 'ui.calendar.harvest_offered' : 'ui.calendar.harvest'));
    const feast = readers.of<DwarvesReader>('10').midwinter?.() ?? null;
    if (feast !== null && feast.state !== 'declined') add(feast.days, strings.get(feast.state === 'offered' ? 'ui.calendar.feast_offered' : 'ui.calendar.feast'));
    else if (feast === null && until(cal.year, 3, FEAST_DAY) > 0) add(until(cal.year, 3, FEAST_DAY), strings.get('ui.calendar.feast'));
  }

  // 07 § Growth: each kind of crop once, on the day of its first plot.
  const zones = buildings(ctx);
  if (readers.has('07') && zones !== null) {
    const plants = readers.of<PlantsReader>('07');
    const ripe = new Map<string, { n: number; days: number; name: string; held: string | null }>();
    const crops = plants.crops();
    for (const zoneId of plants.plots()) {
      const zone = zones.zone(zoneId);
      if (zone === undefined) continue;
      const plot = plotRipening(ctx, plants, zone, crops.filter((id) => plants.cropInfo(id)?.plotZoneId === zoneId));
      if (plot === null || plot.days === null) continue;
      // What the cold holds back has no day to be ripe on, only a season to go on in (T-1850).
      const key = `${plot.name}:${plot.held}`;
      const seen = ripe.get(key);
      ripe.set(key, { n: (seen?.n ?? 0) + plot.n, days: Math.min(seen?.days ?? Infinity, plot.days), name: plot.name, held: plot.held ? SEASONS[plot.season] ?? null : null });
    }
    for (const { n, days, name, held } of ripe.values()) {
      if (held === null) add(days, strings.get('ui.calendar.ripe', { n, name }));
      else add(days, strings.get('ui.calendar.held', { n, name }), strings.get('ui.calendar.held_until', { season: seasonName(strings, held).toLowerCase() }));
    }
  }
  return rows.sort((a, b) => a.days - b.days);
}

export function drawCalendarPanel(s: Surface, rect: Rect, ctx: PanelContext): void {
  const { readers, strings } = ctx;
  const cal = readers.calendar;
  const season = seasonName(strings, cal.seasonName);
  const lines = [strings.get('ui.calendar.season', { season, year: cal.year }), strings.get('ui.calendar.day', { day: cal.dayOfSeason, hour: cal.hour })];
  const w = weatherOf(readers);
  if (w !== null) {
    const [rise, set] = w.daylightHours();
    lines.push(strings.get('ui.calendar.daylight', { rise, set }));
    lines.push(strings.get('ui.calendar.weather', { word: w.state().replace('_', ' '), hours: w.forecast(), temp: w.surfaceTempC() }));
  }
  lines.forEach((text, k) => {
    if (k < rect.rows) label(s, rect.col + 1, rect.row + k, text, { width: rect.cols - 2 });
  });
  // Graphics mode: the weather's picture before its line, as the status bar shows it.
  if (w !== null && lines.length > 3 && rect.rows > 3) cellIcon(s, rect.col, rect.row + 3, `icon:status/weather/${w.state() === 'clear' && !w.isDaylight() ? 'night' : w.state()}`);
  if (rect.rows > 0) cellIcon(s, rect.col, rect.row, 'icon:panel/calendar');
  // What is known to come, the soonest first, its days at the right edge.
  const top = rect.row + lines.length + 1;
  const width = rect.cols - 2;
  const coming = comingRows(ctx);
  if (coming.length === 0 || top + 1 >= rect.row + rect.rows) return;
  label(s, rect.col + 1, top, strings.get('ui.calendar.coming'), { fg: s.theme.key, width });
  coming.slice(0, rect.row + rect.rows - top - 1).forEach((row, k) => {
    const when = Array.from(row.when).length;
    label(s, rect.col + 1, top + 1 + k, row.text, { width: Math.max(1, width - when - 1) });
    label(s, rect.col + 1 + width - when, top + 1 + k, row.when, { fg: s.theme.dim, width: when });
  });
}
