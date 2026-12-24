/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1567, mock-up code, NOT FOR MASTER: the panels of the monsters, drawn with the game's own widgets and `MOCK.data`'s hooks. */
import { creatureIcon, drawIcon } from '@ui/panels/building';
import { listIcons, rowMark } from '@ui/panels/gfx';
import { label, separator, table, wrapHang, button, bar } from '@ui/widgets';
import { registry } from './mock';

type Tone = 'key' | 'text' | 'dim' | 'alert' | 'bad' | 'value' | 'good';
export interface Line { t: string; fg?: Tone; in?: number; hang?: number; icon?: string; sep?: boolean; bar?: number }
const species = (id: string): number => registry.table('creatures').index(id);
const icon = (id: string) => creatureIcon(registry, species(id));

/** Lines down a panel, each wrapped; the row after the last. */
export function lines(s: any, col: number, row: number, width: number, all: readonly Line[]): number {
  for (const l of all) {
    if (l.sep === true) { separator(s, col, row, width, l.t); row += 1; continue; }
    if (l.bar !== undefined) { if (s.mode === 'graphics') { s.mark({ kind: 'bar', rect: { col, row, cols: width, rows: 1 }, value: l.bar, max: 120, tone: 'need' }); row += 1; } continue; }
    const at = l.in ?? 0;
    const pic = l.icon === undefined ? 0 : 2;
    if (l.icon !== undefined) { const i = icon(l.icon); if (i !== null) drawIcon(s, col + at, row, i); }
    for (const part of wrapHang(l.t, width - at - pic, l.hang ?? 0)) { label(s, col + at + pic, row, part, { fg: s.theme[l.fg ?? 'text'], width: width - at - pic, keys: false }); row += 1; }
  }
  return row;
}

// ---------- 1: the bestiary ----------

interface Beast { id: string; name: string; temper: string; line: string; seen: string }
const A = (id: string, temper: string, line: string, seen: string, name = id.replace(/_/g, ' ')): Beast => ({ id, name, temper, line, seen });
/** A hall in the hills in its fifth year. */
export const ANIMALS: Beast[] = [
  A('bear', 'aggressive', 'Comes for what is easy to kill.', 'Y1'),
  A('crag_eagle', 'aggressive', 'Stoops on what stands alone under the sky.', 'Y1'),
  A('badger', 'territorial', 'Leaves you alone until you walk on its sett.', 'Y2'),
  A('boar', 'territorial', 'Charges whoever comes too near.', 'Y1'),
  A('deer', 'timid', 'Runs from everything.', 'Y1'),
  A('fox', 'timid', 'Runs from everything. Fond of hens.', 'Y1'),
  A('magpie', 'timid', 'Takes small bright things to its nest. Fell the tree.', 'Y2'),
  A('marmot', 'timid', 'Whistles when something creeps on the slope.', 'Y1'),
  A('mountain_goat', 'neutral', 'Stands where nothing else can.', '-'),
  A('rabbit', 'timid', 'Where there is one there are more.', 'Y1'),
  A('raven', 'neutral', 'Gathers where a war party will come from, a day ahead.', '-'),
];
export const VERMIN: Beast[] = [A('rat', 'timid', 'Eats food left out of barrels. Where there is one there are more.', 'Y3')];
export const BELOW: Beast[] = [A('cave_crab', 'territorial', 'Pinches whoever steps on its bank.', 'Y4'), A('cave_crawler', 'aggressive', 'Its sting stops the legs.', 'Y4')];
export const GREAT: Beast[] = [
  A('hill_giant', '3 days', 'Eats the food and drink left outdoors.', '-'),
  A('iron_boar', '5 days', 'Roots up the fields under the open sky.', 'Y3'),
  A('hoard_drake', '3 days', 'Takes gold and gems left under the sky, and burns what is built there.', 'Y5'),
  A('dawn_troll', '3 nights', 'Breaks what is built outdoors, and stacks boulders at the gate.', '-'),
  A('black_hound', '3 nights', 'Wants one dwarf, named in the warning, and waits at the door.', '-'),
];
export const KNOWN = '12 of 14 known';

