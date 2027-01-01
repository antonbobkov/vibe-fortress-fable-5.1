/**
 * 10 § The midwinter feast in the Units panel (`ui-screens/panels.md` § Units, The midwinter feast):
 * its line over the dwarves while it is offered, and the page that shows what it takes, how it would
 * go as things stand, and takes the answer. Read afresh each frame, as the hall is now.
 */

import type { Rect } from '@render/cellbuffer';
import type { ReaderSet } from '@core/readers';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader, MidwinterView } from '@systems/dwarves';
import { FEAST_LAST_DAY } from '@systems/dwarves/constants';
import { inputStep } from '../input-step';
import { drinkGone } from '../larder-days';
import { capitalize, listText } from '../messages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, label, separator } from '../widgets';
import type { PanelContext } from './context';
import { drawRows, type IdeaRow } from './units-ideas';

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

/** The items whose making the page tells for a part it is short of. */
const MADE_OF: Readonly<Record<string, readonly string[]>> = { ale: ['drink'], meals: ['fine_meal', 'lavish_meal'] };

/** This winter's feast while it may be answered, or null. */
export function midwinterOf(readers: ReaderSet): MidwinterView | null {
  return readers.has('10') ? readers.of<Partial<DwarvesReader>>('10').midwinter?.() ?? null : null;
}

const partText = (strings: Strings, part: string, n: number): string => strings.get(`ui.midwinter.part.${part}`, { n });

/** "Short of 35 drinks and 4 good meals.", or that all of it is there. */
export function midwinterLacks(strings: Strings, feast: MidwinterView): string {
  const short = feast.parts.filter((p) => p.have < p.need).map((p) => partText(strings, p.part, p.need - p.have));
  const text = short.length === 0 ? strings.get('ui.midwinter.has_all') : strings.get('ui.midwinter.short_of', { list: listText(strings, short, 'and') });
  return feast.more === null || feast.more.met ? text : `${text} ${strings.get('ui.midwinter.short_of_new')}`;
}

/** Its line in the panel: what is asked, or what was answered, and how long there is. */
export function midwinterLine(ctx: Ctx, feast: MidwinterView): string {
  const text = ctx.strings.get(`ui.units.midwinter.${feast.state}`, { n: feast.days });
  return feast.state === 'declined' ? text : `${text} ${midwinterLacks(ctx.strings, feast)}`;
}

/** What makes a great one of the winter after a great one (10 § The midwinter feast, The winter after): either of two things, and how near the hall is to each. */
function moreRows(ctx: Ctx, more: NonNullable<MidwinterView['more']>, guests: number): IdeaRow[] {
  const s = ctx.strings;
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  const last = listText(s, more.drink.last.map((m) => (materials.byIndex(m)?.name ?? '').toLowerCase()).filter((name) => name !== ''), 'and');
  const rows: IdeaRow[] = [{ text: s.get('ui.midwinter.more'), tone: 'text', right: s.get(more.met ? 'ui.inspiration.all_here' : 'ui.midwinter.more_missing'), rightTone: more.met ? 'good' : 'bad' }];
  const line = (text: string, { have, need }: { readonly have: number; readonly need: number }, how: string): void => {
    if (have >= need) { rows.push({ text: s.get('ui.inspiration.has', { text }), tone: 'text', hang: 2, right: s.get('ui.inspiration.have', { have }), rightTone: 'good' }); return; }
    // The one will do: what the other lacks is no fault.
    rows.push({ text: s.get('ui.inspiration.lacks', { text }), tone: more.met ? 'dim' : 'bad', hang: 2, right: s.get('ui.inspiration.have_short', { have, short: need - have }), rightTone: more.met ? 'dim' : 'bad' });
    if (!more.met) rows.push({ text: how, tone: 'dim', indent: 2 });
  };
  line(s.get('ui.midwinter.more_dishes', { n: guests }), more.dishes, s.get('ui.midwinter.more_dishes_how'));
  line(s.get(last === '' ? 'ui.midwinter.more_drink_any' : 'ui.midwinter.more_drink', { n: more.drink.need, last }), more.drink, s.get('ui.midwinter.more_drink_how'));
  return rows;
}

/** The drink that is left, and how long it lasts, as the low-drink line counts it: "87 drinks, about 10 days for 25 dwarves". */
function drinkLeft(ctx: Ctx, n: number): string {
  const ale = partText(ctx.strings, 'ale', n);
  const hall = ctx.readers.has('10') ? ctx.readers.of<Partial<DwarvesReader>>('10').list?.().length ?? 0 : 0;
  if (n === 0 || hall === 0) return ale;
  const days = Math.round(drinkGone(n, hall));
  return ctx.strings.get(days === 0 ? 'ui.midwinter.leaves.no_day' : 'ui.midwinter.leaves.days', { ale, days, n: hall });
}

/** While the evening is due and an alert stands, that it waits for a calm one, and until when: nobody sits down to a feast under an alert. */
export function calmRow(ctx: Ctx, called: boolean, days: number, last: { readonly season: string; readonly day: number }): IdeaRow[] {
  if (!called || days > 1 || !ctx.readers.has('16') || ctx.readers.of<CombatReader>('16').alert() === 'calm') return [];
  const s = ctx.strings;
  return [{ text: s.get('ui.midwinter.waits_calm', { date: s.get('ui.harvest.date', { season: s.get(`ui.season.${last.season}`), n: last.day }) }), tone: 'bad' }];
}

