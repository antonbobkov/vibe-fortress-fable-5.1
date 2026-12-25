/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** The great work's pages, mock-up code, NOT FOR MASTER: drawn with the game's own widgets. */
import { drawRows, type IdeaRow } from '@ui/panels/units-ideas';
import { button, label, separator } from '@ui/widgets';

const rows = (s: any, col: number, row: number, cols: number, list: readonly IdeaRow[]): number => row + drawRows(s, { col, row, cols, rows: 200 }, list);
const pic = (s: any, sprite: string, col: number, row: number, cols: number, r: number, faded = false): void => s.mark({ kind: 'icon', rect: { col, row, cols, rows: r }, sprite, ...(faded ? { faded } : {}) });
const bar = (s: any, col: number, row: number, cols: number, value: number, tone = 'value'): void => s.mark({ kind: 'bar', rect: { col, row, cols, rows: 1 }, value, max: 100, tone });
const rule = (s: any, col: number, row: number, cols: number, t?: string): number => { separator(s, col, row, cols, t); return row + 1; };

/** The four stages in a row, those to come faded, the word under each. */
function strip(s: any, col: number, row: number, cols: number, high: number, now: number): number {
  const w = Math.floor(cols / 4);
  ['Footing', 'Plinth', 'Body', 'Crown'].forEach((word, k) => {
    pic(s, `icon:work/colossus_${k + 1}`, col + k * w, row, w - 1, high, k + 1 > now);
    label(s, col + k * w + Math.max(0, Math.floor((w - 1 - word.length) / 2)), row + high, word, { fg: k + 1 < now ? s.theme.good : k + 1 === now ? s.theme.value : s.theme.dim, keys: false });
  });
  return row + high + 1;
}

const NEEDS: IdeaRow[] = [
  { text: 'It still wants:', tone: 'text', right: '1 missing', rightTone: 'bad' },
  { text: '√ 96 stone blocks', tone: 'text', right: 'have 104', rightTone: 'good' },
  { text: 'x 10 gold bars', tone: 'bad', right: 'have 4, 6 short', rightTone: 'bad' },
  { text: 'Ask for it at the depot, or melt gold', tone: 'dim', indent: 2 },
];

/** A: the page in the Units panel's place, as the feast's. */
export function page(s: any, rect: any): void {
  const col = rect.col + 1, cols = rect.cols - 2;
  let row = rows(s, col, rect.row, cols, [
    { text: 'The King at the Gate', tone: 'gold' },
    { text: 'Begun 8 Winter, Year 3, by Dain Pinehammer, Thane.', tone: 'dim' },
  ]);
  row = strip(s, col, row + 1, cols, 9, 3) + 1;
  label(s, col, row, 'The body', { fg: s.theme.value, keys: false }); label(s, col + cols - 14, row, '74 of 170 days', { fg: s.theme.text, keys: false }); row += 1;
  bar(s, col, row, cols, 44); row += 1;
  row = rule(s, col, row, cols);
  row = rows(s, col, row, cols, NEEDS);
  row = rule(s, col, row, cols);
  label(s, col, row, 'Idle hands, at most', { keys: false });
  button(s, col + cols - 12, row, '-', '', () => {}); label(s, col + cols - 7, row, '8', { fg: s.theme.value, keys: false }); button(s, col + cols - 5, row, '+', '', () => {}); row += 1;
  row = rows(s, col, row, cols, [
    { text: 'At it now: 6. They leave it for any other job, at an alarm, and while food is under 3 days.', tone: 'dim' },
    { text: 'At this pace it stands in Winter, Year 4.', tone: 'text' },
  ]);
  row = rule(s, col, row, cols, 'When it stands');
  row = rows(s, col, row, cols, [
    { text: 'Goblins who see it come with less heart. Shut out, they beat on it first, and it does not break.', tone: 'good' },
    { text: 'Renown +10: 113 now. At 120 the goblins come as at peril 4.', tone: 'bad' },
  ]);
  row = rule(s, col, row, cols);
  let c = col; c += button(s, c, row, 'v', 'go to it', () => {}) + 2; button(s, c, row, 'p', 'rest it', () => {}); row += 1;
  c = col; c += button(s, c, row, 'x', 'give it up', () => {}) + 2; button(s, c, row, 'Esc', 'back', () => {});
}

