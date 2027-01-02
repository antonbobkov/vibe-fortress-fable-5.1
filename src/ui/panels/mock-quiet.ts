/** SCRATCH, for pictures only (t-quiet-days-mockups-code): the pages of the design page "Quiet days". Nothing here is played. */
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '../surface';
import { button, label, separator } from '../widgets';
import { drawRows, type IdeaRow } from './units-ideas';

export const MOCK = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['QUIET_MOCK'] ?? '';

export const MOCK_SEATS = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['QUIET_SEATS'] ?? '[]';

type Choice = readonly [key: string, name: string, rows: readonly IdeaRow[]];
interface Page { readonly head: readonly IdeaRow[]; readonly choices: readonly Choice[]; readonly foot: readonly (readonly [string, string, string])[] }
const dim = (text: string, indent = 2): IdeaRow => ({ text, tone: 'dim', indent });
const text = (words: string, indent = 2): IdeaRow => ({ text: words, tone: 'text', indent });
const good = (words: string, indent = 2): IdeaRow => ({ text: words, tone: 'good', indent });
const bad = (words: string, indent = 2): IdeaRow => ({ text: words, tone: 'bad', indent });

const PAGES: Readonly<Record<string, Page>> = {
  winter: {
    head: [
      { text: 'Until spring', tone: 'key' },
      { text: '14 days. Nothing grows, and no caravan comes.', tone: 'dim' },
      { text: '4 of 18 dwarves have little to do. Choose one thing for them, or none.', tone: 'text' },
    ],
    choices: [
      ['1', 'Learn masonry', [
        text('Ragnvald Runeward (Masonry 6) teaches Varin Forgebeard, Einar Bronzehelm and Astrid Embercloak.'),
        good('By spring: Masonry 3 for each.'),
        bad('He makes nothing else until then. Uses 24 stone.'),
        dim('[t] another trade'),
      ]],
      ['2', 'Train with weapons', [
        text('Dain Marblebrow (Spear 7) drills all four.'),
        good('By spring: Spear 3 for Astrid, one level more for the others.'),
        bad('They eat and drink half as much again. Some get hurt.'),
      ]],
      ['3', 'Carve the hearth hall', [
        text('All four smooth it and carve this year\'s events into it.'),
        good('By spring: 30 carved tiles and a better room.'),
        bad('Nobody can sit there by day until then.'),
      ]],
    ],
    foot: [['x', 'None of these', 'costs nothing'], ['Esc', 'Back', '']],
  },
  lesson: {
    head: [
      { text: 'Until spring: masonry', tone: 'key' },
      { text: 'Day 5 of 14.', tone: 'dim' },
      { text: 'Ragnvald Runeward teaches three dwarves in the hearth hall.', tone: 'text' },
    ],
    choices: [
      ['', '', [
        { text: 'Varin Forgebeard', tone: 'text', right: 'Masonry 1', rightTone: 'good' },
        { text: 'Astrid Embercloak', tone: 'text', right: 'Masonry 1', rightTone: 'good' },
        { text: 'Einar Bronzehelm', tone: 'text', right: 'Masonry 0', rightTone: 'dim' },
        { text: 'Einar hauled goods for 2 days.', tone: 'dim', indent: 2 },
      ]],
      ['', '', [
        { text: 'Waiting for the mason:', tone: 'text', right: '3 orders', rightTone: 'bad' },
        { text: '2 doors, 1 coffin, 10 stone blocks', tone: 'dim', indent: 2 },
        { text: 'Work and alarms come first. Lessons go on after them.', tone: 'dim' },
      ]],
    ],
    foot: [['x', 'Stop the lessons', ''], ['Esc', 'Back', '']],
  },
  wish: {
    head: [
      { text: 'The Thane\'s next wish', tone: 'key' },
      { text: '12 days left in summer.', tone: 'dim' },
      { text: 'The last wish was met early. Rolf Ambershield has two more. Choose one, or neither.', tone: 'text' },
    ],
    choices: [
      ['1', 'Make the hearth hall Royal', [
        text('GAP'),
        good('Met: everyone is glad until winter.'),
        bad('Missed: everyone minds.'),
      ]],
      ['2', 'Smooth the Thane\'s bedroom', [
        text('24 tiles of its floor and walls are rough.'),
        good('Met: everyone is glad for three days.'),
        dim('Missed: only the Thane minds.'),
      ]],
    ],
    foot: [['x', 'Neither', 'costs nothing'], ['Esc', 'Back', '']],
  },
};

export function drawMockPage(s: Surface, whole: Rect, gap: string): void {
  const page = PAGES[MOCK];
  if (page === undefined) return;
  const col = whole.col + 1;
  const cols = whole.cols - 2;
  let row = whole.row;
  const rows = (list: readonly IdeaRow[]): void => { row += drawRows(s, { col, row, cols, rows: whole.row + whole.rows - row }, list.map((r) => (r.text === 'GAP' ? { ...r, text: gap } : r))); };
  rows(page.head);
  for (const [key, name, body] of page.choices) {
    separator(s, col, row, cols); row += 1;
    if (key !== '') { button(s, col, row, key, name, () => undefined); row += 1; }
    rows(body);
  }
  separator(s, col, row, cols); row += 1;
  for (const [key, name, note] of page.foot) {
    const end = button(s, col, row, key, name, () => undefined);
    if (note !== '') label(s, col + end + 2, row, note, { fg: s.theme.dim, width: cols - end - 2, keys: false });
    row += 1;
  }
}
