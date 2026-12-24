/** T-1518, mock-up code, NOT FOR MASTER: the artifact's section of the item view, and the offer and the list of inspirations. */
import { ARTIFACT_GOLD, MOCK, type MockArt } from '@render/mock-looks';
import type { Rgb } from '@render/palette';
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '../surface';
import { button, label, separator, wrapHang } from '../widgets';

export interface MRow { readonly text?: string; readonly fg?: Rgb; readonly indent?: number; readonly hang?: number; readonly right?: string; readonly rightFg?: Rgb; readonly rule?: true; readonly keys?: true }

const CYAN = 0x55ffff;
const DIM = 0x9a9a9a;
const RED = 0xff6060;
const WHITE = 0xffffff;
const GREEN = 0x55ff55;
const KEY = 0xffff55;

export function drawRows(s: Surface, rect: Rect, rows: readonly MRow[]): number {
  let row = rect.row;
  const end = rect.row + rect.rows;
  for (const r of rows) {
    if (row >= end) break;
    if (r.rule === true) { separator(s, rect.col, row, rect.cols); row += 1; continue; }
    const pad = r.indent ?? 0;
    const room = rect.cols - pad - (r.right === undefined ? 0 : r.right.length + 1);
    const parts = r.text === undefined || r.text === '' ? [''] : wrapHang(r.text, room, r.hang ?? 0);
    parts.forEach((p, k) => {
      if (row >= end) return;
      label(s, rect.col + pad, row, p, { fg: r.fg ?? WHITE, width: room, ...(r.keys === true ? {} : { keys: false as const }) });
      if (k === 0 && r.right !== undefined) label(s, rect.col + rect.cols - r.right.length, row, r.right, { fg: r.rightFg ?? DIM, width: r.right.length, ...(r.right.startsWith('[') ? {} : { keys: false as const }) });
      row += 1;
    });
  }
  return row - rect.row;
}

export function strengthText(a: MockArt): string {
  const sum = a.traits.reduce((n, x) => n + x.points, 0);
  const q = a.quirk;
  return `Strength ${sum + (q?.points ?? 0)}: traits ${sum}${q === undefined ? '' : `, ${q.name} ${q.points}`}`;
}

/** "Strength" with its sum at the right, over the points that make it. */
function strengthRow(a: MockArt): MRow {
  return { text: 'Strength', fg: ARTIFACT_GOLD, right: String([...a.traits, ...(a.quirk === undefined ? [] : [a.quirk])].reduce((n, x) => n + x.points, 0)), rightFg: ARTIFACT_GOLD };
}

/** The traits and the quirk: a name line with its points, its sentence under it; or the sentence first with the name dim after it. */
export function traitRows(a: MockArt, how: 'names' | 'sentences' = 'names'): MRow[] {
  const all = [...a.traits.map((x) => ({ ...x, bad: false })), ...(a.quirk === undefined ? [] : [{ ...a.quirk, bad: true }])];
  if (how === 'sentences') return all.map((x) => ({ text: `${x.bad ? '-' : '+'} ${x.line} (${x.name} ${x.points})`, hang: 2, fg: x.bad ? RED : WHITE }));
  return all.flatMap((x): MRow[] => [{ text: x.name, fg: x.bad ? RED : CYAN, right: String(x.points), rightFg: x.bad ? RED : CYAN }, { text: x.line, indent: 2 }]);
}