const ENTRY: Record<string, Line[]> = {
  magpie: [
    { t: 'magpie · timid', fg: 'value' },
    { t: 'Takes small bright things to its nest. Fell the tree.' },
    { t: 'First seen 4 Summer, Y2. Killed 2, caged 1.', fg: 'dim' },
    { t: 'Beside a wolf: tiny, does not bite, no armour, flees at a scratch.' },
    { t: 'Gives nothing.', fg: 'dim' },
  ],
  bear: [
    { t: 'bear · aggressive', fg: 'value' },
    { t: 'Comes for what is easy to kill.' },
    { t: 'First seen 9 Spring, Y1. Killed 3.', fg: 'dim' },
    { t: 'Beside a wolf: four times the size, hits twice as hard, some armour, flees sooner.' },
    { t: 'Gives 6 meat, 12 hide.' },
  ],
  hoard_drake: [
    { t: 'hoard drake · stays 3 days', fg: 'value' },
    { t: 'Takes gold and gems left under the sky, and burns what is built there.' },
    { t: 'Leaves if nobody fights it.', fg: 'good' },
    { t: 'Or lay 1,000☼ of gold in the open: it takes that and goes the same day. Or crossbows from under a roof.' },
    { t: 'Leaves, if killed: 4 drake scales, a drake\'s heart, what it carried.', fg: 'dim' },
    { t: 'Spring, Y5: left. It took 640☼ of silver and 3 goats.', fg: 'dim', hang: 2 },
  ],
};

const temperFg = (s: any, t: string): number => (t === 'aggressive' ? s.theme.bad : t === 'territorial' ? s.theme.alert : s.theme.text);

function tabs(s: any, rect: any): { col: number; width: number; row: number } {
  const col = rect.col + 1;
  const width = rect.cols - 2;
  label(s, col, rect.row, '[1] Tame (7)  [2] Wild (9)', { fg: s.theme.key, width });
  label(s, col, rect.row + 1, '[3] Bestiary', { fg: s.theme.value, width });
  label(s, col + 14, rect.row + 1, KNOWN, { fg: s.theme.dim, width });
  return { col, width, row: rect.row + 2 };
}

/** A: one line a species, and the chosen one's entry under the list. */
export const bestiaryLines = (chosen: string) => (s: any, rect: any): void => {
  const { col, width, row: top } = tabs(s, rect);
  let row = top;
  const part = (title: string, head: readonly string[], rows: readonly Beast[], great = false): void => {
    label(s, col, row, `${title.padEnd(16)}${(head[0] ?? '').padEnd(12)}${head[1] ?? ''}`, { fg: s.theme.key, width, keys: false }); row += 1;
    for (const b of rows) {
      const cells = { col, row, cols: width, rows: 1 };
      const seen = b.seen !== '-';
      label(s, col + 2, row, b.name, { fg: seen ? s.theme.text : s.theme.dim, width: 14, keys: false });
      label(s, col + 16, row, b.temper, { fg: great ? s.theme.text : seen ? temperFg(s, b.temper) : s.theme.dim, width: 12, keys: false });
      label(s, col + 28, row, seen ? b.seen : '—', { fg: seen ? s.theme.text : s.theme.dim, width: width - 28, keys: false });
      if (b.id === chosen) { s.invert(cells); rowMark(s, cells, true); }
      const i = icon(b.id);
      if (i !== null && (b.id !== chosen || s.mode === 'graphics')) drawIcon(s, col, row, i);
      else if (i !== null) label(s, col, row, i.glyph, { fg: s.theme.black, bg: s.theme.text, keys: false });
      row += 1;
    }
  };
  part('Animals', ['Temper', 'Seen'], [...ANIMALS, ...VERMIN]);
  part('Below', [], BELOW);
  part('Great beasts', ['Stays', 'Came'], GREAT, true);
  separator(s, col, row, width); row += 1;
  row = lines(s, col, row, width, ENTRY[chosen] as Line[]);
  separator(s, col, row, width); row += 1;
  label(s, col, row, '[Enter] go to it', { width });
};

