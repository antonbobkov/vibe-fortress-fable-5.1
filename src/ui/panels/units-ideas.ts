/**
 * 10 § Inspiration in the Units panel (`ui-screens/panels.md` § Units, Inspirations): the section
 * under the dwarves, three rows for each idea, and the page that shows one idea whole and takes its
 * answer. The rows are made apart from the drawing, so their order and words are tested without a
 * screen, and they are read afresh each frame: what the hall has and the days left are today's.
 */

import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { EntityId } from '@core/types';
import type { DwarvesReader, InspirationView } from '@systems/dwarves';
import { INSPIRED_JOB, tierName } from '@systems/dwarves';
import { INSPIRE_UNANSWERED_MAX } from '@systems/dwarves/constants';
import type { JobsReader } from '@systems/jobs';
import { IDEAS_MIN_ROWS, IDEAS_PANEL_PERCENT } from '../constants';
import { benchName, ideaThing, makerName, missingText, needStep, needText, shortOf } from '../inspiration';
import { capitalize, jobBlockText, withArticle } from '../messages';
import type { Surface } from '../surface';
import { button, label, separator, wrapHang } from '../widgets';
import { marks, type PanelContext } from './context';

/** The colour of a row's words: `gold` is `artifact_gold`, `violet` `inspired_violet`, the rest the theme's. */
export type IdeaTone = 'key' | 'gold' | 'violet' | 'text' | 'value' | 'dim' | 'good' | 'bad';

export interface IdeaRow {
  readonly text: string;
  readonly tone: IdeaTone;
  /** What stands at the row's right end. */
  readonly right?: string;
  readonly rightTone?: IdeaTone;
  /** Cells the row's words start in, on every line of it. */
  readonly indent?: number;
  /** Cells its later lines start in, beyond the indent. */
  readonly hang?: number;
}

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

const tenths = (idea: InspirationView): number => Math.floor((idea.progress ?? 0) / 10);
const thingOf = (ctx: Ctx, idea: InspirationView): string => ctx.strings.get('ui.inspiration.what', { name: idea.design.name, thing: ideaThing(ctx, idea.design.type, idea.design.material) });

/** The days an idea has left: to answer, or to be held. */
export function ideaDays(idea: InspirationView): number {
  return idea.state === 'offered' ? idea.answerDays : idea.holdDays ?? 0;
}

const ORDER = { offered: 0, working: 1, held: 2 } as const;

/** The ideas as the section lists them: those that wait for an answer first, then those at work, then those held; of each the least time left first. */
export function ideasInOrder(ideas: readonly InspirationView[]): InspirationView[] {
  return ideas.slice().sort((a, b) => ORDER[a.state] - ORDER[b.state] || ideaDays(a) - ideaDays(b) || a.id - b.id);
}

/** An idea's rows in the section: its name and thing, its maker and where it stands, what it is short of and how long it has. */
export function sectionRows(ctx: Ctx, idea: InspirationView): IdeaRow[] {
  const s = ctx.strings;
  const missing = missingText(ctx, idea);
  return [
    { text: thingOf(ctx, idea), tone: 'gold', hang: 2 },
    { text: makerName(ctx.readers, s, idea.dwarfId), tone: 'text', indent: 2, right: s.get(`ui.units.idea.${idea.state}`), rightTone: idea.state === 'offered' ? 'violet' : 'dim' },
    {
      text: missing === '' ? s.get('ui.units.idea.has_all') : s.get('ui.units.idea.needs', { missing }), tone: missing === '' ? 'good' : 'bad', indent: 2, hang: 2,
      right: idea.state === 'working' ? s.get('ui.units.idea.percent', { percent: tenths(idea) }) : s.get('ui.units.idea.days', { n: ideaDays(idea) }), rightTone: 'dim',
    },
  ];
}

/** What a dwarf has in mind, for its view in Look: each idea's name and thing, how long it has, and what it is short of. */
export function lookIdeaRows(ctx: Ctx, dwarfId: EntityId): { readonly id: number; readonly name: string; readonly rows: readonly IdeaRow[] }[] {
  const s = ctx.strings;
  const mine = ctx.readers.of<Partial<DwarvesReader>>('10').inspirations?.().filter((idea) => idea.dwarfId === dwarfId) ?? [];
  return ideasInOrder(mine).map((idea) => {
    const missing = missingText(ctx, idea);
    return { id: idea.id, name: thingOf(ctx, idea), rows: [
      timeRow(ctx, idea),
      missing === '' ? { text: s.get('ui.look.idea.has_all'), tone: 'good' } : { text: s.get('ui.look.idea.lacks', { missing }), tone: 'bad' },
    ] };
  });
}