export function artifactRows(a: MockArt, opt: string, summary: string): MRow[] {
  const bearers = a.bearers ?? [];
  const borne: MRow[] = [
    { text: a.bearer === undefined ? 'Borne by nobody' : `Borne by ${a.bearer}`, right: a.bearer === undefined ? '[b] assign' : '[b] change', rightFg: WHITE },
    ...(a.quirk === undefined ? [] : [{ text: 'Borne only by order: it has a quirk.', fg: DIM, indent: 2 }]),
  ];
  const past: MRow[] = [
    { text: a.from, fg: WHITE },
    { text: `Kills ${a.kills ?? 0} · bearers ${bearers.length + (a.bearer === undefined ? 0 : 1)}` },
    ...(bearers.length === 0 ? [] : [{ text: `Before: ${bearers.join(', ')}`, hang: 2, fg: DIM }]),
  ];
  if (opt === 'A') return [{ rule: true }, { text: strengthText(a) }, ...traitRows(a), ...(a.stone === undefined ? [] : [{ text: a.stone, hang: 2 }]), ...borne, ...past];
  return [{ text: summary }, strengthRow(a), ...traitRows(a, opt === 'C' ? 'sentences' : 'names'), ...(a.stone === undefined ? [] : [{ text: a.stone, hang: 2 }]), { rule: true }, ...borne, { rule: true }, ...past];
}

export interface MockNeed { readonly name: string; readonly need: number; readonly have: number }
export interface MockOffer {
  readonly dwarf: string; readonly skill: string; readonly art: MockArt; readonly needs: readonly MockNeed[]; readonly bench?: string;
  readonly quality: string; readonly worth: string; readonly answer: string; readonly held: string;
}
export interface MockListRow { readonly art: string; readonly item: string; readonly dwarf: string; readonly state: 'offered' | 'held' | 'working'; readonly needs: readonly MockNeed[]; readonly left: string }

/** What it takes, with what the fortress has. */
export function needRows(needs: readonly MockNeed[], how: string): MRow[] {
  if (how === 'plain') return needs.map((n) => ({ text: `${n.need} ${n.name}`, indent: 2, right: `have ${n.have}`, rightFg: n.have < n.need ? RED : WHITE }));
  return needs.map((n) => { const ok = n.have >= n.need; return { text: `${ok ? '√' : 'x'} ${n.need} ${n.name}`, fg: ok ? WHITE : RED, hang: 2, right: ok ? `have ${n.have}` : `have ${n.have}, ${n.need - n.have} short`, rightFg: ok ? GREEN : RED }; });
}

export function offerRows(o: MockOffer, how: string): MRow[] {
  const missing = o.needs.filter((n) => n.have < n.need).length + (o.bench === undefined ? 0 : 1);
  return [
    { text: `${o.dwarf} is inspired`, fg: KEY },
    { text: o.skill, fg: DIM },
    { text: '' },
    { text: `${o.art.name}, ${/^[aeiou]/.test(o.art.item) ? 'an' : 'a'} ${o.art.item}`, fg: ARTIFACT_GOLD },
    { text: o.quality },
    { text: `Worth ${o.worth}` },
    strengthRow(o.art),
    ...traitRows(o.art),
    { rule: true },
    { text: 'It takes', right: missing === 0 ? 'all here' : `${missing} missing`, rightFg: missing === 0 ? GREEN : RED },
    ...needRows(o.needs, how),
    ...(o.bench === undefined ? [] : [{ text: `x ${o.bench}`, fg: RED, hang: 2 }]),
    { rule: true },
  ];
}

export function answers(s: Surface, col: number, row: number, o: MockOffer, width: number): number {
  let n = drawRows(s, { col, row, cols: width, rows: 9 }, [{ text: `Answer within ${o.answer}.` }]);
  const line = (key: string, name: string, what: string, focused: boolean): void => {
    const w = button(s, col, row + n, key, name, () => undefined, { focused });
    label(s, col + w + 1, row + n, what, { fg: DIM, width: width - w - 1, keys: false });
    n += 1;
  };
  line('y', 'Yes', `held for ${o.held}`, true);
  line('n', 'Not now', 'she asks once more', false);
  line('x', 'No', 'it is gone', false);
  return n;
}

/** The side panel's page of one offer. */
export function drawOfferPage(s: Surface, rect: Rect, o: MockOffer, how: string): void {
  const n = drawRows(s, { col: rect.col + 1, row: rect.row, cols: rect.cols - 2, rows: rect.rows - 5 }, offerRows(o, how));
  answers(s, rect.col + 1, rect.row + n, o, rect.cols - 2);
}