/** B: every species with its line under it; the list scrolls. */
export function bestiaryTwo(s: any, rect: any): void {
  const { col, width, row: top } = tabs(s, rect);
  let row = top;
  const end = rect.row + rect.rows - 1;
  const part = (title: string, rows: readonly Beast[]): void => {
    if (row >= end) return;
    separator(s, col, row, width - 1, title); row += 1;
    for (const b of rows) {
      const own = wrapHang(b.line, width - 4, 0);
      if (row + own.length >= end) { row = end; return; }
      const i = icon(b.id);
      if (i !== null) drawIcon(s, col, row, i);
      label(s, col + 2, row, b.name, { width: 16, keys: false, fg: b.seen === '-' ? s.theme.dim : s.theme.value });
      label(s, col + 18, row, b.temper, { fg: b.seen === '-' ? s.theme.dim : temperFg(s, b.temper), width: 12, keys: false });
      row += 1;
      for (const p of own) { label(s, col + 2, row, p, { fg: b.seen === '-' ? s.theme.dim : s.theme.text, width: width - 3, keys: false }); row += 1; }
    }
  };
  part('Animals of this region', [...ANIMALS, ...VERMIN]);
  part('Below', BELOW);
  part('Great beasts', GREAT);
}

/** C: a screen of its own, the list at the left and the entry at the right with its picture large. */
export class BestiaryScreen {
  readonly id = 'labor_manager' as const;
  constructor(readonly chosen: string) {}
  key(): boolean { return true; }
  draw(s: any): void {
    const t = s.theme;
    label(s, 1, 0, `Bestiary of the hills   ${KNOWN}`, { fg: t.key, keys: false });
    separator(s, 0, 1, s.cols);
    let row = 2;
    const rowOf = (b: Beast): void => {
      const cells = { col: 3, row, cols: 52, rows: 1 };
      label(s, 3, row, `${b.name.padEnd(18)}${b.temper.padEnd(14)}${b.seen === '-' ? 'not seen yet' : `seen ${b.seen}`}`, { fg: b.seen === '-' ? t.dim : t.text, width: 52, keys: false });
      if (b.id === this.chosen) { s.invert(cells); rowMark(s, cells, true); }
      const i = icon(b.id);
      if (i !== null) drawIcon(s, 1, row, i);
      row += 1;
    };
    for (const [title, rows] of [['Animals of this region', [...ANIMALS, ...VERMIN]], ['Below', BELOW], ['Great beasts', GREAT]] as const) {
      label(s, 1, row, title, { fg: t.key, keys: false }); row += 1;
      rows.forEach(rowOf);
      row += 1;
    }
    const x = 60;
    const i = icon(this.chosen);
    if (i !== null) drawIcon(s, x, 3, i, 14, 10);
    lines(s, x + (s.mode === 'graphics' ? 17 : 3), 3, 50, ENTRY[this.chosen] as Line[]);
    separator(s, 0, s.rows - 3, s.cols);
    let c = 1;
    c += button(s, c, s.rows - 2, 'Enter', 'go to it', () => {}) + 2;
    button(s, c, s.rows - 2, 'Esc', 'back', () => {});
  }
}

// ---------- 2: the region panel ----------