/** Why the work of an idea stands still, as the Jobs panel says it of the job; null while nothing holds it up. */
function workStops(ctx: Ctx, idea: InspirationView): string | null {
  if (!ctx.readers.has('11')) return null;
  const jobs = ctx.readers.of<JobsReader>('11');
  const job = jobs.list('blocked').find((j) => j.data['inspirationId'] === idea.id && jobs.typeOf(j.id) === INSPIRED_JOB);
  return job === undefined ? null : capitalize(jobBlockText(ctx, job).long);
}

/** How long an idea has: to be answered, to be held, or how far the work is. */
function timeRow(ctx: Ctx, idea: InspirationView): IdeaRow {
  const s = ctx.strings;
  if (idea.state === 'offered') return { text: s.get('ui.inspiration.answer_within', { n: idea.answerDays }), tone: 'violet' };
  if (idea.state === 'held') return { text: s.get('ui.inspiration.hold_left', { n: idea.holdDays ?? 0 }), tone: 'text' };
  const stops = workStops(ctx, idea);
  if (stops !== null) return { text: stops, tone: 'bad' };
  return { text: s.get((idea.progress ?? 0) === 0 ? 'ui.inspiration.gathering' : 'ui.inspiration.at_work', { percent: tenths(idea), bench: benchName(ctx, idea.bench) }), tone: 'text' };
}

/** The page of one idea, in the groups a line is drawn between: what it is and does; what it takes; how long it has. */
export function pageRows(ctx: Ctx, idea: InspirationView): IdeaRow[][] {
  const { strings: s, registry, readers } = ctx;
  const { parts } = idea;
  const dwarf = makerName(readers, s, idea.dwarfId);
  const trade = registry.table<{ id: string; name: string; profession?: string }>('skills').byId(idea.skill);
  const what: IdeaRow[] = [
    { text: s.get(`ui.inspiration.title.${idea.state}`, { dwarf }), tone: 'key' },
    { text: s.get('ui.inspiration.maker', { tier: tierName(idea.level), trade: (trade?.profession ?? trade?.name ?? idea.skill).toLowerCase() }), tone: 'dim' },
    { text: '', tone: 'text' },
    { text: thingOf(ctx, idea), tone: 'gold', hang: 2 },
  ];
  if (idea.quality !== null) {
    const [least, best] = idea.quality;
    const quality = s.get(`ui.item.quality.${least}`);
    what.push({ text: capitalize(least === best ? quality : s.get('ui.inspiration.quality', { least: quality })), tone: 'text' });
  }
  what.push(
    { text: s.get('ui.inspiration.worth', { worth: marks(idea.worth) }), tone: 'text' },
    { text: s.get('ui.look.artifact.strength'), tone: 'gold', right: String(parts.strength), rightTone: 'gold' },
  );
  for (const [part, tone] of [...parts.traits.map((p) => [p, 'value'] as const), ...(parts.quirk === undefined ? [] : [[parts.quirk, 'bad'] as const])]) {
    what.push({ text: part.name, tone, right: String(part.points), rightTone: tone });
    if (part.line !== '') what.push({ text: part.line, tone: 'text', indent: 2 });
  }

  const bench = benchName(ctx, idea.bench);
  const stands = idea.benchStands || idea.state === 'working';
  const lacking = shortOf(idea).length + (stands ? 0 : 1);
  const takes: IdeaRow[] = [{
    text: s.get('ui.inspiration.takes'), tone: 'text',
    right: lacking === 0 ? s.get('ui.inspiration.all_here') : s.get('ui.inspiration.missing', { n: lacking }), rightTone: lacking === 0 ? 'good' : 'bad',
  }];
  for (const need of idea.needs) {
    const text = need.own === true ? s.get('ui.inspiration.own', { text: needText(ctx, need) }) : needText(ctx, need);
    const short = need.count - need.have;
    takes.push(short > 0
      ? { text: s.get('ui.inspiration.lacks', { text }), tone: 'bad', hang: 2, right: s.get('ui.inspiration.have_short', { have: need.have, short }), rightTone: 'bad' }
      : { text: s.get('ui.inspiration.has', { text }), tone: 'text', hang: 2, right: s.get('ui.inspiration.have', { have: need.have }), rightTone: 'good' });
    const step = short > 0 ? needStep(ctx, idea, need) : '';
    if (step !== '') takes.push({ text: step, tone: 'dim', indent: 2 });
  }
  const benchText = withArticle(s, bench);
  takes.push(stands
    ? { text: s.get('ui.inspiration.has', { text: benchText }), tone: 'text', hang: 2, right: s.get('ui.inspiration.bench_ready'), rightTone: 'good' }
    : { text: s.get('ui.inspiration.lacks', { text: benchText }), tone: 'bad', hang: 2, right: s.get('ui.inspiration.bench_none'), rightTone: 'bad' });
  if (idea.needs.some((need) => need.own === true)) takes.push({ text: s.get('ui.inspiration.own_why', { dwarf }), tone: 'dim', hang: 2 });

  const time: IdeaRow[] = [timeRow(ctx, idea)];
  if (idea.state === 'held') {
    const other = readers.of<DwarvesReader>('10').inspirations().some((i) => i.dwarfId === idea.dwarfId && i.state === 'working');
    time.push({ text: s.get(lacking > 0 ? 'ui.inspiration.still_short' : other ? 'ui.inspiration.other_first' : 'ui.inspiration.all_there'), tone: 'dim' });
  }
  return [what, takes, time];
}