/** The Thane asks: three that fit this hall. */
export function offer(s: any, rect: any): void {
  const col = rect.col + 1, cols = rect.cols - 2;
  let row = rows(s, col, rect.row, cols, [
    { text: 'A great work?', tone: 'key' },
    { text: 'Dain Pinehammer, Thane: "Sixteen of you stand about. What shall we be known for?"', tone: 'text' },
  ]);
  const one = (key: string, name: string, sprite: string, list: IdeaRow[]): void => {
    row = rule(s, col, row, cols);
    const top = row;
    pic(s, sprite, col - 1, top, 9, 8);
    button(s, col + 8, row, key, name, () => {}); row += 1;
    row = Math.max(rows(s, col + 8, row, cols - 8, list), top + 8);
  };
  one('1', 'The King at the Gate', 'icon:work/colossus_4', [{ text: 'Goblins lose heart.', tone: 'good' }, { text: '240 blocks, 10 gold', tone: 'text' }, { text: '420 days of work, outdoors', tone: 'dim' }]);
  one('2', 'The Deep Bell', 'building:great_bell', [{ text: 'One call moves the whole hall.', tone: 'good' }, { text: '60 bronze: have 33', tone: 'text' }, { text: '100 days, and one pour', tone: 'dim' }]);
  one('3', 'The Great Hall', 'building:hearth', [{ text: 'One hearth for all, and the deeds on its walls.', tone: 'good' }, { text: '178 tiles to dig', tone: 'text' }, { text: '400 days', tone: 'dim' }]);
  row = rule(s, col, row, cols);
  button(s, col, row, 'x', 'Not this year', () => {});
}

/** B: a screen of its own. */
export class WorkScreen {
  readonly id = 'labor_manager' as const;
  key(): boolean { return true; }
  draw(s: any): void {
    const t = s.theme;
    label(s, 1, 0, 'The King at the Gate', { fg: t.key, keys: false });
    label(s, 24, 0, 'Begun 8 Winter, Year 3, by Dain Pinehammer, Thane', { fg: t.dim, keys: false });
    separator(s, 0, 1, s.cols);
    const wide = Math.min(76, Math.floor(s.cols * 0.6));
    const high = Math.min(26, s.rows - 16);
    let row = strip(s, 2, 3, wide, high, 3) + 1;
    label(s, 2, row, 'The body', { fg: t.value, keys: false }); label(s, wide - 14, row, '74 of 170 days', { keys: false }); row += 1;
    bar(s, 2, row, wide - 2, 44);
    const x = wide + 4; const cols = s.cols - x - 2;
    row = rows(s, x, 3, cols, NEEDS);
    row = rule(s, x, row + 1, cols, 'Hands');
    row = rows(s, x, row, cols, [{ text: 'Idle hands at it: 6 of at most 8.', tone: 'text' }, { text: 'At this pace it stands in Winter, Year 4.', tone: 'text' }]);
    row = rule(s, x, row + 1, cols, 'What has happened');
    row = rows(s, x, row, cols, [
      { text: '8 Winter   Dain Pinehammer laid the first stone.', tone: 'dim', hang: 11 },
      { text: '1 Spring   Raiders pulled the scaffold down. Nine days lost.', tone: 'bad', hang: 11 },
      { text: '20 Spring  The plinth is finished.', tone: 'dim', hang: 11 },
    ]);
    row = rule(s, x, row + 1, cols, 'When it stands');
    rows(s, x, row, cols, [{ text: 'Goblins who see it come with less heart. Shut out, they beat on it first.', tone: 'good' }, { text: 'Renown +10: 113 now. At 120 the goblins come as at peril 4.', tone: 'bad' }]);
    separator(s, 0, s.rows - 3, s.cols);
    let c = 1; for (const [k, w] of [['v', 'go to it'], ['p', 'rest it'], ['x', 'give it up'], ['Esc', 'back']] as const) c += button(s, c, s.rows - 2, k, w, () => {}) + 2;
  }
}
export const LINE = 'The King at the Gate [g]: the body, 44%. Six at it. Short of 6 gold bars.';