export interface Region { peril: number; goblins: string; dangerous: string; also: string; herds: string; beasts: { id: string; line: string }[] }
const name = (id: string): string => id.replace(/_/g, ' ');
const L = 20;
/** A: the design's lines where the rows are today. B: a block of its own, who comes. C: a row a beast, with its picture. */
export const region = (opt: 'a' | 'b' | 'c', r: Region) => (now: any[], width: number): any[] => {
  const text = (t: string): string => ('text' in Object(t) ? (t as any).text : '');
  const out: any[] = [];
  const quiet = r.peril === 0;
  const quietLine = 'A quiet region. No raid, ambush, siege or great beast comes here, however rich the hall. A thief may.';
  const hang = (t: string, n: number, fg = 'text'): void => { for (const x of wrapHang(t, width, n)) out.push({ text: x, fg }); };
  const beasts = r.beasts.map((b) => name(b.id)).join(', ');
  const wild = (): void => {
    hang(`Wildlife dangerous: ${r.dangerous}; also ${r.also}${r.herds === '' ? '' : `; passing: ${r.herds}`}`, 9);
    hang('Below    not known', 9);
  };
  let skip = false;
  for (const l of now) {
    const t: string = text(l).replace(/Gloam/g, 'Goblins');
    if (skip && t.startsWith(' ')) continue;
    skip = false;
    if (t.startsWith('Wildlife')) { if (opt === 'a') wild(); skip = true; continue; }
    if (opt !== 'a' && /^(Mountainhome|Goblins|Hillfolk|Wildwood) /.test(t)) continue;
    if (t.startsWith('Peril counts')) {
      if (opt !== 'a') { hang(quiet ? 'A quiet region: none of its dangers comes in arms.' : 'How many raiders come, how soon, and which great beasts.', 0, 'dim'); continue; }
      if (quiet) hang(quietLine, 2);
      else { hang(`Goblins: ${r.goblins}`, 2); hang(`Great beasts: ${beasts}.`, 2); }
      hang('Wild beasts live everywhere.', 2, 'dim');
      continue;
    }
    out.push('text' in l ? { ...l, text: t } : l);
  }
  if (opt === 'a') return out;
  while (out.length > 0 && out[out.length - 1].text === '') out.pop();
  const row = (k: string, v: string, fg = 'text'): void => hang(`${k.padEnd(L)}${v}`, L, fg);
  out.push({ text: '', fg: 'text' }, { text: 'Who comes here', fg: 'key' });
  if (quiet) hang(quietLine, 0);
  else row('Goblins', r.goblins);
  if (!quiet && opt === 'b') row('Great beasts', beasts);
  if (!quiet && opt === 'c') { out.push({ text: 'Great beasts', fg: 'text' }); for (const b of r.beasts) wrapHang(`${name(b.id).padEnd(L - 2)}${b.line}`, width - 2, L - 2).forEach((x, k) => out.push({ text: `  ${x}`, fg: 'text', ...(k === 0 ? { icon: b.id } : {}) })); }
  row('Dangerous animals', r.dangerous);
  row('Other animals', r.also);
  if (r.herds !== '') row('Passing herds', r.herds);
  row('Below', 'not known');
  out.push({ text: '', fg: 'text' }, { text: 'Neighbours', fg: 'key' });
  for (const l of now) { const t = text(l).replace(/Gloam/g, 'Goblins'); const m = /^(Mountainhome|Goblins|Hillfolk|Wildwood):? (.*)$/.exec(t); if (m !== null && m[1] !== 'Goblins') row(m[1] as string, m[2] as string); }
  return out;
};

// ---------- 3: the Threats panel ----------

const HEAD = (peril: number, renown: string, n: number, note: string): Line[] => [{ t: `Peril ${peril}`, fg: 'value' }, { t: renown, fg: 'value' }, { t: '', bar: n }, ...(note === '' ? [] : [{ t: note, fg: 'dim' as const }])];
const SCHEDULE: Line[] = [
  { t: 'Raids from Spring, Y2' }, { t: 'Sieges from Autumn, Y4' },
  { t: 'Breakers: picklocks from Autumn, Y3; rams and sappers from Spring, Y4; powder crews from Autumn, Y5.', hang: 2 },
  { t: 'Ambushes from Autumn, Y2' }, { t: 'Bandits from Autumn, Y1' }, { t: 'Thieves from Autumn, Y1' },
];
const CAVERNS: Line[] = [{ t: 'Caverns', sep: true }, { t: '1: sealed', fg: 'dim' }, { t: '2: sealed', fg: 'dim' }, { t: '3: sealed', fg: 'dim' }];
const RENOWN = 'Renown 62: goods 41, trade 7, people 14';
const NOTE = 'Wealth and population draw attention: at renown 120, the goblins come as at peril 4.';
const NAMES = 'hill giant, iron boar, hoard drake, dawn troll, black hound';
const COMING_A: Line[] = [{ t: 'Coming in 3 days: a hoard drake, from the south. It takes gold and gems left under the sky, and burns what is built there. It leaves in 3 days if nobody fights it.', fg: 'alert', hang: 2 }];
const COMING_B: Line[] = [
  { t: 'Coming in 3 days: a hoard drake, from the south.', fg: 'alert', hang: 2 },
  { t: 'It takes gold and gems left under the sky, and burns what is built there.', in: 2 },
  { t: 'It leaves in 3 days if nobody fights it.', in: 2, fg: 'good' },
];
const NONE: Line = { t: 'Active: none' };