export function ideaColours(s: Surface): Record<IdeaTone, Rgb> {
  const t = s.theme;
  return { key: t.key, gold: s.color('artifact_gold'), violet: s.color('inspired_violet'), text: t.text, value: t.value, dim: t.dim, good: t.good, bad: t.bad };
}

/** A row's lines in `width` cells; the words keep clear of what stands at the right of the first. */
function linesOf(row: IdeaRow, width: number): string[] {
  const right = row.right === undefined ? 0 : Array.from(row.right).length + 1;
  return row.text === '' ? [''] : wrapHang(row.text, Math.max(2, width - (row.indent ?? 0) - right), row.hang ?? 0);
}

const heightOf = (rows: readonly IdeaRow[], width: number): number => rows.reduce((sum, row) => sum + linesOf(row, width).length, 0);

/** Draw the rows from the top of `rect` down to its end; the rows they took. */
export function drawRows(s: Surface, rect: Rect, rows: readonly IdeaRow[]): number {
  const tones = ideaColours(s);
  let at = rect.row;
  const end = rect.row + rect.rows;
  for (const row of rows) {
    linesOf(row, rect.cols).forEach((text, k) => {
      if (at >= end) return;
      label(s, rect.col + (row.indent ?? 0), at, text, { fg: tones[row.tone], width: rect.cols - (row.indent ?? 0), keys: false });
      if (k === 0 && row.right !== undefined) {
        const cols = Array.from(row.right).length;
        label(s, rect.col + rect.cols - cols, at, row.right, { fg: tones[row.rightTone ?? 'dim'], width: cols, keys: false });
      }
      at += 1;
    });
  }
  return at - rect.row;
}

/** What the section needs of the panel: the ideas in their order, where its cursor is (null: in the table), and what its keys do. */
export interface IdeaSection {
  readonly ideas: readonly InspirationView[];
  readonly cursor: number | null;
  go(): void;
  open(id: number): void;
}

interface SectionLayout { readonly rows: number; draw(s: Surface, rect: Rect): void }

