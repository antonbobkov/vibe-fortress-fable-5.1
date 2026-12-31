/** `ui-screens/panels.md` § Population and `21-immigration.md` § Reader. */
import { seasonOf, SEASON_NAMES, yearOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { Rect } from '@render/cellbuffer';
import type { ImmigrationReader } from '@systems/immigration/reader';
import type { MoraleReader } from '@systems/morale';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import { deadNames } from './look-lingerer';
import { IMMIGRATION_SPIRIT_MIN, KIN_POPULATION } from '@systems/immigration/constants';
import type { BuildingsReader } from '@systems/buildings';
import { NEWCOMERS_FOOD_DAYS } from '../constants';
import { huntersText } from '../messages';
import type { Strings } from '../strings';
import { newcomers } from '../wealth-mark';
import type { Surface } from '../surface';
import { awayRoll } from '../sorties/words';
import { keyCells, label, wrapLabel } from '../widgets';
import { seasonName } from './calendar';
import { markFigure, type PanelContext } from './context';
import { moodTierName } from './mood';
import { dwarvesOf, nameOf } from './units';
import { creatureGlyph } from './units-all';
import { markPortrait } from '../graphical/portraits';

export const POPULATION_CAP_STEP = 1;

/** Graphics mode: the rows of the dwarves' portraits under the count (24 § Graphical interface › Graphical layouts). */
export const POPULATION_PORTRAIT_ROWS = 3;

/**
 * Graphics mode: the fortress's dwarves as a wall of portraits, one cell each, in the Units list's
 * order, over at most {@link POPULATION_PORTRAIT_ROWS} rows (the count above says how many there
 * are in all); each one's tooltip is its name. The rows it took.
 */
function drawPortraitRows(s: Surface, ctx: PanelContext, col: number, row: number, width: number, ids: readonly number[]): number {
  if (s.mode !== 'graphics' || ids.length === 0 || width < 1) return 0;
  const shown = Math.min(ids.length, width * POPULATION_PORTRAIT_ROWS);
  for (let k = 0; k < shown; k += 1) {
    const id = ids[k] as number;
    const cell = { col: col + (k % width), row: row + Math.floor(k / width), cols: 1, rows: 1 };
    label(s, cell.col, cell.row, creatureGlyph(ctx.readers, ctx.registry, id), { width: 1, keys: false });
    markPortrait(s, ctx, cell, id);
    s.tooltip(cell, nameOf(ctx, id), { box: false });
  }
  return Math.ceil(shown / width);
}

export function changePopulationCap(ctx: PanelContext, delta: number): void {
  if (!ctx.readers.has('21')) return;
  const cap = ctx.readers.of<ImmigrationReader>('21').cap();
  ctx.submit({ type: 'SetPopulationCap', n: cap + delta });
}

/**
 * Whether the evaluation to come can bring a wave (21 § Eligibility), the first reason in words; one
 * of Year 1's guaranteed waves says the cousins are coming.
 */
export function eligibilityText(reasons: readonly string[], strings: Strings, guaranteed = false, population = KIN_POPULATION, min = IMMIGRATION_SPIRIT_MIN): string {
  const reason = reasons[0];
  // 21 § Evaluation: a hall below a founding party calls its kin whatever its spirit (play-test 32).
  if (!reason && !guaranteed && population < KIN_POPULATION) return strings.get('ui.population.eligible_kin', { n: KIN_POPULATION });
  if (!reason) return strings.get(guaranteed ? 'ui.population.eligible_guaranteed' : 'ui.population.eligible_yes');
  if (reason === 'cap') return strings.get('ui.population.paused_cap');
  const words = strings.has(`ui.population.reason.${reason}`) ? strings.get(`ui.population.reason.${reason}`, { min }) : reason;
  return strings.get('ui.population.eligible_no', { reason: words });
}

/** The last skip's reason in words (`ui.population.skip.<code>`); an unknown code as it is. */
export function skipWords(reason: string, strings: Strings): string {
  const key = `ui.population.skip.${reason}`;
  return strings.has(key) ? strings.get(key) : reason;
}

export function drawPopulationPanel(s: Surface, rect: Rect, ctx: PanelContext): void {
  if (!ctx.readers.has('21')) return;
  const immigration = ctx.readers.of<ImmigrationReader>('21');
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const ids = dwarvesOf(ctx);
  const children = ids.filter((id) => (ctx.readers.entities.get(id, C.Creature)?.ageTicks ?? 0) < ADULT_AGE_YEARS * TICKS_PER_YEAR).length;
  const strings = ctx.strings;
  label(s, col, rect.row, strings.get('ui.population.dwarves', { n: ids.length, children }), { width });
  // Graphics mode: the dwarves' portraits under the count; every row below moves down by their rows.
  let top = rect.row + drawPortraitRows(s, ctx, col, rect.row + 1, width, ids);
  // Those who are out on our raid or held somewhere are no part of the count above.
  const away = awayRoll(ctx).n;
  if (away > 0) label(s, col, top + 1, strings.get('ui.population.away', { n: away }), { fg: s.theme.dim, width, keys: false });
  if (away > 0) top += 1;
  const cap = immigration.cap();
  const capRow = top + 1;
  const capText = strings.get('ui.population.cap', { cap });
  label(s, col, capRow, capText, { fg: s.theme.value, width });
  for (const cell of keyCells(s, capText, { width })) {
    s.hit({ col: col + cell.from, row: capRow, cols: cell.cols, rows: 1 }, () => changePopulationCap(ctx, cell.key === '-' ? -POPULATION_CAP_STEP : POPULATION_CAP_STEP));
  }
  if (ctx.readers.has('15')) {
    const morale = ctx.readers.of<MoraleReader>('15');
    // Rounded down, so the bar's own figure never stands beside "below" it (T-1479).
    label(s, col, top + 2, strings.get('ui.population.hall_spirit', { tier: moodTierName(strings, morale.hallSpiritTier()), value: Math.floor(morale.hallSpirit()) }), { width });
  }
  const next = immigration.nextEvaluation();
  label(s, col, top + 3, strings.get('ui.population.next', { season: seasonName(strings, next) }), { width });
  // Why no wave comes is the line's fact: it wraps under itself rather than being cut.
  let row = top + 4;
  const waiting = immigration.waiting();
  if (waiting !== null) {
    const foes = strings.get(waiting.kind === 'bandits' ? 'ui.population.waiting_bandits' : 'ui.population.waiting_goblins');
    row += wrapLabel(s, col, row, waiting.kind === 'no_way' ? strings.get('ui.population.shut_out', { n: waiting.count })
      : waiting.kind === 'hunters' ? strings.get('ui.population.hunted', { n: waiting.count, k: waiting.n ?? 1, foes: huntersText(strings, ctx.registry, waiting.species ?? 0, waiting.n ?? 1) }) : strings.get('ui.population.waiting', { n: waiting.count, foes }), { width, indent: 2 });
  }
  const eligibility = immigration.eligibility();
  row += wrapLabel(s, col, row, eligibilityText(eligibility.reasons, strings, eligibility.guaranteed, ids.length, immigration.spiritAsked()), { width, indent: 2 });
  // The dead that linger are part of a low spirit (10 § The lingering, T-1619).
  const dead = eligibility.reasons.includes('spirit') ? deadNames(ctx.readers, strings) : '';
  if (dead !== '') row += wrapLabel(s, col, row, strings.get('ui.population.dead_walk', { names: dead }), { width, indent: 2 });
  // While wealth holds the next wave back, its bar and the wealth (Stocks' figure), whatever the first reason.
  const bar = immigration.wealthBar();
  if (bar.wealth < bar.need) {
    row += wrapLabel(s, col, row, strings.get('ui.population.wealth_bar', { need: markFigure(bar.need), wealth: markFigure(bar.wealth) }), { width, indent: 2 });
  }
  // Why they ask less: a great feast, or the rooms that are spoken of.
  if (bar.need === 0 && !eligibility.guaranteed && immigration.feastWord()) row += wrapLabel(s, col, row, strings.get(eligibility.eligible ? 'ui.population.word_feast_sure' : 'ui.population.word_feast', { min: immigration.spiritAsked() }), { width, indent: 2 });
  else if (!eligibility.guaranteed && immigration.wavesSoFar() > 0) for (const room of immigration.heardOf()) {
    const owner = ctx.readers.of<BuildingsReader>('14').ownerOf(room.zoneId);
    const words = { tier: strings.get(`ui.room_tier.${room.tier}`), room: strings.get(`ui.zone.type.${room.type}`).toLowerCase(), less: markFigure(room.less) };
    row += wrapLabel(s, col, row, owner === 0 ? strings.get('ui.population.word', words) : strings.get('ui.population.word_whose', { ...words, name: nameOf(ctx, owner) }), { width, indent: 2 });
  }
  // How many mouths that is, and how long the stores feed them: the player sees it coming.
  const wave = newcomers(ctx);
  if (wave !== null) row += wrapLabel(s, col, row, strings.get('ui.population.would_come', { n: wave.n, days: wave.days, mouths: wave.mouths }), { width, indent: 2, ...(wave.days < NEWCOMERS_FOOD_DAYS ? { fg: s.theme.alert } : {}) });
  const last = immigration.lastWave();
  const lastText = last
    ? strings.get('ui.population.last_wave', { count: last.count, season: seasonName(strings, SEASON_NAMES[seasonOf(last.tick)] ?? ''), year: yearOf(last.tick) })
    : strings.get('ui.population.last_wave_none');
  label(s, col, row++, lastText, { width });
  label(s, col, row++, strings.get('ui.population.waves', { n: immigration.wavesSoFar() }), { width });
  const skip = immigration.lastSkipReason();
  // A wealth skip keeps its figures as they were at the skip; an older save's has none.
  const skipped = skip === 'wealth' ? immigration.lastSkipWealth() : null;
  const skipText = skipped !== null
    ? strings.get('ui.population.last_skip_wealth', { wealth: markFigure(skipped.wealth), need: markFigure(skipped.need) })
    : strings.get('ui.population.last_skip', { reason: skip === null ? '' : skipWords(skip, strings) });
  if (skip) wrapLabel(s, col, row, skipText, { fg: s.theme.dim, width, indent: 2 });
}