export const THREATS: Record<string, Line[]> = {
  'a-coming': [...HEAD(2, RENOWN, 62, NOTE), { t: `Great beasts: rich enough to draw one, about once in 4 years. This region sends: ${NAMES}.`, hang: 2 }, NONE, ...COMING_A, ...SCHEDULE, ...CAVERNS],
  'b-coming': [...HEAD(2, RENOWN, 62, NOTE), NONE, ...COMING_B, ...SCHEDULE, { t: 'Great beasts: about 1 in 4 years', hang: 2 }, { t: NAMES, in: 2, fg: 'dim' }, ...CAVERNS],
  'c-coming': [...HEAD(2, RENOWN, 62, NOTE), NONE, { t: 'Coming in 3 days: a hoard drake, from the south.', fg: 'alert', hang: 2 }, ...SCHEDULE, { t: 'Great beasts', sep: true }, { t: 'About 1 in 4 years.' },
    { t: 'hill giant    food, drink', icon: 'hill_giant' }, { t: 'iron boar     crops', icon: 'iron_boar' }, { t: 'hoard drake   gold, gems', icon: 'hoard_drake', fg: 'alert' }, { t: 'dawn troll    what is built', icon: 'dawn_troll' }, { t: 'black hound   one dwarf', icon: 'black_hound' }, ...CAVERNS],
  'b-here': [...HEAD(2, RENOWN, 62, NOTE), { t: 'Active: hoard drake, perched', fg: 'bad' }, { t: 'It leaves in 2 days if nobody fights it.', in: 2, fg: 'good' }, ...SCHEDULE, { t: 'Great beasts: about 1 in 4 years', hang: 2 }, { t: NAMES, in: 2, fg: 'dim' }, ...CAVERNS],
  'b-hound': [...HEAD(2, RENOWN, 62, NOTE), { t: 'Active: black hound, somewhere in the dark', fg: 'bad', hang: 2 }, { t: 'It wants Ketil Ironvein. It leaves after 2 more nights.', in: 2 }, ...SCHEDULE, { t: 'Great beasts: about 1 in 4 years', hang: 2 }, { t: NAMES, in: 2, fg: 'dim' }, ...CAVERNS],
  'b-poor': [...HEAD(2, 'Renown 18: goods 10, trade 2, people 6', 18, NOTE), NONE, ...SCHEDULE, { t: 'Great beasts: this hall is too poor to draw one. Renown 30 draws them.', hang: 2 }, ...CAVERNS],
  'b-quiet': [...HEAD(0, 'Renown 71: goods 48, trade 9, people 14', 71, ''), { t: 'A quiet region: no armed party comes here, whatever the hall is worth.' }, NONE, { t: 'Thieves: one, now and then.' }, { t: 'Great beasts: none come to a quiet region.', hang: 2 }, ...CAVERNS],
  'a-quiet': [...HEAD(0, 'Renown 71: goods 48, trade 9, people 14', 71, ''), NONE, { t: 'Raids: never', fg: 'dim' }, { t: 'Sieges: never', fg: 'dim' }, { t: 'Ambushes: never', fg: 'dim' }, { t: 'Bandits: never', fg: 'dim' }, { t: 'Thieves from Autumn, Y1' }, { t: 'Great beasts: never', fg: 'dim' }, ...CAVERNS],
};
export const threats = (k: string) => ({ all: (s: any, col: number, row: number, width: number) => lines(s, col, row, width, THREATS[k] as Line[]) });
void bar; void table; void listIcons;