/** The section laid out for a panel of `height` rows by `width` cells: the rows it takes, none without an idea, and its drawing. */
export function layoutSection(ctx: Ctx, section: IdeaSection, width: number, height: number): SectionLayout {
  const { ideas, cursor } = section;
  if (ideas.length === 0) return { rows: 0, draw: () => undefined };
  const s = ctx.strings;
  const resting = ctx.readers.of<Partial<DwarvesReader>>('10').restingMakers?.() ?? [];
  const waiting = ideas.filter((idea) => idea.state === 'offered').length;
  const foot: IdeaRow[] = [
    ...(waiting < INSPIRE_UNANSWERED_MAX ? [] : [{ text: s.get('ui.units.ideas_full', { n: waiting }), tone: 'dim', hang: 2 } as const]),
    ...(resting.length === 0 ? [] : [{
      text: s.get('ui.units.idea_resting', { list: resting.map((r) => s.get('ui.units.idea_resting_one', { dwarf: makerName(ctx.readers, s, r.dwarfId), n: r.days })).join('; ') }), tone: 'dim', hang: 2,
    } as const]),
  ];
  const blocks = ideas.map((idea) => sectionRows(ctx, idea));
  const heights = blocks.map((rows) => heightOf(rows, width));
  const footRows = heightOf(foot, width);
  const all = heights.reduce((sum, n) => sum + n, 0);
  const most = Math.max(IDEAS_MIN_ROWS, Math.floor((height * IDEAS_PANEL_PERCENT) / 100)) - 1 - footRows;
  // The cursor's idea is always whole: those before it give way, and a line says how many do not show.
  const room = all <= most ? all : most - 1;
  const upTo = (from: number, to: number): number => heights.slice(from, to + 1).reduce((sum, n) => sum + n, 0);
  let first = 0;
  while (first < (cursor ?? 0) && upTo(first, cursor ?? 0) > room) first += 1;
  let last = first;
  while (last + 1 < blocks.length && upTo(first, last + 1) <= room) last += 1;
  const hidden = blocks.length - (last - first + 1);
  return {
    // A blank over the head, the head, the ideas, the line of those that do not show, the foot.
    rows: 2 + upTo(first, last) + (hidden > 0 ? 1 : 0) + footRows,
    draw: (surface, rect) => {
      let row = rect.row + 1;
      label(surface, rect.col, row, s.get('ui.units.ideas_title', { n: ideas.length }), { fg: surface.theme.key, width: rect.cols, keys: false });
      const go = s.get(cursor === null ? 'ui.units.ideas_go' : 'ui.units.ideas_read');
      const cols = Array.from(go).length;
      const at = { col: rect.col + rect.cols - cols, row, cols, rows: 1 };
      label(surface, at.col, row, go, { width: cols });
      surface.hit(at, () => section.go());
      row += 1;
      for (let k = first; k <= last; k += 1) {
        const rows = blocks[k] as IdeaRow[];
        const cells = { col: rect.col, row, cols: rect.cols, rows: heights[k] as number };
        drawRows(surface, cells, rows);
        if (k === cursor) surface.invert({ ...cells, rows: linesOf(rows[0] as IdeaRow, rect.cols).length });
        surface.hit(cells, () => section.open((ideas[k] as InspirationView).id));
        row += cells.rows;
      }
      if (hidden > 0) row += drawRows(surface, { ...rect, row, rows: 1 }, [{ text: s.get('ui.units.ideas_more', { n: hidden }), tone: 'dim' }]);
      drawRows(surface, { ...rect, row, rows: footRows }, foot);
    },
  };
}

/** What the page does: the three answers and the way back. */
export interface IdeaPageKeys { yes(): void; later(): void; no(): void; back(): void; maker(): void }

/** The page of one idea in the panel's place, its answers under it as buttons, each with what comes of it. */
export function drawIdeaPage(s: Surface, whole: Rect, ctx: Ctx, idea: InspirationView, keys: IdeaPageKeys): void {
  const { strings } = ctx;
  const col = whole.col + 1;
  const cols = whole.cols - 2;
  const answers: readonly (readonly [string, string, string, () => void])[] = [
    ...(idea.state !== 'offered' ? [['x', 'give_up', 'gone', () => keys.no()] as const] : [
      ['y', 'yes', 'held_for', () => keys.yes()] as const,
      ...(idea.deferred ? [] : [['n', 'later', 'asks_again', () => keys.later()] as const]),
      ['x', 'no', 'gone', () => keys.no()] as const,
    ]),
    ['Esc', 'back', '', () => keys.back()],
  ];
  const end = whole.row + whole.rows - answers.length;
  let row = whole.row;
  pageRows(ctx, idea).forEach((group, k) => {
    if (row >= end) return;
    if (k > 0) { separator(s, col, row, cols); row += 1; }
    row += drawRows(s, { col, row, cols, rows: Math.max(0, end - row) }, group);
  });
  s.hit({ col, row: whole.row, cols, rows: 1 }, () => keys.maker());
  // What comes of each stands in one column, past the longest answer.
  const ends = answers.map(([key, name, , run], k) => button(s, col, row + k, key, strings.get(`ui.inspiration.${name}`), run));
  const at = Math.max(...ends) + 2;
  answers.forEach(([, , after], k) => {
    if (after !== '') label(s, col + at, row + k, strings.get(`ui.inspiration.after.${after}`, { n: idea.holdFor }), { fg: s.theme.dim, width: cols - at, keys: false });
  });
}