/** The page's rows in their groups: when it is; what it takes; how it would go. */
export function midwinterRows(ctx: Ctx, feast: MidwinterView): IdeaRow[][] {
  const s = ctx.strings;
  const lacking = feast.parts.filter((p) => p.have < p.need).length;
  const takes: IdeaRow[] = [{
    text: s.get('ui.midwinter.takes', { n: feast.guests }), tone: 'text',
    right: lacking === 0 ? s.get('ui.inspiration.all_here') : s.get('ui.inspiration.missing', { n: lacking }), rightTone: lacking === 0 ? 'good' : 'bad',
  }];
  for (const { part, have, need, spoils } of feast.parts) {
    const text = partText(s, part, need);
    const short = need - have;
    const turns: IdeaRow[] = spoils === undefined ? [] : [{ text: s.get('ui.midwinter.spoils', { n: spoils }), tone: 'dim', indent: 2 }];
    if (short <= 0) { takes.push({ text: s.get('ui.inspiration.has', { text }), tone: 'text', hang: 2, right: s.get('ui.inspiration.have', { have }), rightTone: 'good' }, ...turns); continue; }
    takes.push({ text: s.get('ui.inspiration.lacks', { text }), tone: 'bad', hang: 2, right: s.get('ui.inspiration.have_short', { have, short }), rightTone: 'bad' }, ...turns);
    const parts = MADE_OF[part];
    const step = parts === undefined ? s.get('ui.midwinter.seats_how') : inputStep(ctx, { parts })?.text ?? '';
    if (step !== '') takes.push({ text: capitalize(step), tone: 'dim', indent: 2 });
  }
  // What the hall would have to live on after.
  const left = (part: string): number => feast.parts.reduce((n, p) => n + (p.part === part ? Math.max(0, p.have - p.need) : 0), 0);
  takes.push({ text: s.get('ui.midwinter.leaves', { ale: drinkLeft(ctx, left('ale')), meals: partText(s, 'meals', left('meals')) }), tone: 'text' }, { text: s.get('ui.midwinter.good_meal'), tone: 'dim' }, { text: s.get('ui.midwinter.kept'), tone: 'dim' });
  const same = feast.grade === 'great' && feast.more?.met === false;
  const great = feast.grade === 'great' && !same;
  return [
    [
      { text: s.get('ui.midwinter.title'), tone: 'key' },
      { text: s.get('ui.midwinter.when', { n: feast.days }), tone: 'dim' },
      ...calmRow(ctx, feast.state === 'called', feast.days, { season: 'winter', day: FEAST_LAST_DAY }),
      { text: s.get(`ui.midwinter.state.${feast.state}`), tone: 'text' },
    ],
    takes,
    ...(feast.more === null ? [] : [moreRows(ctx, feast.more, feast.guests)]),
    [
      { text: s.get(`ui.midwinter.grade.${same ? 'same' : feast.grade}`), tone: great ? 'good' : feast.grade === 'poor' ? 'bad' : 'value' },
      { text: s.get(feast.more === null || feast.more.met ? 'ui.midwinter.pays' : 'ui.midwinter.again'), tone: 'text' },
      { text: s.get('ui.midwinter.morning'), tone: 'dim' },
    ],
  ];
}

/** The page in the panel's place, its answers under it as buttons. */
export function drawMidwinterPage(s: Surface, whole: Rect, ctx: Ctx, feast: MidwinterView, keys: { yes(): void; no(): void; back(): void }): void {
  drawFeastPage(s, whole, ctx, feast.state, midwinterRows(ctx, feast), keys);
}

/** A feast's page and the answers to it: midwinter's, and the harvest evening's. */
export function drawFeastPage(s: Surface, whole: Rect, ctx: Ctx, state: MidwinterView['state'], groups: IdeaRow[][], keys: { yes(): void; no(): void; back(): void }): void {
  const col = whole.col + 1;
  const cols = whole.cols - 2;
  const answers: readonly (readonly [string, string, () => void])[] = [
    ...(state === 'called' ? [] : [['y', ctx.strings.get('ui.midwinter.yes'), keys.yes] as const]),
    ...(state === 'declined' ? [] : [['x', ctx.strings.get(state === 'called' ? 'ui.midwinter.call_off' : 'ui.midwinter.no'), keys.no] as const]),
    ['Esc', ctx.strings.get('ui.inspiration.back'), keys.back],
  ];
  const end = whole.row + whole.rows - answers.length;
  let row = whole.row;
  groups.forEach((group, k) => {
    if (row >= end) return;
    if (k > 0) { separator(s, col, row, cols); row += 1; }
    row += drawRows(s, { col, row, cols, rows: Math.max(0, end - row) }, group);
  });
  const ends = answers.map(([key, text, run], k) => button(s, col, row + k, key, text, run));
  // Nothing is lost by a no, whenever it is said.
  const no = answers.findIndex(([key]) => key === 'x');
  const at = (ends[no] ?? 0) + 2;
  if (no >= 0) label(s, col + at, row + no, ctx.strings.get('ui.midwinter.free'), { fg: s.theme.dim, width: cols - at, keys: false });
}
