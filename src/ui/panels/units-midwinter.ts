/**
 * 10 § The midwinter feast in the Units panel (`ui-screens/panels.md` § Units, The midwinter feast):
 * its line over the dwarves while it is offered, and the page that shows what it takes, how it would
 * go as things stand, and takes the answer. Read afresh each frame, as the hall is now.
 */

import type { Rect } from '@render/cellbuffer';
import type { ReaderSet } from '@core/readers';
import type { DwarvesReader, MidwinterView } from '@systems/dwarves';
import { inputStep } from '../input-step';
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
  return short.length === 0 ? strings.get('ui.midwinter.has_all') : strings.get('ui.midwinter.short_of', { list: listText(strings, short, 'and') });
}

/** Its line in the panel: what is asked, or what was answered, and how long there is. */
export function midwinterLine(ctx: Ctx, feast: MidwinterView): string {
  const text = ctx.strings.get(`ui.units.midwinter.${feast.state}`, { n: feast.days });
  return feast.state === 'declined' ? text : `${text} ${midwinterLacks(ctx.strings, feast)}`;
}

/** The page's rows in their groups: when it is; what it takes; how it would go. */
export function midwinterRows(ctx: Ctx, feast: MidwinterView): IdeaRow[][] {
  const s = ctx.strings;
  const lacking = feast.parts.filter((p) => p.have < p.need).length;
  const takes: IdeaRow[] = [{
    text: s.get('ui.midwinter.takes', { n: feast.guests }), tone: 'text',
    right: lacking === 0 ? s.get('ui.inspiration.all_here') : s.get('ui.inspiration.missing', { n: lacking }), rightTone: lacking === 0 ? 'good' : 'bad',
  }];
  for (const { part, have, need } of feast.parts) {
    const text = partText(s, part, need);
    const short = need - have;
    if (short <= 0) { takes.push({ text: s.get('ui.inspiration.has', { text }), tone: 'text', hang: 2, right: s.get('ui.inspiration.have', { have }), rightTone: 'good' }); continue; }
    takes.push({ text: s.get('ui.inspiration.lacks', { text }), tone: 'bad', hang: 2, right: s.get('ui.inspiration.have_short', { have, short }), rightTone: 'bad' });
    const parts = MADE_OF[part];
    const step = parts === undefined ? s.get('ui.midwinter.seats_how') : inputStep(ctx, { parts })?.text ?? '';
    if (step !== '') takes.push({ text: capitalize(step), tone: 'dim', indent: 2 });
  }
  // What the hall would have to live on after.
  const left = (part: string): number => feast.parts.reduce((n, p) => n + (p.part === part ? Math.max(0, p.have - p.need) : 0), 0);
  takes.push({ text: s.get('ui.midwinter.leaves', { ale: partText(s, 'ale', left('ale')), meals: partText(s, 'meals', left('meals')) }), tone: 'text' }, { text: s.get('ui.midwinter.good_meal'), tone: 'dim' });
  const great = feast.grade === 'great';
  return [
    [
      { text: s.get('ui.midwinter.title'), tone: 'key' },
      { text: s.get('ui.midwinter.when', { n: feast.days }), tone: 'dim' },
      { text: s.get(`ui.midwinter.state.${feast.state}`), tone: 'text' },
    ],
    takes,
    [
      { text: s.get(`ui.midwinter.grade.${feast.grade}`), tone: great ? 'good' : feast.grade === 'poor' ? 'bad' : 'value' },
      { text: s.get(feast.again ? 'ui.midwinter.again' : 'ui.midwinter.pays'), tone: 'text' },
      { text: s.get('ui.midwinter.morning'), tone: 'dim' },
    ],
  ];
}

/** The page in the panel's place, its answers under it as buttons. */
export function drawMidwinterPage(s: Surface, whole: Rect, ctx: Ctx, feast: MidwinterView, keys: { yes(): void; no(): void; back(): void }): void {
  const col = whole.col + 1;
  const cols = whole.cols - 2;
  const answers: readonly (readonly [string, string, () => void])[] = [
    ...(feast.state === 'called' ? [] : [['y', ctx.strings.get('ui.midwinter.yes'), keys.yes] as const]),
    ...(feast.state === 'declined' ? [] : [['x', ctx.strings.get(feast.state === 'called' ? 'ui.midwinter.call_off' : 'ui.midwinter.no'), keys.no] as const]),
    ['Esc', ctx.strings.get('ui.inspiration.back'), keys.back],
  ];
  const end = whole.row + whole.rows - answers.length;
  let row = whole.row;
  midwinterRows(ctx, feast).forEach((group, k) => {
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