/** The same in a box in the middle of the screen. */
export function drawOfferBox(s: Surface, o: MockOffer): void {
  const width = 60;
  const rows = offerRows(o, 'check');
  let tall = 0;
  for (const r of rows) tall += r.text === undefined || r.text === '' ? 1 : wrapHang(r.text, width - 4 - (r.indent ?? 0) - (r.right === undefined ? 0 : r.right.length + 1), r.hang ?? 0).length;
  const box = { col: Math.floor((s.cols - width) / 2), row: Math.floor((s.rows - tall - 7) / 2), cols: width, rows: tall + 7 };
  s.fill(box, s.theme.panelBg);
  s.mark({ kind: 'panel', rect: box });
  const n = drawRows(s, { col: box.col + 2, row: box.row + 1, cols: width - 4, rows: tall }, rows);
  answers(s, box.col + 2, box.row + 1 + n, o, width - 4);
}

/** The Inspirations list: a page of the Units panel, or a section under the dwarves. */
export function listRows(list: readonly MockListRow[], resting: string, how: string): MRow[] {
  const out: MRow[] = [];
  for (const l of list) {
    const miss = l.needs.filter((n) => n.have < n.need);
    out.push({ text: `${l.art}, ${l.item}`, fg: ARTIFACT_GOLD });
    out.push({ text: l.dwarf, indent: 2, right: l.state === 'offered' ? 'your answer?' : l.state === 'held' ? 'held' : 'at work', rightFg: l.state === 'offered' ? 0xc79bff : DIM });
    if (how === 'short') out.push({ text: miss.length === 0 ? 'has all it takes' : `needs ${miss.map((n) => `${n.need - n.have} ${n.name}`).join(', ')}`, indent: 2, hang: 2, fg: miss.length === 0 ? GREEN : RED, right: l.left });
    else {
      for (const n of l.needs) out.push({ text: `${n.have >= n.need ? '√' : 'x'} ${n.name}`, indent: 2, fg: n.have >= n.need ? WHITE : RED, right: `${Math.min(n.have, n.need)} of ${n.need}`, rightFg: n.have >= n.need ? GREEN : RED });
      out.push({ text: l.left, indent: 2, fg: DIM });
    }
  }
  if (resting !== '') out.push({ text: resting, fg: DIM });
  return out;
}

export function mockOffer(): MockOffer | null { return (MOCK.data['offer'] as MockOffer | undefined) ?? null; }

export interface MockStock { readonly name: string; readonly item: string; readonly line: string; readonly short?: string; readonly strength: number; readonly tone?: 'borne' | 'gloam' | 'gone' }

/** Stocks > Artifacts: the ones held with their place or bearer, then the ones away. */
export function stockRows(held: readonly MockStock[], away: readonly MockStock[], how: string): MRow[] {
  if (how === 'C') return [...held.map((a) => ({ text: a.name, fg: ARTIFACT_GOLD, right: a.short ?? a.line })), { rule: true }, ...away.map((a) => ({ text: a.name, fg: DIM, right: a.short ?? a.line, rightFg: a.tone === 'gloam' ? RED : DIM }))] as MRow[];
  const two = (a: MockStock, gone: boolean): MRow[] => [
    { text: `${a.name}, ${a.item}`, fg: gone ? DIM : ARTIFACT_GOLD, right: String(a.strength), rightFg: gone ? DIM : ARTIFACT_GOLD },
    { text: a.line, indent: 2, fg: a.tone === 'gloam' ? RED : a.tone === 'borne' ? CYAN : gone ? DIM : WHITE },
  ];
  return [{ text: `Here (${held.length})`, fg: KEY, right: 'strength' }, ...held.flatMap((a) => two(a, false)), { text: '' }, { text: `Away (${away.length})`, fg: KEY }, ...away.flatMap((a) => two(a, true))];
}
